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
 * saldo della carta, prelievi di contante) e i pagamenti di tributi non contano tra le altre uscite.
 * Un regalo è un'entrata come le altre per la cassa, ma non è reddito: la quota per il fisco
 * si calcola solo sulle fatture.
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
      .map((m) => ({ data: m.data, etichetta: m.descrizione || m.etichetta || 'Entrata', importo: m.importo, movimento: m.id, conto: m.conto, ...(m.regalo ? { regalo: true } : {}) })),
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
    // Da dove viene ciò che entra: il lavoro (le fatture), i regali e le altre entrate esenti, il resto.
    totaleLavoro: euro(somma(fattureDelMese, (f) => f.importo)),
    totaleRegali: euro(somma(entrate.filter((x) => x.regalo), (x) => x.importo)),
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

/** Parole che tradiscono una rata, per riconoscere un debito anche quando è scritto come semplice evento ricorrente. */
const PAROLE_DEBITO = /\b(rat[ae]|rateale|finanziament[oi]|prestit[oi]|mutuo|leasing|credit ?line|cofidis|compass|findomestic|agos|younited|klarna|scalapay)\b/i;

export function sembraDebito(etichetta) {
  return PAROLE_DEBITO.test(String(etichetta ?? ''));
}

/** Un evento ricorrente è la rata di un debito? Vale la scelta fatta a mano; se manca, lo dice il nome. */
export function eDebito(evento) {
  if (evento.tipo === 'finanziamento') return true;
  if (typeof evento.debito === 'boolean') return evento.debito;
  return sembraDebito(evento.etichetta);
}

/** L'evento è in corso nel mese indicato? Vale anche per chi addebita ogni tot mesi e in quel mese salta. */
export function inCorso(evento, anno, mese) {
  const i = indiceMese(anno, mese);
  const inizio = indiceDaIso(evento.dal);
  if (i < inizio) return false;
  if (evento.al && i > indiceDaIso(evento.al)) return false;
  if (evento.rate && i > inizio + (evento.rate - 1) * (evento.ogniMesi || 1)) return false;
  return true;
}

/** Quanto pesa un evento su un mese qualunque: l'importo diviso per i mesi che passano tra un addebito e l'altro. */
export function pesoMensile(evento) {
  return euro(Math.abs(evento.importo || 0) / (evento.ogniMesi || 1));
}

/**
 * Guadagni medi al mese: gli incassi delle fatture nei mesi interi prima di quello in corso.
 * Si parte dal primo mese con un incasso, per non annacquare la media con i mesi in cui l'attività non c'era.
 * @param {object[]} fatture
 * @param {string} oggi data ISO
 * @param {{mesi?: number, quota?: (fattura: object) => number}} opzioni quota = euro da accantonare per il fisco
 * @returns {{mesi: number, dal: string, al: string, lordo: number, netto: number} | null} null se manca un mese intero di incassi
 */
export function guadagniMedi(fatture, oggi, { mesi = 12, quota = null } = {}) {
  const fine = indiceMese(annoDi(oggi), meseDi(oggi)) - 1;
  const incassi = (fatture || []).filter((f) => f.incassata && f.importo > 0).map((f) => ({ f, i: indiceDaIso(f.incassata) }));
  if (!incassi.length) return null;
  const primo = Math.min(...incassi.map((x) => x.i));
  if (primo > fine) return null;
  const inizio = Math.max(fine - mesi + 1, primo);
  const quanti = fine - inizio + 1;
  const dentro = incassi.filter((x) => x.i >= inizio && x.i <= fine);
  const lordo = somma(dentro, (x) => x.f.importo);
  const fisco = typeof quota === 'function' ? somma(dentro, (x) => quota(x.f)) : 0;
  return { mesi: quanti, dal: isoDaIndice(inizio), al: isoDaIndice(fine), lordo: euro(lordo / quanti), netto: euro((lordo - fisco) / quanti) };
}

/** Oltre un terzo del reddito netto le rate cominciano a stringere: è la misura che di solito usano anche le banche. */
export const SOGLIA_RATE = 1 / 3;

/**
 * I guadagni medi che restano davvero: tolta la parte incassata per conto d'altri e poi resa.
 * Il fisco si paga comunque sull'intero incassato, quindi la parte resa esce per intero anche dal netto.
 * @param {{lordo: number, netto: number} | null} media da guadagniMedi
 * @param {number|null} quotaResa quanta parte dell'incassato viene resa, da 0 a 1
 */
export function guadagniPropri(media, quotaResa) {
  if (!media || !(quotaResa > 0)) return media;
  const resa = euro(media.lordo * Math.min(1, quotaResa));
  return { ...media, incassato: media.lordo, resa, lordo: euro(media.lordo - resa), netto: euro(media.netto - resa) };
}

/**
 * Quanto premono le rate sui guadagni medi.
 * @param {number} alMese ciò che esce ogni mese per le rate
 * @param {{lordo: number, netto: number} | null} media da guadagniMedi
 * @returns {{alMese, suLordo, suNetto, livello, finoAllaSoglia}} frazioni (0,2 = 20%); livello: libero, lieve, seria, grave, ignota
 */
export function pressioneDebiti(alMese, media) {
  const rate = euro(alMese || 0);
  if (rate <= 0) return { alMese: 0, suLordo: 0, suNetto: 0, livello: 'libero', finoAllaSoglia: media && media.netto > 0 ? euro(media.netto * SOGLIA_RATE) : null };
  if (!media || !(media.lordo > 0)) return { alMese: rate, suLordo: null, suNetto: null, livello: 'ignota', finoAllaSoglia: null };
  const quarta = (n) => Math.round(n * 10000) / 10000;
  const suLordo = quarta(rate / media.lordo);
  const suNetto = media.netto > 0 ? quarta(rate / media.netto) : null;
  const misura = suNetto ?? suLordo;
  return {
    alMese: rate,
    suLordo,
    suNetto,
    livello: misura < 0.15 ? 'lieve' : misura < SOGLIA_RATE ? 'seria' : 'grave',
    // Quanto spazio resta, in euro al mese, prima di arrivare a un terzo del netto. Negativo se lo si è passato.
    finoAllaSoglia: media.netto > 0 ? euro(media.netto * SOGLIA_RATE - rate) : null,
  };
}

/**
 * Margine di spesa del mese: ciò che si può spendere una volta tolte la quota per il fisco e le uscite fisse
 * (eventi ricorrenti e rate), e quanto ne è già andato nelle altre spese.
 * Per il mese in corso dice quanto fa al giorno da oggi alla fine. Con un'entrata attesa per l'intero mese
 * (dai conteggi del gestionale, o dalla media dei guadagni) dice anche dove si arriverebbe.
 *
 * @param {object} f fotografia del mese, da cassaMese
 * @param {{oggi: string, atteso?: number|null, origine?: string|null, quotaPer100?: number, daRendere?: number}} opzioni
 *   atteso = quanto ci si aspetta di incassare dal lavoro nell'intero mese, lordo; quotaPer100 = euro per il fisco ogni 100 incassati;
 *   daRendere = la parte del mese incassata per conto d'altri e non ancora restituita: non si può spendere
 */
export function margineMese(f, { oggi, atteso = null, origine = null, quotaPer100 = 0, daRendere = 0 } = {}) {
  const fisse = Math.abs(f.totaleRicorrenti);
  const speso = Math.abs(f.totaleAltreUscite);
  const chiave = annoMese(f.anno, f.mese);
  const ora = oggi.slice(0, 7);
  const tempo = chiave < ora ? 'passato' : chiave > ora ? 'futuro' : 'corrente';
  const lavoro = f.totaleLavoro ?? 0;
  const mancaAncora = tempo !== 'passato' && Number.isFinite(atteso) && atteso > lavoro + 0.005;
  // Ciò che va reso non si può spendere, e pesa man mano che il mese incassa: tutto quando non manca più niente, in proporzione prima.
  const dovuto = tempo === 'passato' ? 0 : Math.max(0, daRendere || 0);
  const giaDovuto = mancaAncora ? euro(dovuto * (lavoro / atteso)) : dovuto;
  const margine = euro(f.totaleEntrate - f.quotaFisco - fisse - giaDovuto);
  const resta = euro(margine - speso);
  const giorniMese = new Date(Date.UTC(f.anno, f.mese, 0)).getUTCDate();
  const giorniRimasti = tempo === 'corrente' ? giorniMese - Number(oggi.slice(8, 10)) + 1 : tempo === 'futuro' ? giorniMese : 0;
  const alGiorno = (cifra) => (giorniRimasti > 0 && cifra > 0 ? euro(cifra / giorniRimasti) : 0);
  const inArrivo = tempo === 'passato' ? 0 : euro(somma(f.ricorrenti.filter((r) => r.stato === 'previsto' && r.data >= oggi), (r) => Math.abs(r.importo)));
  let previsto = null;
  if (mancaAncora) {
    const ancora = euro(atteso - lavoro);
    const netto = euro(ancora * (1 - quotaPer100 / 100));
    // Di ciò che deve ancora entrare, la parte da rendere che resta.
    const poi = euro(dovuto - giaDovuto);
    previsto = { origine, atteso: euro(atteso), ancora, netto, ...(poi ? { daRendere: poi } : {}), margine: euro(margine + netto - poi), resta: euro(resta + netto - poi), alGiorno: alGiorno(resta + netto - poi) };
  }
  return {
    tempo,
    entrate: f.totaleEntrate,
    fisco: f.quotaFisco,
    fisse,
    // Uscite fisse del mese che devono ancora essere addebitate: sono già tolte dal margine.
    fisseInArrivo: inArrivo,
    margine,
    // Già incassato per conto d'altri e ancora da rendere: è già tolto dal margine.
    ...(giaDovuto ? { daRendere: giaDovuto } : {}),
    speso,
    resta,
    // Quanta parte del margine è già andata: 1 quando è finito (o non c'è mai stato).
    usato: margine > 0 ? Math.min(1, euro(speso / margine)) : speso > 0 || margine < 0 ? 1 : 0,
    giorniMese,
    giorniRimasti,
    alGiorno: alGiorno(resta),
    previsto,
  };
}

/**
 * Quanto c'è in un conto di cui si tiene il saldo, come il contante: ciò che c'era all'inizio, ogni movimento
 * registrato lì, i giroconti che lo riempiono da un altro conto (un prelievo) e le fatture incassate lì.
 * @param {{id: string, saldoIniziale?: number}} conto
 * @param {{movimenti?: object[], fatture?: object[]}} registro
 */
export function saldoConto(conto, registro) {
  const movimenti = registro.movimenti || [];
  const suoi = movimenti.filter((m) => m.conto === conto.id);
  const arrivati = movimenti.filter((m) => m.giroconto && m.verso === conto.id && m.conto !== conto.id);
  const giaContate = new Set(suoi.filter((m) => m.fattura).map((m) => m.fattura));
  const fatture = (registro.fatture || []).filter((x) => x.incassata && x.conto === conto.id && !giaContate.has(x.id));
  return euro((conto.saldoIniziale || 0) + somma(suoi, (m) => m.importo) - somma(arrivati, (m) => m.importo) + somma(fatture, (x) => x.importo));
}

/** I regali e le altre entrate esenti di un anno: non sono reddito, ma è bene sapere quanti sono. */
export function regaliAnno(movimenti, anno) {
  const voci = (movimenti || []).filter((m) => m.regalo && m.importo > 0 && annoDi(m.data) === anno).sort((a, b) => b.data.localeCompare(a.data));
  return { voci, totale: euro(somma(voci, (m) => m.importo)) };
}
