// Il dialogo con Enable Banking (sola lettura) e l'archivio dei collegamenti.

import { aggiornaConto, testoArrivi, traduci } from './movimenti.js';
import { b64, cifra, daB64, decifra } from './sicurezza.js';

const GIORNO = 86400000;
const testo = new TextEncoder();

export class ErroreBanca extends Error {
  constructor(codice, stato, messaggio) { super(messaggio || codice); this.codice = codice; this.stato = stato; }
}

// --- La chiave dell'applicazione -------------------------------------------------------------

function lunghezza(n) {
  if (n < 128) return [n];
  const b = [];
  for (let k = n; k > 0; k >>= 8) b.unshift(k & 255);
  return [128 | b.length, ...b];
}

/** Il file .pem può essere PKCS#8 o PKCS#1: il secondo va incartato nel primo. */
async function importa(pem) {
  const trovato = String(pem).match(/-----BEGIN (RSA )?PRIVATE KEY-----([\s\S]+?)-----END/);
  if (!trovato) throw new ErroreBanca('CHIAVE_ILLEGGIBILE', 400);
  let der = daB64(trovato[2].replace(/\s+/g, ''));
  if (trovato[1]) {
    const testa = [2, 1, 0, 0x30, 13, 6, 9, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 1, 1, 1, 5, 0];
    const corpo = [4, ...lunghezza(der.length)];
    der = new Uint8Array([0x30, ...lunghezza(testa.length + corpo.length + der.length), ...testa, ...corpo, ...der]);
  }
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

async function gettone(app) {
  const ora = Math.floor(Date.now() / 1000);
  const parte = (o) => b64(testo.encode(JSON.stringify(o)));
  const corpo = `${parte({ typ: 'JWT', alg: 'RS256', kid: app.id })}.${parte({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: ora, exp: ora + 600 })}`;
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', app.chiave, testo.encode(corpo));
  return `${corpo}.${b64(firma)}`;
}

export async function leggiApp(env) {
  const salvata = await env.BANCA.get('app', 'json');
  if (!salvata) return null;
  try {
    return { id: salvata.id, chiave: await importa(await decifra(env, salvata.chiave)) };
  } catch (errore) {
    return null; // parola d'ordine cambiata: la chiave va caricata di nuovo
  }
}

async function chiama(env, app, metodo, percorso, corpo, intestazioni = {}) {
  const risposta = await fetch(`${env.EB_API || 'https://api.enablebanking.com'}${percorso}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${await gettone(app)}`, Accept: 'application/json', ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...intestazioni },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const letto = await risposta.json().catch(() => ({}));
  if (!risposta.ok) throw new ErroreBanca(String(letto.error || letto.code || `HTTP_${risposta.status}`), risposta.status, letto.message);
  return letto;
}

/** Salva la chiave solo se Enable Banking la riconosce. */
export async function salvaApp(env, id, pem) {
  const app = { id, chiave: await importa(pem) };
  await chiama(env, app, 'GET', '/application');
  await env.BANCA.put('app', JSON.stringify({ id, chiave: await cifra(env, pem) }));
}

// --- I collegamenti --------------------------------------------------------------------------

export async function leggiStato(env) {
  return (await env.BANCA.get('stato', 'json')) || { collegamenti: [] };
}
const scriviStato = (env, stato) => env.BANCA.put('stato', JSON.stringify(stato));

export async function banche(env, app) {
  const { aspsps = [] } = await chiama(env, app, 'GET', '/aspsps?service=AIS&psu_type=personal');
  return aspsps.map((b) => ({ nome: b.name, paese: b.country, durata: b.maximum_consent_validity, serve: b.required_psu_headers || [] }));
}

/** Prepara l'autorizzazione e restituisce l'indirizzo della banca a cui andare. */
export async function cominciaCollegamento(env, app, origine, nome, paese) {
  const banca = (await banche(env, app)).find((b) => b.nome === nome && b.paese === paese);
  if (!banca) throw new ErroreBanca('BANCA_NON_TROVATA', 404);
  const durata = Math.min((banca.durata || 90 * 86400) * 1000, 180 * GIORNO) - 60000;
  const scade = new Date(Date.now() + durata).toISOString();
  const stato = crypto.randomUUID();
  const { url } = await chiama(env, app, 'POST', '/auth', {
    access: { valid_until: scade, transactions: true, balances: true },
    aspsp: { name: nome, country: paese }, state: stato, redirect_url: `${origine}/ritorno`, psu_type: 'personal', language: 'it',
  });
  if (!/^https:\/\//.test(url || '')) throw new ErroreBanca('INDIRIZZO_MANCANTE', 502);
  await env.BANCA.put(`attesa:${stato}`, JSON.stringify({ banca: nome, paese, scade, serve: banca.serve }), { expirationTtl: 3600 });
  return url;
}

export async function concludiCollegamento(env, app, codice, stato) {
  const attesa = await env.BANCA.get(`attesa:${stato}`, 'json');
  if (!attesa) throw new ErroreBanca('RITORNO_SCADUTO', 400);
  await env.BANCA.delete(`attesa:${stato}`);
  const sessione = await chiama(env, app, 'POST', '/sessions', { code: codice });
  const archivio = await leggiStato(env);
  const prima = archivio.collegamenti.filter((c) => c.banca === attesa.banca && c.paese === attesa.paese);
  const vecchi = new Map(prima.flatMap((c) => c.conti).map((c) => [c.chiave, c]));
  const conti = (sessione.accounts || []).filter((c) => c.uid).map((c) => {
    const chiave = c.identification_hash || c.uid;
    const iban = (c.account_id && c.account_id.iban) || '';
    return {
      ...(vecchi.get(chiave) || { movimenti: [], attesa: [], avvisati: [] }),
      chiave, uid: c.uid, valuta: c.currency || 'EUR', titolare: c.name || '', errore: null,
      nome: [c.product || c.details || attesa.banca, iban ? `…${iban.slice(-4)}` : ''].filter(Boolean).join(' '),
    };
  });
  const nuovo = { id: sessione.session_id, banca: attesa.banca, paese: attesa.paese, serve: attesa.serve, scade: (sessione.access && sessione.access.valid_until) || attesa.scade, conti };
  archivio.collegamenti = [...archivio.collegamenti.filter((c) => !prima.includes(c)), nuovo];
  await scriviStato(env, archivio);
  for (const c of prima) await chiama(env, app, 'DELETE', `/sessions/${encodeURIComponent(c.id)}`).catch(() => {});
  return nuovo;
}

export async function scollega(env, app, id) {
  const archivio = await leggiStato(env);
  const via = archivio.collegamenti.find((c) => c.id === id);
  if (!via) return;
  archivio.collegamenti = archivio.collegamenti.filter((c) => c !== via);
  await scriviStato(env, archivio);
  if (app) await chiama(env, app, 'DELETE', `/sessions/${encodeURIComponent(id)}`).catch(() => {});
}

// --- La lettura dei movimenti ----------------------------------------------------------------

/**
 * Le intestazioni che dicono alla banca "c'è una persona davanti allo schermo". Si mandano solo quando è vero,
 * cioè quando Andrea preme il bottone nella pagina: o tutte quelle richieste, o nessuna.
 */
function intestazioniPersona(richiesta, serve) {
  if (!richiesta) return {};
  const da = {
    'psu-ip-address': 'CF-Connecting-IP', 'psu-user-agent': 'User-Agent', 'psu-accept': 'Accept', 'psu-accept-language': 'Accept-Language',
    'psu-accept-charset': 'Accept-Charset', 'psu-accept-encoding': 'Accept-Encoding', 'psu-referer': 'Referer',
  };
  const nomi = new Set(['psu-ip-address', 'psu-user-agent', ...(serve || []).map((n) => n.toLowerCase())]);
  const esito = {};
  for (const n of nomi) {
    const valore = da[n] && richiesta.headers.get(da[n]);
    if (!valore) return {};
    esito[n] = valore;
  }
  return esito;
}

async function movimentiDellaBanca(env, app, conto, dal, intestazioni) {
  const righe = [];
  let segue = null;
  for (let giro = 0; giro < 40; giro += 1) {
    const q = new URLSearchParams({ date_from: dal, ...(segue ? { continuation_key: segue } : {}) });
    const pagina = await chiama(env, app, 'GET', `/accounts/${encodeURIComponent(conto.uid)}/transactions?${q}`, null, intestazioni);
    righe.push(...(pagina.transactions || []));
    segue = pagina.continuation_key;
    if (!segue) return righe;
  }
  throw new ErroreBanca('TROPPE_PAGINE', 502);
}

/**
 * Legge tutti i conti collegati, salva e avvisa.
 * @param {Request|null} richiesta quella di chi ha premuto il bottone; null se è la lettura programmata
 */
export async function aggiornaTutto(env, app, richiesta = null) {
  const adesso = new Date().toISOString();
  const archivio = await leggiStato(env);
  const avvisi = [];
  for (const c of archivio.collegamenti) {
    const intestazioni = intestazioniPersona(richiesta, c.serve);
    for (let i = 0; i < c.conti.length; i += 1) {
      const conto = c.conti[i];
      const da = conto.ultimo ? Date.parse(conto.ultimo) - 10 * GIORNO : Date.now() - 40 * GIORNO;
      try {
        const righe = await movimentiDellaBanca(env, app, conto, new Date(da).toISOString().slice(0, 10), intestazioni);
        const esito = aggiornaConto(conto, await traduci(righe, { chiave: conto.chiave, titolare: conto.titolare, oggi: adesso.slice(0, 10) }), adesso);
        c.conti[i] = esito.conto;
        if (esito.arrivi.length) avvisi.push(testoArrivi(esito.arrivi, c.banca));
      } catch (errore) {
        const codice = errore instanceof ErroreBanca ? errore.codice : 'RETE';
        c.conti[i] = { ...conto, errore: /EXPIRED|CLOSED_SESSION|REVOKED/.test(codice) ? 'scaduto' : /RATE_LIMIT/.test(codice) || errore.stato === 429 ? 'limite' : 'banca' };
        console.log('lettura non riuscita', c.banca, codice);
      }
    }
    const manca = Date.parse(c.scade) - Date.now();
    const finito = manca <= 0 || c.conti.some((k) => k.errore === 'scaduto');
    const tappa = finito ? 'finito' : manca < 7 * GIORNO ? 'vicino' : null;
    if (tappa && c.avvisoScadenza !== tappa) {
      c.avvisoScadenza = tappa;
      avvisi.push({ titolo: finito ? `Il collegamento con ${c.banca} è scaduto` : `Il collegamento con ${c.banca} sta per scadere`, testo: 'Rinnovalo dalla pagina del servizio: basta autorizzare di nuovo la banca.' });
    }
  }
  // Nel frattempo un collegamento può essere stato aggiunto o tolto: si riscrivono solo quelli che ci sono ancora.
  const attuale = await leggiStato(env);
  const letti = new Map(archivio.collegamenti.map((c) => [c.id, c]));
  attuale.collegamenti = attuale.collegamenti.map((c) => letti.get(c.id) || c);
  await scriviStato(env, attuale);
  for (const a of avvisi) await avvisa(env, a).catch(() => console.log('avviso non inviato'));
  return attuale;
}

// --- Gli avvisi sul telefono -----------------------------------------------------------------

export async function canale(env, crea = false) {
  let nome = await env.BANCA.get('canale');
  if (!nome && crea) {
    nome = `fiscoooo-${b64(crypto.getRandomValues(new Uint8Array(18)))}`;
    await env.BANCA.put('canale', nome);
  }
  return nome;
}

export async function avvisa(env, { titolo, testo: messaggio }) {
  const nome = await canale(env);
  if (!nome) return false;
  const risposta = await fetch(env.NTFY || 'https://ntfy.sh/', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic: nome, title: titolo, message: messaggio, tags: ['bat'] }),
  });
  if (!risposta.ok) throw new Error(`ntfy ${risposta.status}`);
  return true;
}
