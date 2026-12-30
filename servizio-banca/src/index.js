// FISCOOOO banca: un servizio privato, per una persona sola.
//   /            la pagina da cui si collegano le banche (protetta dalla parola d'ordine)
//   /mcp         il connettore che l'app interroga (protetto da OAuth)
//   quattro volte al giorno legge le banche e, se è arrivato qualcosa, avvisa.

import { AuthorizationError, CimdFetchError, OAuthProvider } from '@cloudflare/workers-oauth-provider';
import { aggiornaTutto, avvisa, banche, canale, cominciaCollegamento, concludiCollegamento, ErroreBanca, leggiApp, leggiStato, salvaApp, scollega } from './banca.js';
import { mcp } from './mcp.js';
import { avviso, consenso, ingresso, pagina, pannello } from './pagine.js';
import { biscotto, controllaParola, eEntrato, LUNGHEZZA_MINIMA, parolaValida } from './sicurezza.js';

const AMBITO = 'movimenti:leggi';
const vai = (dove, intestazioni = {}) => new Response(null, { status: 303, headers: { Location: dove, ...intestazioni } });
// Solo percorsi di questo sito: niente rimandi altrove dopo l'ingresso.
const interno = (p) => (/^\/(?![/\\])/.test(p || '') ? p : '/');

const SPIEGA = {
  CHIAVE_ILLEGGIBILE: 'Il file non sembra una chiave .pem.',
  BANCA_NON_TROVATA: 'Questa banca non è più nell’elenco.',
  RITORNO_SCADUTO: 'Il collegamento è rimasto aperto troppo a lungo: ricomincia.',
  REDIRECT_URI_NOT_ALLOWED: 'Su Enable Banking manca l’indirizzo di ritorno indicato al punto 1.',
};
const spiega = (e) => SPIEGA[e.codice] || (e.stato === 401 || e.stato === 403 ? 'Enable Banking non riconosce la chiave, o l’applicazione non è ancora attiva.' : `Enable Banking ha risposto: ${e.codice}.`);

async function mostra(env, origine, messaggio) {
  const app = await leggiApp(env);
  const [stato, nome, elenco] = await Promise.all([leggiStato(env), canale(env), app ? banche(env, app).catch(() => null) : null]);
  return pannello({ origine, app, stato, elenco, canale: nome, messaggio });
}

async function autorizza(richiesta, env) {
  const oauth = env.OAUTH_PROVIDER;
  try {
    if (richiesta.method === 'GET') {
      const chiesto = await oauth.parseAuthRequest(richiesta);
      const dettagli = await oauth.describeConsent(chiesto);
      const c = await oauth.beginConsent(chiesto);
      return consenso(dettagli, c.handle, c.headers);
    }
    const modulo = await richiesta.formData();
    const gettone = String(modulo.get('handle'));
    if (modulo.get('decisione') !== 'si') {
      const no = await oauth.denyConsent(richiesta, gettone);
      return new Response(null, { status: 302, headers: no.headers });
    }
    const si = await oauth.approveConsent(richiesta, gettone);
    const { redirectTo } = await oauth.completeAuthorization({ request: si.request, userId: 'io', metadata: {}, scope: si.request.scope, props: { io: true } });
    si.headers.set('Location', redirectTo);
    return new Response(null, { status: 302, headers: si.headers });
  } catch (errore) {
    if (errore instanceof AuthorizationError && errore.redirectTo) return Response.redirect(errore.redirectTo, 302);
    if (errore instanceof AuthorizationError || errore instanceof CimdFetchError) return avviso('Non si può autorizzare', 'La richiesta è scaduta o non è valida. Ricomincia da Claude.', 400);
    throw errore;
  }
}

const sito = {
  async fetch(richiesta, env, ctx) {
    const url = new URL(richiesta.url);
    const { origin: origine, pathname: percorso } = url;
    const invia = richiesta.method === 'POST';
    if (!parolaValida(env)) return pagina('FISCOOOO banca', `<h1>Manca la parola d'ordine</h1><section><p>Su Cloudflare imposta il segreto <code>PAROLA</code>, lungo almeno ${LUNGHEZZA_MINIMA} caratteri.</p></section>`, { stato: 503 });
    if (!invia && richiesta.method !== 'GET') return new Response(null, { status: 405 });
    // I moduli valgono solo se partono da queste pagine.
    if (invia && richiesta.headers.get('Origin') !== origine) return avviso('Richiesta rifiutata', 'Il modulo non parte da questa pagina.', 403);

    if (invia && percorso === '/entra') {
      const modulo = await richiesta.formData();
      const poi = interno(String(modulo.get('poi') || '/'));
      const esito = await controllaParola(env, modulo.get('parola') || '');
      if (esito === 'giusta') return vai(poi, { 'Set-Cookie': await biscotto(env) });
      return ingresso(poi, esito === 'fermo' ? 'Troppi tentativi: riprova tra un quarto d’ora.' : 'Parola d’ordine sbagliata.');
    }
    if (!(await eEntrato(richiesta, env))) return invia ? vai('/') : ingresso(interno(percorso + url.search));
    if (percorso === '/authorize') return autorizza(richiesta, env);

    try {
      if (!invia && percorso === '/') return await mostra(env, origine, { chiave: 'Chiave custodita. Ora collega le banche.', letto: 'Lettura fatta.', collegata: 'Banca collegata: la prima lettura è fatta.', avviso: 'Avviso inviato: controlla il telefono.' }[url.searchParams.get('fatto')]);
      if (!invia && percorso === '/ritorno') {
        const codice = url.searchParams.get('code');
        if (!codice) return avviso('Collegamento non riuscito', 'La banca non ha dato l’autorizzazione. Puoi riprovare quando vuoi.', 400);
        const app = await leggiApp(env);
        if (!app) return vai('/');
        await concludiCollegamento(env, app, codice, url.searchParams.get('state') || '');
        await aggiornaTutto(env, app, richiesta);
        return vai('/?fatto=collegata');
      }
      if (!invia) return avviso('Pagina inesistente', 'Qui non c’è niente.', 404);

      if (percorso === '/esci') return vai('/', { 'Set-Cookie': '__Host-banca=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' });
      const modulo = await richiesta.formData();
      if (percorso === '/chiave') {
        const file = modulo.get('pem');
        if (!file || typeof file === 'string' || file.size > 20000) return avviso('Chiave non valida', SPIEGA.CHIAVE_ILLEGGIBILE, 400);
        const id = String(modulo.get('id') || '').trim() || (file.name.match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i) || [''])[0];
        if (!/^[\w-]{8,64}$/.test(id)) return avviso('Manca l’Application ID', 'Copialo da Enable Banking e scrivilo sotto il file.', 400);
        await salvaApp(env, id, await file.text());
        return vai('/?fatto=chiave');
      }
      if (percorso === '/avvisi') {
        const fare = modulo.get('fare');
        if (fare === 'accendi') await canale(env, true);
        if (fare === 'spegni') await env.BANCA.delete('canale');
        if (fare === 'prova') { await avvisa(env, { titolo: 'La cripta ti sente', testo: 'Gli avvisi funzionano.' }); return vai('/?fatto=avviso'); }
        return vai('/');
      }
      const app = await leggiApp(env);
      if (percorso === '/scollega') { await scollega(env, app, String(modulo.get('id'))); return vai('/'); }
      if (!app) return vai('/');
      if (percorso === '/controlla') { await aggiornaTutto(env, app, richiesta); return vai('/?fatto=letto'); }
      if (percorso === '/collega') {
        const [paese, ...nome] = String(modulo.get('banca')).split('|');
        return vai(await cominciaCollegamento(env, app, origine, nome.join('|'), paese));
      }
      return avviso('Pagina inesistente', 'Qui non c’è niente.', 404);
    } catch (errore) {
      if (errore instanceof ErroreBanca) return avviso('Non è andata', spiega(errore), 502);
      console.log('errore', errore && errore.message);
      return avviso('Non è andata', 'Qualcosa non ha risposto. Riprova tra poco.', 500);
    }
  },
};

const porte = new Map();
/** L'indirizzo del servizio si conosce solo quando qualcuno lo chiama. */
function porta(origine) {
  if (!porte.has(origine)) {
    porte.set(origine, new OAuthProvider({
      apiRoute: '/mcp', apiHandler: mcp, defaultHandler: sito,
      authorizeEndpoint: '/authorize', tokenEndpoint: '/oauth/token', clientRegistrationEndpoint: '/oauth/register',
      scopesSupported: [AMBITO, 'offline_access'], requiredScopes: [AMBITO],
      resourceMetadata: { resource: `${origine}/mcp`, authorization_servers: [origine] },
      clientIdMetadataDocumentEnabled: true,
      refreshTokenIdleTTL: 180 * 86400,
    }));
  }
  return porte.get(origine);
}

export default {
  fetch: (richiesta, env, ctx) => porta(new URL(richiesta.url).origin).fetch(richiesta, env, ctx),
  async scheduled(evento, env, ctx) {
    if (!parolaValida(env)) return;
    const app = await leggiApp(env);
    if (app) await aggiornaTutto(env, app);
  },
};
