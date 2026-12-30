// Il filo con la banca: chiede al servizio privato (servizio-banca) gli ultimi movimenti letti
// e li porta nel registro. La pagina non conosce né chiavi né password: passa dal connettore di Claude.

import { accoppia, daBanca } from '../engine/index.js';

export const CONNETTORE = 'FISCOOOO banca';
const STRUMENTO = 'movimenti';

/** stato: 'spenta' (nessun connettore), 'leggo', 'pronta' o 'errore' (con il codice che dice che cosa fare) */
export const banca = { stato: 'spenta', codice: null, rapporto: null };

const SPIEGAZIONI = {
  server_not_connected: `In Claude manca il connettore “${CONNETTORE}”, oppure è spento.`,
  server_not_found: `In Claude manca il connettore “${CONNETTORE}”, oppure è spento.`,
  needs_reauth: `Il connettore “${CONNETTORE}” chiede di entrare di nuovo: lo trovi in Claude, tra i connettori.`,
  consent_required: 'Questa pagina non ha ancora il permesso di leggere il connettore: premi “Rileggi” e autorizzala.',
  approval_required: 'Questa pagina non ha ancora il permesso di leggere il connettore: premi “Rileggi” e autorizzala.',
  not_granted: 'Questa pagina non ha ancora il permesso di leggere il connettore: premi “Rileggi” e autorizzala.',
  not_in_manifest: `Questa pagina non può leggere il connettore “${CONNETTORE}”: riaccendilo per FISCOOOO nelle impostazioni dei connettori.`,
  selection_required: `Ci sono più connettori chiamati “${CONNETTORE}”: tienine uno solo.`,
  server_unavailable: 'Il servizio della banca non risponde. Riprovo più tardi.',
  forma: 'Il servizio della banca ha risposto in un modo che non riconosco.',
  scrittura: 'Ho letto la banca ma non sono riuscito a scrivere nel registro.',
};
export const spiegaBanca = (codice) => SPIEGAZIONI[codice] || 'La lettura della banca non è riuscita. Riprovo più tardi.';

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Tiene solo ciò che ha la forma attesa: quello che arriva da fuori non entra nel registro a occhi chiusi. */
export function rapportoValido(r) {
  if (!r || typeof r !== 'object' || !Array.isArray(r.conti)) return null;
  const riga = (m) => m && typeof m.id === 'string' && /^[\w-]{1,80}$/.test(m.id) && DATA.test(m.data) && Number.isFinite(m.importo) && m.importo !== 0;
  const pulita = (m) => ({ id: m.id, data: m.data, importo: m.importo, descrizione: String(m.descrizione || '').slice(0, 200), ...(m.giroconto === true ? { giroconto: true } : {}) });
  return {
    indirizzo: /^https:\/\/[\w.-]+$/.test(r.indirizzo || '') ? r.indirizzo : null,
    conti: r.conti.filter((c) => c && typeof c.id === 'string' && c.id).map((c) => ({
      id: c.id, banca: String(c.banca || 'Banca'), nome: String(c.nome || ''), valuta: String(c.valuta || 'EUR'),
      scade: c.scade ? String(c.scade) : null, aggiornato: c.aggiornato ? String(c.aggiornato) : null, errore: c.errore ? String(c.errore) : null,
      movimenti: (Array.isArray(c.movimenti) ? c.movimenti : []).filter(riga).map(pulita),
      attesa: (Array.isArray(c.attesa) ? c.attesa : []).filter(riga).map(pulita),
    })),
  };
}

/** Scrive i movimenti riconosciuti e segna incassate le fatture che hanno trovato il loro bonifico. */
export async function scriviMovimenti(archivio, righe, pronti) {
  await archivio.salvaMovimenti(righe);
  const incassi = pronti.filter((m) => m.incassaFattura);
  for (const m of incassi) {
    const f = archivio.registro.fatture.find((x) => x.id === m.fattura);
    if (f && !f.incassata) await archivio.salva('fatture', { ...f, incassata: m.data });
  }
  return incassi.length;
}

export const senzaAppunti = ({ motivo, incassaFattura, ...m }) => m;

/** Da un estratto conto importato a mano, toglie ciò che la banca ha già portato da sola. */
export function nonDallaBanca(righe, movimenti) {
  return accoppia(righe, movimenti.filter((m) => m.banca)).soli;
}

/** Porta nel registro un rapporto già letto. Restituisce { movimenti, incassate } con ciò che è cambiato. */
export async function porta(archivio, rapporto, oggi) {
  const esito = daBanca(rapporto, archivio.registro, oggi);
  for (const c of esito.nonPiuAddebito) await archivio.salva('conti', c);
  const righe = [...esito.riconosciuti, ...esito.nuovi.map(senzaAppunti)];
  const incassate = righe.length ? await scriviMovimenti(archivio, righe, esito.nuovi) : 0;
  if (esito.impostazioni) await archivio.salvaImpostazioni(esito.impostazioni);
  return { movimenti: esito.nuovi.length, incassate };
}

let inCorso = null;

/**
 * Legge il servizio e aggiorna il registro. Una lettura alla volta.
 * @param {{archivio: object, oggi: string, alCambio: () => void}} contesto
 */
export function leggiBanca(contesto) {
  if (!inCorso) inCorso = lettura(contesto).finally(() => { inCorso = null; });
  return inCorso;
}

async function lettura({ archivio, oggi, alCambio }) {
  const claude = globalThis.claude;
  const mcp = claude && typeof claude.use === 'function' ? await claude.use('mcp').catch(() => null) : null;
  if (!mcp) return null;
  banca.stato = 'leggo';
  alCambio();
  try {
    const dal = new Date(Date.parse(oggi) - 120 * 86400000).toISOString().slice(0, 10);
    const { payload } = await mcp.callTool(CONNETTORE, STRUMENTO, { dal }, { cache: false });
    const rapporto = rapportoValido(payload);
    if (!rapporto) throw Object.assign(new Error('forma'), { code: 'forma' });
    banca.rapporto = rapporto;
    let esito;
    try { esito = await porta(archivio, rapporto, oggi); } catch (errore) { throw Object.assign(new Error('scrittura'), { code: 'scrittura' }); }
    banca.stato = 'pronta';
    banca.codice = null;
    alCambio();
    return esito;
  } catch (errore) {
    banca.codice = (errore && errore.code) || 'upstream_error';
    banca.stato = /server_not_(connected|found)|not_in_manifest/.test(banca.codice) ? 'spenta' : 'errore';
    alCambio();
    return null;
  }
}
