// Dalle fatture emesse sul gestionale dello studio a quelle del registro: quali ci sono già
// (si riconoscono dal numero), quali sono nuove, quali sono state stornate. E dai conteggi del mese,
// quanto deve ancora entrare. Qui arrivano solo numeri, date e importi: mai un nome.

import { euro, somma } from './util.js';

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const MESE = /^\d{4}-(0[1-9]|1[0-2])$/;
const cifra = (n) => typeof n === 'number' && Number.isFinite(n);

/** Tiene solo ciò che ha la forma attesa. Se una fattura è illeggibile il rapporto non vale: a metà farebbe sparire o raddoppiare. */
export function rapportoFatture(r) {
  if (!r || typeof r !== 'object' || !Array.isArray(r.fatture) || !Array.isArray(r.mesi)) return null;
  const buona = (f) => f && typeof f.id === 'string' && /^[\w-]{1,80}$/.test(f.id) && Number.isInteger(f.numero) && Number.isInteger(f.anno)
    && DATA.test(f.emessa) && (f.incassata === null || DATA.test(f.incassata)) && cifra(f.totale) && cifra(f.conteggio);
  if (!r.fatture.every(buona)) return null;
  return {
    stimaIl: typeof r.stimaIl === 'string' ? r.stimaIl : null,
    fatture: r.fatture.map((f) => ({
      id: f.id, numero: f.numero, serie: String(f.serie || '').slice(0, 20), anno: f.anno, emessa: f.emessa, incassata: f.incassata,
      mese: MESE.test(f.mese || '') ? f.mese : null, totale: f.totale, conteggio: f.conteggio, nota: f.nota === true, storna: typeof f.storna === 'string' ? f.storna : null,
    })),
    mesi: r.mesi.filter((m) => m && MESE.test(m.mese || '') && cifra(m.famiglie) && cifra(m.compenso) && cifra(m.spese))
      .map((m) => ({ mese: m.mese, famiglie: m.famiglie, compenso: m.compenso, spese: m.spese, incompleto: m.incompleto === true, confermato: m.confermato === true })),
  };
}

/**
 * Numero, serie e anno di una fattura scritta a mano, comunque sia scritta:
 * "7/2026", "07/2026" e "7" emessa nel 2026 sono la stessa; "1/PA_2026" ha la serie PA.
 */
export function leggiNumero(numero, emessa) {
  const testo = String(numero ?? '').trim().toUpperCase();
  const scritto = testo.match(/(?:^|\D)(20\d\d)$/);
  const soloAnno = scritto && testo === scritto[1];
  const anno = scritto && !soloAnno ? Number(scritto[1]) : Number(String(emessa || '').slice(0, 4));
  const resto = scritto && !soloAnno ? testo.slice(0, -4) : testo;
  const cifre = resto.match(/\d+/);
  return cifre ? { numero: Number(cifre[0]), serie: resto.replace(/\d+/, '').replace(/[^A-Z0-9]/g, ''), anno } : null;
}

const chiave = (n) => `${n.numero}|${String(n.serie || '').toUpperCase().replace(/[^A-Z0-9]/g, '')}|${n.anno}`;
export const etichettaNumero = (f) => [f.numero, f.serie, f.anno].filter(Boolean).join('/');

/** Una fattura stornata nello stesso anno in cui era stata incassata non è mai esistita, per il fisco: né lei né la sua nota. */
function annullate(fatture) {
  const perId = new Map(fatture.map((f) => [f.id, f]));
  const via = new Set();
  for (const n of fatture.filter((f) => f.nota)) {
    const o = perId.get(n.storna);
    if (o && (o.incassata || o.emessa).slice(0, 4) === n.emessa.slice(0, 4)) { via.add(o.id); via.add(n.id); }
  }
  return via;
}

/**
 * Che cosa cambia nel registro dopo una lettura.
 * @returns {{nuove: object[], aggiornate: object[], daTogliere: object[], note: object[], riconosciute: number, impostazioni: object|null}}
 *   nuove = fatture da aggiungere; aggiornate = già arrivate da qui, ora incassate; daTogliere = arrivate da qui e poi stornate o eliminate là;
 *   note = cose che decide solo chi tiene il registro: { tipo: 'diversa'|'stornata', id, numero, qui, la }
 */
export function daGestionale(rapporto, registro, adesso) {
  const memoria = (registro.impostazioni && registro.impostazioni.gestionale) || {};
  const scartate = new Set(memoria.scartate || []);
  const via = annullate(rapporto.fatture);
  const mie = new Map(registro.fatture.filter((f) => f.gestionale).map((f) => [f.gestionale, f]));
  const libere = registro.fatture.filter((f) => !f.gestionale).map((f) => ({ f, n: leggiNumero(f.numero, f.emessa) })).filter((x) => x.n);
  const prendi = (prova) => { const i = libere.findIndex(prova); return i >= 0 ? libere.splice(i, 1)[0].f : null; };

  // Prima tutte le coincidenze piene, poi quelle in cui la serie è scritta in un altro modo ma numero, data e importo tornano.
  const aMano = new Map();
  const cercate = rapporto.fatture.filter((f) => !mie.has(f.id));
  for (const f of cercate) { const e = prendi((x) => chiave(x.n) === chiave(f)); if (e) aMano.set(f.id, e); }
  for (const f of cercate.filter((x) => !aMano.has(x.id))) {
    const e = prendi((x) => x.n.numero === f.numero && x.n.anno === f.anno && x.f.emessa === f.emessa && Math.abs(x.f.importo - f.totale) < 0.005);
    if (e) aMano.set(f.id, e);
  }

  const nuove = [];
  const aggiornate = [];
  const daTogliere = [];
  const note = [];
  for (const f of rapporto.fatture) {
    const mia = mie.get(f.id);
    const mano = aMano.get(f.id);
    const importo = f.nota ? -f.totale : f.totale;
    if (via.has(f.id)) {
      if (mia) daTogliere.push(mia);
      else if (mano) note.push({ tipo: 'stornata', id: mano.id, numero: etichettaNumero(f), qui: mano.importo, la: 0 });
    } else if (mano) {
      if (Math.abs(mano.importo - importo) >= 0.005) note.push({ tipo: 'diversa', id: mano.id, numero: etichettaNumero(f), qui: mano.importo, la: importo });
    } else if (mia) {
      // Era arrivata senza incasso e ora di là risulta pagata: qui si riempie solo la data che mancava.
      if (!mia.incassata && f.incassata) aggiornate.push({ ...mia, incassata: f.incassata });
    } else if (!scartate.has(f.id)) {
      nuove.push({ id: `g-${f.id}`, numero: etichettaNumero(f), importo, emessa: f.emessa, incassata: f.incassata, gestionale: f.id });
    }
  }
  // Sparita di là: si toglie anche qui. Un elenco vuoto però è più facile che sia un guasto.
  const esistono = new Set(rapporto.fatture.map((f) => f.id));
  if (esistono.size) for (const [id, f] of mie) if (!esistono.has(id)) daTogliere.push(f);

  const fatturato = {};
  for (const f of rapporto.fatture) {
    if (f.mese) fatturato[f.mese] = euro((fatturato[f.mese] || 0) + (f.nota ? -f.conteggio : f.conteggio));
  }
  const mesi = rapporto.mesi.map((m) => ({ ...m, fatturato: fatturato[m.mese] || 0 }));
  const nuova = { ...memoria, mesi, note, stimaIl: rapporto.stimaIl };
  const uguale = JSON.stringify([memoria.mesi, memoria.note, memoria.stimaIl]) === JSON.stringify([nuova.mesi, nuova.note, nuova.stimaIl]);
  return {
    nuove, aggiornate, daTogliere, note, riconosciute: aMano.size + mie.size,
    impostazioni: uguale ? null : { ...registro.impostazioni, gestionale: { ...nuova, lettoIl: adesso } },
  };
}

function mesePrima(mese) {
  const i = Number(mese.slice(0, 4)) * 12 + Number(mese.slice(5, 7)) - 2;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/**
 * Quanto deve entrare in un mese, secondo i conteggi. Le famiglie pagano entro il 10 del mese dopo:
 * in gennaio entra il conteggio di dicembre, meno ciò che di dicembre è già stato fatturato.
 * @returns {null|{conteggio, fatturato, manca, compenso, daRendere, incompleto, confermato, di}} null se la stima non c'è
 */
export function previsioneDelMese(registro, mese) {
  const g = registro.impostazioni && registro.impostazioni.gestionale;
  const di = mesePrima(mese);
  const m = g && (g.mesi || []).find((x) => x.mese === di);
  if (!m) return null;
  return {
    di, conteggio: m.famiglie, fatturato: m.fatturato, manca: Math.max(0, euro(m.famiglie - m.fatturato)),
    compenso: m.compenso,
    // Positivo: incassato per conto dei colleghi, da rendere allo studio. Negativo: lo studio deve dare qualcosa.
    daRendere: euro(m.famiglie - m.compenso - m.spese),
    incompleto: m.incompleto, confermato: m.confermato,
  };
}

/** Solo la cifra che manca, in euro; null se il collegamento è spento. */
export function attesoDelMese(registro, mese) {
  const p = previsioneDelMese(registro, mese);
  return p ? p.manca : null;
}

/** La media mensile dei conteggi noti: quanto entra di solito, e quanto di questo è lavoro proprio. */
export function mediaDeiConteggi(registro) {
  const mesi = ((registro.impostazioni && registro.impostazioni.gestionale) || {}).mesi || [];
  if (!mesi.length) return null;
  return { mesi: mesi.length, famiglie: euro(somma(mesi, (m) => m.famiglie) / mesi.length), compenso: euro(somma(mesi, (m) => m.compenso) / mesi.length) };
}

/**
 * Quanta parte di ciò che entra viene poi resa, in media, secondo i conteggi noti: da 0 a 1.
 * Valgono i mesi con il conteggio completo; se non ce n'è nessuno, tutti. null se i conteggi non ci sono.
 */
export function quotaDaRendere(registro) {
  const tutti = (((registro.impostazioni && registro.impostazioni.gestionale) || {}).mesi || []).filter((m) => m.famiglie > 0);
  const interi = tutti.filter((m) => !m.incompleto);
  const mesi = interi.length ? interi : tutti;
  const entrato = somma(mesi, (m) => m.famiglie);
  if (!(entrato > 0)) return null;
  const reso = somma(mesi, (m) => m.famiglie - m.compenso - m.spese);
  return Math.min(1, Math.max(0, Math.round((reso / entrato) * 10000) / 10000));
}
