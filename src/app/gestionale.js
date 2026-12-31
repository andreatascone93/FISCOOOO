// Il filo con il gestionale dello studio: chiede le fatture emesse e la stima dei mesi, e porta nel
// registro quelle che mancano. Passa dal connettore di Claude: la pagina non conosce la chiave.

import { daGestionale, rapportoFatture } from '../engine/index.js';

export const CONNETTORE_FATTURE = 'FISCOOOO fatture';
const STRUMENTO = 'fatture';

/** stato: 'spento' (nessun connettore), 'leggo', 'pronto' o 'errore' */
export const gestionale = { stato: 'spento', codice: null, riconosciute: 0 };

const PERMESSO = 'Questa pagina non ha ancora il permesso di leggere il connettore: premi “Rileggi” e autorizzala.';
const SPIEGAZIONI = {
  server_not_connected: `In Claude manca il connettore “${CONNETTORE_FATTURE}”, oppure è spento.`,
  server_not_found: `In Claude manca il connettore “${CONNETTORE_FATTURE}”, oppure è spento.`,
  not_in_manifest: `Questa pagina non può leggere il connettore “${CONNETTORE_FATTURE}”: riaccendilo per FISCOOOO nelle impostazioni dei connettori.`,
  selection_required: `Ci sono più connettori chiamati “${CONNETTORE_FATTURE}”: tienine uno solo.`,
  consent_required: PERMESSO, approval_required: PERMESSO, not_granted: PERMESSO,
  tool_error: 'Il gestionale non riconosce più l’indirizzo del connettore: creane uno nuovo dalla sua pagina Fatture.',
  forma: 'Il gestionale ha risposto in un modo che non riconosco: non ho toccato niente.',
  scrittura: 'Ho letto le fatture ma non sono riuscito a scriverle tutte nel registro.',
};
export const spiegaGestionale = (codice) => SPIEGAZIONI[codice] || 'La lettura delle fatture non è riuscita. Riprovo più tardi.';

/** Toglie una fattura e scioglie i movimenti che la citavano. Se veniva dal gestionale e la toglie una persona, non torna. */
export async function togliFattura(archivio, fattura, { perSempre = false } = {}) {
  const { registro } = archivio;
  if (perSempre && fattura.gestionale) {
    const memoria = (registro.impostazioni && registro.impostazioni.gestionale) || {};
    await archivio.salvaImpostazioni({ ...registro.impostazioni, gestionale: { ...memoria, scartate: [...new Set([...(memoria.scartate || []), fattura.gestionale])] } });
  }
  const legati = registro.movimenti.filter((m) => m.fattura === fattura.id).map(({ fattura: tolta, ...m }) => m);
  if (legati.length) await archivio.salvaMovimenti(legati);
  await archivio.elimina('fatture', fattura.id);
}

/** Porta nel registro un rapporto già letto. */
export async function portaFatture(archivio, rapporto, adesso) {
  const esito = daGestionale(rapporto, archivio.registro, adesso);
  for (const f of [...esito.nuove, ...esito.aggiornate]) await archivio.salva('fatture', f);
  for (const f of esito.daTogliere) await togliFattura(archivio, f);
  if (esito.impostazioni) {
    // Le impostazioni si rileggono adesso: mentre si scrivevano le fatture può averle cambiate la banca.
    const ora = archivio.registro.impostazioni || {};
    const scartate = (ora.gestionale || {}).scartate;
    await archivio.salvaImpostazioni({ ...ora, gestionale: { ...esito.impostazioni.gestionale, ...(scartate ? { scartate } : {}) } });
  }
  return { nuove: esito.nuove.length, tolte: esito.daTogliere.length, riconosciute: esito.riconosciute };
}

let inCorso = null;

/** Legge il gestionale e aggiorna il registro. Una lettura alla volta. */
export function leggiGestionale(contesto) {
  if (!inCorso) inCorso = lettura(contesto).finally(() => { inCorso = null; });
  return inCorso;
}

async function lettura({ archivio, alCambio }) {
  const claude = globalThis.claude;
  const mcp = claude && typeof claude.use === 'function' ? await claude.use('mcp').catch(() => null) : null;
  if (!mcp) return null;
  gestionale.stato = 'leggo';
  alCambio();
  try {
    const { payload } = await mcp.callTool(CONNETTORE_FATTURE, STRUMENTO, {}, { cache: false });
    const rapporto = rapportoFatture(payload);
    if (!rapporto) throw Object.assign(new Error('forma'), { code: 'forma' });
    let esito;
    try { esito = await portaFatture(archivio, rapporto, new Date().toISOString()); } catch (errore) { throw Object.assign(new Error('scrittura'), { code: 'scrittura' }); }
    Object.assign(gestionale, { stato: 'pronto', codice: null, riconosciute: esito.riconosciute });
    alCambio();
    return esito;
  } catch (errore) {
    gestionale.codice = (errore && errore.code) || 'upstream_error';
    gestionale.stato = /server_not_(connected|found)|not_in_manifest/.test(gestionale.codice) ? 'spento' : 'errore';
    alCambio();
    return null;
  }
}
