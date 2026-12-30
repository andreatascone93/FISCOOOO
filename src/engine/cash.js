// Cassa mensile: ciò che entra, gli eventi ricorrenti, i movimenti delle carte e la quota per il fisco.

import { annoDi, data, euro, meseDi, somma } from './util.js';

function indiceMese(anno, mese) {
  return anno * 12 + (mese - 1);
}

function indiceDaIso(annoMese) {
  return indiceMese(Number(annoMese.slice(0, 4)), Number(annoMese.slice(5, 7)));
}

export function annoMese(anno, mese) {
  return `${anno}-${String(mese).padStart(2, '0')}`;
}

function isoDaIndice(indice) {
  return annoMese(Math.floor(indice / 12), (indice % 12) + 1);
}

/**
 * Un evento ricorrente cade nel mese?
 * evento: { etichetta, importo, giorno, dal: 'AAAA-MM', al?: 'AAAA-MM', ogniMesi?: 1, rate?: n, conto? }
 * Con "rate" l'evento finisce da solo dopo n addebiti.
 * Un finanziamento è un evento con le rate e, in più, tipo: 'finanziamento' e finanziato: la somma ricevuta.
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

/** Quale rata cade nel mese indicato: { numero, di }, o null se l'evento non ha un numero di rate. */
export function rataDelMese(evento, anno, mese) {
  if (!evento.rate) return null;
  const numero = Math.floor((indiceMese(anno, mese) - indiceDaIso(evento.dal)) / (evento.ogniMesi || 1)) + 1;
  return { numero: Math.min(Math.max(numero, 0), evento.rate), di: evento.rate };
}

/**
 * Tasso annuo effettivo che le rate si portano dietro: quello per cui la somma ricevuta
 * vale quanto tutte le rate, ognuna scontata al suo giorno. null se non c'è niente da calcolare.
 */
export function tassoEffettivo(finanziato, rata, rate, ogniMesi = 1) {
  if (!(finanziato > 0) || !(rata > 0) || !(rate > 0) || rata * rate <= finanziato + 0.005) return null;
  const valore = (r) => (rata * (1 - (1 + r) ** -rate)) / r;
  let basso = 1e-9;
  let alto = 1;
  if (valore(alto) > finanziato) return null; // oltre il 100% a rata: cifre sbagliate, non un tasso
  for (let k = 0; k < 80; k += 1) {
    const mezzo = (basso + alto) / 2;
    if (valore(mezzo) > finanziato) basso = mezzo; else alto = mezzo;
  }
  return Math.round(((1 + (basso + alto) / 2) ** (12 / ogniMesi) - 1) * 10000) / 10000;
}

/**
 * A che punto è un finanziamento alla data indicata. Una rata conta come pagata dal giorno dell'addebito.
 * @param {{finanziato?: number, importo: number, rate: number, giorno?: number, dal: string, ogniMesi?: number}} evento
 * @param {string} oggi data ISO
 */
export function pianoFinanziamento(evento, oggi) {
  const rate = evento.rate || 0;
  const rata = Math.abs(evento.importo || 0);
  const passo = evento.ogniMesi || 1;
  const inizio = indiceDaIso(evento.dal);
  const adesso = indiceMese(annoDi(oggi), meseDi(oggi));
  let pagate = 0;
  if (adesso >= inizio) {
    pagate = Math.floor((adesso - inizio) / passo) + 1;
    const cadeOra = (adesso - inizio) % passo === 0;
    if (cadeOra && data(annoDi(oggi), meseDi(oggi), evento.giorno || 1) > oggi) pagate -= 1;
  }
  pagate = Math.min(Math.max(pagate, 0), rate);
  const rimaste = rate - pagate;
  const totale = euro(rata * rate);
  const haFinanziato = Number.isFinite(evento.finanziato) && evento.finanziato > 0;
  const mese = (numero) => isoDaIndice(inizio + (numero - 1) * passo);
  const prossima = rimaste > 0 ? mese(pagate + 1) : null;
  return {
    rate,
    rata,
    finanziato: haFinanziato ? evento.finanziato : null,
    totale,
    // Ciò che il prestito costa: quanto si restituisce in più di quanto si è ricevuto.
    costo: haFinanziato ? euro(totale - evento.finanziato) : null,
    tasso: haFinanziato ? tassoEffettivo(evento.finanziato, rata, rate, passo) : null,
    pagate,
    rimaste,
    versato: euro(rata * pagate),
    residuo: euro(rata * rimaste),
    primaRata: rate ? mese(1) : null,
    ultimaRata: rate ? mese(rate) : null,
    prossimaRata: prossima ? data(Number(prossima.slice(0, 4)), Number(prossima.slice(5, 7)), evento.giorno || 1) : null,
    iniziato: pagate > 0,
    concluso: rate > 0 && rimaste === 0,
  };
}

/** Mese a cui un movimento appartiene: quello della ricorrenza che paga, se abbinato, altrimenti il suo. */
function meseDiCompetenza(movimento) {
  return movimento.competenza || movimento.data.slice(0, 7);
}

/**
 * Fotografia di un mese.
 *
 * Un movimento abbinato a un evento ricorrente prende il posto dell'importo previsto;
 * uno abbinato a una fattura non si somma due volte alle entrate; i giroconti (ricariche,
 * saldo della carta) e i pagamenti di tributi non contano tra le altre uscite.
 *
 * Una carta con "addebito" si conta quando il conto la paga: nel mese in cui arriva l'addebito
 * i suoi eventi ricorrenti e le sue singole spese sono già lì dentro, e non si sommano di nuovo.
 *
 * @param {{fatture, ricorrenti, movimenti, scadenze, quota}} dati
 *   scadenze = voci già calcolate per quell'anno; quota = funzione (fattura) => euro da accantonare
 */
export function cassaMese(anno, mese, dati) {
  const chiave = annoMese(anno, mese);
  const nelMese = (iso) => annoDi(iso) === anno && meseDi(iso) === mese;
  const movimenti = dati.movimenti || [];

  const fattureDelMese = (dati.fatture || []).filter((f) => f.incassata && nelMese(f.incassata));
  const entrate = [
    ...fattureDelMese.map((f) => ({ data: f.incassata, etichetta: f.numero ? `Fattura ${f.numero}` : 'Incasso', importo: f.importo, fattura: f.id })),
    ...movimenti
      .filter((m) => m.importo > 0 && nelMese(m.data) && !m.fattura && !m.giroconto)
      .map((m) => ({ data: m.data, etichetta: m.descrizione || m.etichetta || 'Entrata', importo: m.importo, movimento: m.id, conto: m.conto })),
  ].sort((a, b) => a.data.localeCompare(b.data));

  const soloAddebito = new Set((dati.conti || []).filter((c) => c.addebito).map((c) => c.id));
  const pagate = new Set(movimenti.filter((m) => m.perCarta && nelMese(m.data)).map((m) => m.perCarta));

  const ricorrenti = (dati.ricorrenti || [])
    .filter((e) => cadeNelMese(e, anno, mese))
    .map((e) => {
      const addebiti = movimenti.filter((m) => m.ricorrente && m.ricorrente === e.id && meseDiCompetenza(m) === chiave);
      const previsto = -Math.abs(e.importo);
      const compreso = soloAddebito.has(e.conto) && pagate.has(e.conto);
      return {
        evento: e.id,
        data: addebiti.length ? addebiti[0].data : data(anno, mese, e.giorno || 1),
        giorno: e.giorno || 1,
        etichetta: e.etichetta,
        conto: e.conto,
        previsto,
        importo: compreso ? 0 : addebiti.length ? euro(somma(addebiti, (m) => m.importo)) : previsto,
        stato: compreso ? 'compreso' : addebiti.length ? 'addebitato' : 'previsto',
        rateRimaste: rateRimaste(e, anno, mese),
        rata: rataDelMese(e, anno, mese),
        finanziamento: e.tipo === 'finanziamento',
      };
    })
    .sort((a, b) => a.giorno - b.giorno);

  const altreUscite = movimenti
    .filter((m) => m.importo < 0 && nelMese(m.data) && !m.ricorrente && !m.giroconto && !m.tributo && (m.perCarta || !soloAddebito.has(m.conto)))
    .map((m) => ({ data: m.data, etichetta: m.descrizione || m.etichetta || 'Uscita', importo: m.importo, movimento: m.id, conto: m.perCarta || m.conto }))
    .sort((a, b) => a.data.localeCompare(b.data));

  const tributi = (dati.scadenze || [])
    .filter((s) => s.stato !== 'credito' && nelMese(s.pagataIl || s.data))
    .map((s) => ({ data: s.pagataIl || s.data, etichetta: `${s.etichetta} ${s.annoRif}`, importo: -s.importo, annoRif: s.annoRif, stato: s.stato }));

  const quotaFisco = typeof dati.quota === 'function' ? euro(somma(fattureDelMese, (f) => dati.quota(f))) : 0;
  const totEntrate = somma(entrate, (x) => x.importo);
  const totRicorrenti = somma(ricorrenti, (x) => x.importo);
  const totAltre = somma(altreUscite, (x) => x.importo);
  const totTributi = somma(tributi, (x) => x.importo);
  return {
    anno, mese, entrate, ricorrenti, altreUscite, tributi,
    totaleEntrate: euro(totEntrate),
    totaleRicorrenti: euro(totRicorrenti),
    totaleAltreUscite: euro(totAltre),
    totaleTributi: euro(totTributi),
    quotaFisco,
    // Ciò che resta libero dopo aver messo da parte la quota per il fisco: i tributi si pagano con quella.
    sopravvive: euro(totEntrate + totRicorrenti + totAltre - quotaFisco),
    // Movimento reale di liquidità del mese, con i tributi che escono davvero.
    saldo: euro(totEntrate + totRicorrenti + totAltre + totTributi),
  };
}

/** Quanto è uscito da ogni conto o carta nel mese: ricorrenti (previsti o addebitati) più le altre uscite. */
export function spesePerConto(fotografia) {
  const per = {};
  const aggiungi = (conto, importo, campo) => {
    const k = conto || '';
    per[k] = per[k] || { fisse: 0, variabili: 0, totale: 0 };
    per[k][campo] = euro(per[k][campo] + Math.abs(importo));
    per[k].totale = euro(per[k].totale + Math.abs(importo));
  };
  for (const r of fotografia.ricorrenti) aggiungi(r.conto, r.importo, 'fisse');
  for (const u of fotografia.altreUscite) aggiungi(u.conto, u.importo, 'variabili');
  return per;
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
