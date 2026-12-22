// Lettura degli estratti conto in CSV: Revolut, carte di credito, o un file qualunque
// che abbia una data, una descrizione e un importo (oppure due colonne dare/avere).

import { euro } from './util.js';

const SEPARATORI = [',', ';', '\t'];

function pulisci(s) {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function contaFuoriDaVirgolette(riga, sep) {
  let n = 0;
  let dentro = false;
  for (const c of riga) {
    if (c === '"') dentro = !dentro;
    else if (c === sep && !dentro) n += 1;
  }
  return n;
}

/** Legge un CSV in righe di celle. Capisce da solo il separatore e rispetta le virgolette. */
export function leggiCsv(testo) {
  const pulito = String(testo || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const prime = pulito.split('\n').filter((r) => r.trim()).slice(0, 12);
  let sep = ',';
  let migliore = -1;
  for (const s of SEPARATORI) {
    const conteggi = prime.map((r) => contaFuoriDaVirgolette(r, s));
    const massimo = Math.max(0, ...conteggi);
    const coerenti = conteggi.filter((c) => c === massimo && c > 0).length;
    const punteggio = massimo > 0 ? coerenti * 100 + massimo : -1;
    if (punteggio > migliore) { migliore = punteggio; sep = s; }
  }
  const righe = [];
  let riga = [];
  let cella = '';
  let dentro = false;
  for (let i = 0; i < pulito.length; i += 1) {
    const c = pulito[i];
    if (dentro) {
      if (c === '"' && pulito[i + 1] === '"') { cella += '"'; i += 1; }
      else if (c === '"') dentro = false;
      else cella += c;
    } else if (c === '"') dentro = true;
    else if (c === sep) { riga.push(cella); cella = ''; }
    else if (c === '\n') { riga.push(cella); righe.push(riga); riga = []; cella = ''; }
    else cella += c;
  }
  if (cella !== '' || riga.length) { riga.push(cella); righe.push(riga); }
  return { separatore: sep, righe: righe.filter((r) => r.some((x) => x.trim() !== '')).map((r) => r.map((x) => x.trim())) };
}

const NOMI = {
  data: ['completed date', 'data di completamento', 'data completamento', 'data operazione', 'data contabile', 'data movimento', 'data transazione', 'data', 'date', 'started date', 'data di inizio', 'data valuta'],
  descrizione: ['description', 'descrizione', 'descrizione operazione', 'causale', 'dettagli', 'operazione', 'esercente', 'merchant', 'beneficiario', 'controparte'],
  importo: ['amount', 'importo', 'importo eur', 'importo (eur)', 'importo in euro', 'importo €', 'importo euro'],
  uscite: ['uscite', 'uscita', 'addebiti', 'addebito', 'dare'],
  entrate: ['entrate', 'entrata', 'accrediti', 'accredito', 'avere'],
  costo: ['fee', 'costo', 'commissione', 'commissioni'],
  stato: ['state', 'stato'],
  tipo: ['type', 'tipo'],
  valuta: ['currency', 'valuta'],
  prodotto: ['product', 'prodotto'],
};

function trovaColonne(intestazioni) {
  const nomi = intestazioni.map(pulisci);
  const colonne = {};
  for (const [campo, alternative] of Object.entries(NOMI)) {
    for (const nome of alternative) {
      const i = nomi.indexOf(nome);
      if (i >= 0) { colonne[campo] = i; break; }
    }
  }
  return colonne;
}

function eIntestazione(colonne) {
  return colonne.data !== undefined && (colonne.importo !== undefined || colonne.uscite !== undefined || colonne.entrate !== undefined);
}

const MESI = { gen: 1, jan: 1, feb: 2, mar: 3, apr: 4, mag: 5, may: 5, giu: 6, jun: 6, lug: 7, jul: 7, ago: 8, aug: 8, set: 9, sep: 9, ott: 10, oct: 10, nov: 11, dic: 12, dec: 12 };

function componi(anno, mese, giorno) {
  const a = anno < 100 ? 2000 + anno : anno;
  if (!(mese >= 1 && mese <= 12 && giorno >= 1 && giorno <= 31)) return null;
  return `${a}-${String(mese).padStart(2, '0')}-${String(giorno).padStart(2, '0')}`;
}

/**
 * Data ISO da una cella. ordine: 'gma' (giorno/mese/anno, l'uso italiano) o 'mga'.
 */
export function leggiData(cella, ordine = 'gma') {
  const s = String(cella || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return componi(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return ordine === 'mga' ? componi(Number(m[3]), a, b) : componi(Number(m[3]), b, a);
  }
  m = pulisci(s).match(/^(\d{1,2}) ([a-z]{3})[a-z]* (\d{2,4})/);
  if (m && MESI[m[2]]) return componi(Number(m[3]), MESI[m[2]], Number(m[1]));
  return null;
}

/** Numero da una cella: accetta "1.234,56", "1,234.56", "-12,5", "€ 12", "(12,00)". */
export function leggiImporto(cella) {
  let s = String(cella ?? '').replace(/[€$£\s\u00a0]|eur/gi, '');
  if (!s) return null;
  let negativo = false;
  if (/^\(.*\)$/.test(s)) { negativo = true; s = s.slice(1, -1); }
  if (/-$/.test(s)) { negativo = true; s = s.slice(0, -1); }
  if (/^[-−]/.test(s)) { negativo = true; s = s.slice(1); }
  s = s.replace(/^\+/, '');
  const virgola = s.lastIndexOf(',');
  const punto = s.lastIndexOf('.');
  if (virgola >= 0 && punto >= 0) {
    s = virgola > punto ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (virgola >= 0) {
    s = s.replace(/,/g, (v, i) => (i === virgola ? '.' : ''));
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return negativo ? -n : n;
}

const STATI_SCARTATI = ['reverted', 'declined', 'failed', 'annullato', 'rifiutato', 'fallito', 'stornato'];
const TIPI_GIROCONTO = ['topup', 'top-up', 'ricarica', 'exchange', 'cambio'];

/**
 * Movimenti da un estratto conto.
 * @param {string} testo contenuto del file
 * @param {{usciteInPositivo?: boolean, carta?: boolean}} opzioni
 *   usciteInPositivo: forza il verso dei segni; se manca si decide da soli (vedi sotto).
 *   carta: il file viene da una carta di credito, dove di solito le spese sono scritte in positivo.
 * @returns {{formato, movimenti, scartate, avvisi, usciteInPositivo}}
 */
export function movimentiDaCsv(testo, opzioni = {}) {
  const { righe } = leggiCsv(testo);
  const avvisi = [];
  let inizio = -1;
  let colonne = {};
  for (let i = 0; i < Math.min(righe.length, 25); i += 1) {
    const c = trovaColonne(righe[i]);
    if (eIntestazione(c)) { inizio = i; colonne = c; break; }
  }
  if (inizio < 0) {
    return { formato: 'sconosciuto', movimenti: [], scartate: 0, usciteInPositivo: false, avvisi: ['Non trovo le colonne: servono almeno una data e un importo, con i nomi nella prima riga.'] };
  }
  const revolut = colonne.stato !== undefined && colonne.tipo !== undefined && colonne.prodotto !== undefined;
  const corpo = righe.slice(inizio + 1);

  // Giorno/mese o mese/giorno? Lo dice il primo numero che supera 12.
  let ordine = 'gma';
  for (const r of corpo) {
    const m = String(r[colonne.data] || '').match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-]\d{2,4}/);
    if (m && Number(m[1]) > 12) { ordine = 'gma'; break; }
    if (m && Number(m[2]) > 12) { ordine = 'mga'; break; }
  }

  const grezzi = [];
  let scartate = 0;
  const valute = new Set();
  for (const r of corpo) {
    const quando = leggiData(r[colonne.data], ordine);
    let importo = null;
    if (colonne.importo !== undefined) importo = leggiImporto(r[colonne.importo]);
    if (importo === null && (colonne.uscite !== undefined || colonne.entrate !== undefined)) {
      const esce = colonne.uscite !== undefined ? leggiImporto(r[colonne.uscite]) : null;
      const entra = colonne.entrate !== undefined ? leggiImporto(r[colonne.entrate]) : null;
      if (esce !== null && esce !== 0) importo = -Math.abs(esce);
      else if (entra !== null && entra !== 0) importo = Math.abs(entra);
    }
    if (!quando || importo === null || importo === 0) { scartate += 1; continue; }
    const stato = colonne.stato !== undefined ? pulisci(r[colonne.stato]) : '';
    if (STATI_SCARTATI.includes(stato)) { scartate += 1; continue; }
    if (colonne.costo !== undefined) importo -= Math.abs(leggiImporto(r[colonne.costo]) || 0);
    const tipo = colonne.tipo !== undefined ? pulisci(r[colonne.tipo]) : '';
    if (colonne.valuta !== undefined && r[colonne.valuta]) valute.add(r[colonne.valuta].toUpperCase());
    grezzi.push({
      data: quando,
      descrizione: (colonne.descrizione !== undefined ? r[colonne.descrizione] : '').replace(/\s+/g, ' ').trim(),
      importo: euro(importo),
      ...(revolut && TIPI_GIROCONTO.includes(tipo) ? { giroconto: true } : {}),
    });
  }

  // Le carte di credito scrivono le spese in positivo. Se non viene detto, lo si deduce:
  // file di una carta, una sola colonna importo, la gran parte delle righe positive.
  let inverti = opzioni.usciteInPositivo;
  if (inverti === undefined) {
    const positive = grezzi.filter((m) => m.importo > 0).length;
    inverti = Boolean(opzioni.carta) && !revolut && colonne.importo !== undefined && grezzi.length > 0 && positive / grezzi.length > 0.7;
  }
  const movimenti = grezzi.map((m) => (inverti ? { ...m, importo: euro(-m.importo) } : m)).sort((a, b) => a.data.localeCompare(b.data));

  const altre = [...valute].filter((v) => v && v !== 'EUR');
  if (altre.length) avvisi.push(`Ci sono righe in valuta diversa dall'euro (${altre.join(', ')}): l'importo è preso così com'è.`);
  if (scartate) avvisi.push(`${scartate} ${scartate === 1 ? 'riga saltata' : 'righe saltate'}: senza data, senza importo o annullate.`);
  return { formato: revolut ? 'revolut' : 'generico', movimenti, scartate, avvisi, usciteInPositivo: Boolean(inverti) };
}

/**
 * Impronta di ogni movimento, per non importare due volte la stessa riga.
 * Due righe identiche nello stesso giorno (due caffè) ricevono un contatore diverso.
 */
export function conImpronta(movimenti, conto) {
  const visti = new Map();
  return movimenti.map((m) => {
    const base = `${conto || ''}|${m.data}|${m.importo.toFixed(2)}|${pulisci(m.descrizione)}`;
    const n = (visti.get(base) || 0) + 1;
    visti.set(base, n);
    return { ...m, conto, impronta: n > 1 ? `${base}#${n}` : base };
  });
}

/** Solo i movimenti che l'archivio non ha già. */
export function soloNuovi(importati, esistenti) {
  const note = new Set((esistenti || []).map((m) => m.impronta).filter(Boolean));
  return importati.filter((m) => !note.has(m.impronta));
}
