// Cassa mensile: ciò che entra, gli eventi ricorrenti e le scadenze fiscali, mese per mese.

import { annoDi, data, euro, meseDi, somma } from './util.js';

function indiceMese(anno, mese) {
  return anno * 12 + (mese - 1);
}

function indiceDaIso(annoMese) {
  return indiceMese(Number(annoMese.slice(0, 4)), Number(annoMese.slice(5, 7)));
}

/**
 * Un evento ricorrente cade nel mese?
 * evento: { etichetta, importo, giorno, dal: 'AAAA-MM', al?: 'AAAA-MM', ogniMesi?: 1, rate?: n }
 * Con "rate" l'evento finisce da solo dopo n addebiti (un finanziamento).
 */
export function cadeNelMese(evento, anno, mese) {
  const i = indiceMese(anno, mese);
  const inizio = indiceDaIso(evento.dal);
  const passo = evento.ogniMesi || 1;
  if (i < inizio || (i - inizio) % passo !== 0) return false;
  if (evento.al && i > indiceDaIso(evento.al)) return false;
  if (evento.rate && (i - inizio) / passo >= evento.rate) return false;
  return true;
}

/** Rate rimaste dopo il mese indicato, per gli eventi a numero di rate fisso. */
export function rateRimaste(evento, anno, mese) {
  if (!evento.rate) return null;
  const fatte = Math.floor((indiceMese(anno, mese) - indiceDaIso(evento.dal)) / (evento.ogniMesi || 1)) + 1;
  return Math.max(0, evento.rate - Math.max(0, fatte));
}

/**
 * Fotografia di un mese.
 * @param {{fatture, ricorrenti, movimenti, scadenze}} dati scadenze = voci già calcolate per quell'anno
 */
export function cassaMese(anno, mese, dati) {
  const nelMese = (iso) => annoDi(iso) === anno && meseDi(iso) === mese;
  const entrate = (dati.fatture || [])
    .filter((f) => f.incassata && nelMese(f.incassata))
    .map((f) => ({ data: f.incassata, etichetta: f.numero ? `Fattura ${f.numero}` : 'Incasso', importo: f.importo }));
  const ricorrenti = (dati.ricorrenti || [])
    .filter((e) => cadeNelMese(e, anno, mese))
    .map((e) => ({ data: data(anno, mese, e.giorno || 1), etichetta: e.etichetta, importo: -Math.abs(e.importo), conto: e.conto, rateRimaste: rateRimaste(e, anno, mese) }))
    .sort((a, b) => a.data.localeCompare(b.data));
  const tributi = (dati.scadenze || [])
    .filter((s) => nelMese(s.pagataIl || s.data))
    .map((s) => ({ data: s.pagataIl || s.data, etichetta: `${s.etichetta} ${s.annoRif}`, importo: -s.importo, annoRif: s.annoRif, stato: s.stato }));
  const altri = (dati.movimenti || []).filter((m) => nelMese(m.data));

  const totEntrate = somma(entrate, (x) => x.importo) + somma(altri.filter((m) => m.importo > 0), (m) => m.importo);
  const totRicorrenti = somma(ricorrenti, (x) => x.importo);
  const totTributi = somma(tributi, (x) => x.importo);
  const totAltreUscite = somma(altri.filter((m) => m.importo < 0), (m) => m.importo);
  return {
    anno, mese, entrate, ricorrenti, tributi, altri,
    totaleEntrate: euro(totEntrate),
    totaleRicorrenti: euro(totRicorrenti),
    totaleTributi: euro(totTributi),
    totaleAltreUscite: euro(totAltreUscite),
    saldo: euro(totEntrate + totRicorrenti + totTributi + totAltreUscite),
  };
}

/** Proiezione su più mesi, con il saldo che si accumula a partire da quello iniziale. */
export function proiezione(annoInizio, meseInizio, mesi, dati, saldoIniziale = 0) {
  const righe = [];
  let saldo = saldoIniziale;
  for (let k = 0; k < mesi; k += 1) {
    const i = indiceMese(annoInizio, meseInizio) + k;
    const anno = Math.floor(i / 12);
    const mese = (i % 12) + 1;
    const scad = typeof dati.scadenzePerAnno === 'function' ? dati.scadenzePerAnno(anno) : dati.scadenze;
    const m = cassaMese(anno, mese, { ...dati, scadenze: scad });
    saldo = euro(saldo + m.saldo);
    righe.push({ ...m, saldoProgressivo: saldo });
  }
  return righe;
}
