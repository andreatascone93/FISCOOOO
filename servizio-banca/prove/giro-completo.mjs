// Il servizio vero, dentro il motore di Cloudflare, con una banca e un ntfy finti.
// Si lancia con: npm run prova
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const richiedi = createRequire(createRequire(import.meta.url).resolve('wrangler/package.json'));
const { Miniflare, Response, FormData, convertV4MiniflareOptions } = richiedi('miniflare');
const O = 'https://banca.prova.workers.dev';
const PAROLA = 'una parola lunga di prova';
const oggi = new Date().toISOString().slice(0, 10);
const t = (rif, verso, importo, resto = {}) => ({ entry_reference: rif, transaction_amount: { amount: importo, currency: 'EUR' }, credit_debit_indicator: verso, status: 'BOOK', booking_date: oggi, ...resto });
const banca = { righe: [t('1', 'DBIT', '12.50', { creditor: { name: 'Forno' } })], chieste: [], avvisi: [], scaduta: false };

const mf = new Miniflare(convertV4MiniflareOptions({
  modules: true, script: readFileSync(new URL('../.wrangler/prova/index.js', import.meta.url), 'utf8'),
  compatibilityDate: '2026-12-01', compatibilityFlags: ['global_fetch_strictly_public'],
  kvNamespaces: ['OAUTH_KV', 'BANCA'], bindings: { PAROLA },
  async outboundService(r) {
    const u = new URL(r.url);
    if (u.host === 'ntfy.sh') { banca.avvisi.push(await r.json()); return Response.json({}); }
    assert.equal(u.host, 'api.enablebanking.com');
    assert.match(r.headers.get('Authorization'), /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    banca.chieste.push({ via: `${r.method} ${u.pathname}`, ip: r.headers.get('psu-ip-address') });
    if (u.pathname === '/application') return Response.json({ name: 'x' });
    if (u.pathname === '/aspsps') return Response.json({ aspsps: [{ name: 'Banca Mediolanum', country: 'IT', maximum_consent_validity: 15552000 }, { name: 'Revolut', country: 'LT', maximum_consent_validity: 15552000 }] });
    if (u.pathname === '/auth') { banca.auth = await r.json(); return Response.json({ url: 'https://banca.finta/entra' }); }
    if (u.pathname === '/sessions') return Response.json({ session_id: 's1', access: banca.auth.access, accounts: [{ uid: 'u1', identification_hash: 'h1', currency: 'EUR', name: 'Ada Prova', account_id: { iban: 'IT60X0542811101000000123456' } }] });
    if (banca.scaduta) return Response.json({ error: 'EXPIRED_SESSION' }, { status: 401 });
    const segue = u.searchParams.get('continuation_key');
    return Response.json(segue ? { transactions: banca.righe.slice(1) } : { transactions: banca.righe.slice(0, 1), continuation_key: banca.righe.length > 1 ? 'k' : null });
  },
}));

let biscotti = {};
async function va(percorso, corpo, extra = {}) {
  const r = await mf.dispatchFetch(percorso.startsWith('http') ? percorso : O + percorso, {
    method: corpo ? 'POST' : 'GET', redirect: 'manual', body: corpo,
    headers: { Cookie: Object.entries(biscotti).map(([k, v]) => `${k}=${v}`).join('; '), 'User-Agent': 'Prova', 'CF-Connecting-IP': '192.0.2.7', ...(corpo ? { Origin: O } : {}), ...extra },
  });
  for (const c of r.headers.getSetCookie()) { const [, k, v] = c.match(/^([^=]+)=([^;]*)/); biscotti[k] = v; }
  return r;
}
const modulo = (o) => new URLSearchParams(o);

try {
  // La porta è chiusa a chi non ha la parola d'ordine, e ai moduli che arrivano da altri siti.
  assert.match(await (await va('/')).text(), /type="password"/);
  assert.equal((await va('/entra', modulo({ parola: 'sbagliata' }))).status, 401);
  assert.equal((await va('/entra', modulo({ parola: PAROLA }), { Origin: 'https://altrove.example' })).status, 403);
  assert.equal((await va('/controlla', modulo({}))).headers.get('Location'), '/');
  assert.equal((await va('/entra', modulo({ parola: PAROLA, poi: '//altrove.example' }))).headers.get('Location'), '/');

  // La chiave: accettata nei due formati, e conservata cifrata.
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  for (const type of ['pkcs1', 'pkcs8']) {
    const f = new FormData();
    f.set('pem', new File([privateKey.export({ type, format: 'pem' })], '11111111-2222-3333-4444-555555555555.pem'));
    assert.equal((await va('/chiave', f)).headers.get('Location'), '/?fatto=chiave', type);
  }
  const kv = await mf.getKVNamespace('BANCA');
  assert.ok(!(await kv.get('app')).includes('PRIVATE'));
  assert.match(await (await va('/')).text(), /American Express<\/b> <span class="sangue">non è nell/);

  // Collegamento.
  await va('/avvisi', modulo({ fare: 'accendi' }));
  assert.equal((await va('/collega', modulo({ banca: 'IT|Banca Mediolanum' }))).headers.get('Location'), 'https://banca.finta/entra');
  assert.equal(banca.auth.redirect_url, `${O}/ritorno`);
  assert.equal((await va('/ritorno?code=c&state=inventato')).status, 502);
  assert.equal((await va(`/ritorno?code=c&state=${banca.auth.state}`)).headers.get('Location'), '/?fatto=collegata');
  assert.equal(banca.avvisi.length, 0, 'la prima lettura non annuncia i movimenti vecchi');
  assert.equal(banca.chieste.at(-1).ip, '192.0.2.7', 'con una persona davanti lo si dice alla banca');

  // Lettura programmata: arriva un bonifico, parte un avviso senza nomi, una volta sola.
  banca.righe.push(t('2', 'CRDT', '60.00', { debtor: { name: 'Bruno Finto' } }));
  const w = await mf.getWorker();
  await w.scheduled({ cron: '0 6 * * *' });
  await w.scheduled({ cron: '0 10 * * *' });
  assert.equal(banca.chieste.at(-1).ip, null, 'la lettura programmata non finge una presenza');
  assert.equal(banca.avvisi.length, 1);
  assert.equal(banca.avvisi[0].message, '60,00 € su Banca Mediolanum.');

  // Il connettore: 401, scoperta, registrazione, consenso, gettone, lettura.
  const chiudi = await mf.dispatchFetch(`${O}/mcp`, { method: 'POST', body: '{}' });
  assert.equal(chiudi.status, 401);
  const meta = await (await mf.dispatchFetch(chiudi.headers.get('WWW-Authenticate').match(/resource_metadata="([^"]+)"/)[1])).json();
  assert.equal(meta.resource, `${O}/mcp`);
  const as = await (await mf.dispatchFetch(`${meta.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json();
  const ritorno = 'https://claude.ai/api/mcp/auth_callback';
  const cliente = await (await mf.dispatchFetch(as.registration_endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_name: '<b>Claude</b>', redirect_uris: [ritorno], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }) })).json();
  const prova = randomBytes(32).toString('base64url');
  const q = modulo({ response_type: 'code', client_id: cliente.client_id, redirect_uri: ritorno, state: 'z', scope: meta.scopes_supported.join(' '), code_challenge: createHash('sha256').update(prova).digest('base64url'), code_challenge_method: 'S256', resource: meta.resource });
  const mio = biscotti;
  biscotti = {};
  assert.match(await (await va(`${as.authorization_endpoint}?${q}`)).text(), /type="password"/, 'senza ingresso niente consenso');
  biscotti = mio;
  const foglio = await (await va(`${as.authorization_endpoint}?${q}`)).text();
  assert.ok(!foglio.includes('<b>Claude</b>') || foglio.includes('&#60;b&#62;Claude'));
  const si = await va('/authorize', modulo({ handle: foglio.match(/name="handle" value="([^"]+)"/)[1], decisione: 'si' }));
  const code = new URL(si.headers.get('Location')).searchParams.get('code');
  const g = await (await mf.dispatchFetch(as.token_endpoint, { method: 'POST', body: modulo({ grant_type: 'authorization_code', code, client_id: cliente.client_id, redirect_uri: ritorno, code_verifier: prova, resource: meta.resource }) })).json();
  assert.ok(g.access_token && g.refresh_token, JSON.stringify(g));
  const chiedi = async (method, params) => (await mf.dispatchFetch(`${O}/mcp`, { method: 'POST', headers: { Authorization: `Bearer ${g.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json();
  assert.equal((await chiedi('initialize', { protocolVersion: '2025-11-25' })).result.protocolVersion, '2025-11-25');
  assert.deepEqual((await chiedi('tools/list')).result.tools.map((x) => x.name), ['movimenti']);
  const dati = (await chiedi('tools/call', { name: 'movimenti', arguments: { dal: '2026-01-01' } })).result.structuredContent;
  assert.deepEqual(dati.conti[0].movimenti.map((x) => [x.importo, x.descrizione]).sort(), [[-12.5, 'Forno'], [60, 'Bonifico ricevuto']]);
  assert.ok(!JSON.stringify(dati).includes('Bruno'));

  // L'autorizzazione della banca scade: un avviso solo, i movimenti restano.
  banca.scaduta = true;
  await w.scheduled({ cron: '0 14 * * *' });
  await w.scheduled({ cron: '0 18 * * *' });
  assert.equal(banca.avvisi.length, 2);
  assert.match(banca.avvisi[1].title, /scaduto/);
  const dopo = (await chiedi('tools/call', { name: 'movimenti', arguments: {} })).result.structuredContent.conti[0];
  assert.deepEqual([dopo.errore, dopo.movimenti.length], ['scaduto', 2]);

  for (let i = 0; i < 10; i += 1) await va('/entra', modulo({ parola: 'no' }));
  assert.match(await (await va('/entra', modulo({ parola: PAROLA }))).text(), /Troppi tentativi/);
  console.log('giro completo: tutto a posto');
} finally {
  await mf.dispose();
}
