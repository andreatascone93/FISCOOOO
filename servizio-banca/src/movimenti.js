// Dai dati della banca ai movimenti del registro. Solo calcoli: niente rete, niente archivio.

const GIORNO = 86400000;

function pulisci(s) {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function parole(s) {
  return pulisci(s).split(' ').filter(Boolean).sort().join(' ');
}

/** Lo stesso nome, anche con nome e cognome scambiati. */
function stessaPersona(a, b) {
  return Boolean(a && b) && parole(a) === parole(b);
}

// Di un'entrata si tiene solo chi non è una persona: i nomi di chi paga non escono dalla banca.
const NOTI = [
  ['Revolut', /\brevolut\b/], ['PayPal', /\bpaypal\b/], ['American Express', /\b(american express|amex)\b/],
  ['Mediolanum', /\bmediolanum\b/], ['INPS', /\binps\b/], ['ENPAP', /\benpap\b/], ['Agenzia delle Entrate', /\bagenzia (delle )?entrate\b/],
];

function causale(t) {
  const righe = Array.isArray(t.remittance_information) ? t.remittance_information : [t.remittance_information];
  return righe.filter(Boolean).join(' ');
}

const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g;

function descriviUscita(t) {
  const nome = (t.creditor && t.creditor.name) || '';
  const testo = causale(t);
  const insieme = nome && !pulisci(testo).includes(pulisci(nome)) ? `${nome} ${testo}` : testo || nome;
  return insieme.replace(IBAN, '').replace(/\s+/g, ' ').trim().slice(0, 140) || 'Uscita';
}

function descriviEntrata(t) {
  const testo = pulisci(`${(t.debtor && t.debtor.name) || ''} ${causale(t)}`);
  const noto = NOTI.find(([, forma]) => forma.test(testo));
  if (noto) return `Accredito ${noto[0]}`;
  return /\bbonifico\b/.test(testo) || (t.debtor && t.debtor.name) ? 'Bonifico ricevuto' : 'Accredito';
}

async function impronta(testo) {
  const byte = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(testo)));
  return [...byte.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Traduce le righe della banca.
 * @returns {Promise<{contabili: object[], attesa: object[]}>} ogni riga: { id, data, importo, descrizione, giroconto? }
 *   contabili = già scritte sul conto; attesa = annunciate dalla banca ma non ancora contabilizzate
 */
export async function traduci(righe, { chiave, titolare, oggi }) {
  const visti = new Map();
  const contabili = [];
  const attesa = [];
  for (const t of righe) {
    const stato = t.status || 'BOOK';
    if (stato !== 'BOOK' && stato !== 'PDNG') continue;
    const cifra = Number(t.transaction_amount && t.transaction_amount.amount);
    if (!Number.isFinite(cifra) || cifra === 0) continue;
    const verso = t.credit_debit_indicator || (cifra < 0 ? 'DBIT' : 'CRDT');
    const importo = Math.round(Math.abs(cifra) * 100) / 100 * (verso === 'DBIT' ? -1 : 1);
    const data = String(t.booking_date || t.value_date || t.transaction_date || oggi).slice(0, 10);
    const altro = importo > 0 ? t.debtor : t.creditor;
    const giroconto = stessaPersona(altro && altro.name, titolare);
    const grezza = `${(altro && altro.name) || ''}|${causale(t)}`;
    // Il riferimento della banca a volte manca e a volte si ripete: da solo non basta.
    const base = `${chiave}|${t.entry_reference || ''}|${data}|${importo.toFixed(2)}|${t.entry_reference ? '' : pulisci(grezza)}`;
    const n = (visti.get(stato + base) || 0) + 1;
    visti.set(stato + base, n);
    const descrizione = giroconto ? 'Giroconto tra i miei conti' : importo > 0 ? descriviEntrata(t) : descriviUscita(t);
    (stato === 'BOOK' ? contabili : attesa).push({ id: await impronta(`${base}|${n}`), data, importo, descrizione, ...(giroconto ? { giroconto: true } : {}) });
  }
  return { contabili, attesa };
}

/**
 * Aggiorna un conto con ciò che la banca ha appena detto e dice quali arrivi annunciare.
 * Un bonifico annunciato quando era in attesa non si annuncia di nuovo quando viene contabilizzato.
 * Alla prima lettura non si annuncia niente: sono movimenti vecchi.
 */
export function aggiornaConto(conto, { contabili, attesa }, adesso) {
  const prima = !conto.ultimo;
  const oggi = Date.parse(adesso);
  const noti = new Set((conto.movimenti || []).map((m) => m.id));
  const nuovi = contabili.filter((m) => !noti.has(m.id));
  const avvisati = (conto.avvisati || []).filter((a) => oggi - Date.parse(a.data) < 15 * GIORNO);
  const arrivi = [];
  const daAnnunciare = (m) => m.importo > 0 && !m.giroconto;
  for (const m of nuovi.filter(daAnnunciare)) {
    const i = avvisati.findIndex((a) => a.importo === m.importo);
    if (i >= 0) avvisati.splice(i, 1);
    else if (!prima) arrivi.push({ importo: m.importo, attesa: false });
  }
  const liberi = [...avvisati];
  for (const m of attesa.filter(daAnnunciare)) {
    const i = liberi.findIndex((a) => a.importo === m.importo);
    if (i >= 0) { liberi.splice(i, 1); continue; }
    avvisati.push({ importo: m.importo, data: adesso.slice(0, 10) });
    if (!prima) arrivi.push({ importo: m.importo, attesa: true });
  }
  const limite = new Date(oggi - 120 * GIORNO).toISOString().slice(0, 10);
  const movimenti = [...(conto.movimenti || []), ...nuovi].filter((m) => m.data >= limite).sort((a, b) => a.data.localeCompare(b.data));
  return { conto: { ...conto, movimenti, attesa, avvisati, ultimo: adesso, errore: null }, arrivi };
}

export function inEuro(n) {
  return `${n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')} €`;
}

/** Il testo dell'avviso. Niente nomi: passa da un servizio di notifiche esterno. */
export function testoArrivi(arrivi, banca) {
  if (arrivi.length === 1) {
    const [a] = arrivi;
    return { titolo: a.attesa ? 'Un accredito è in arrivo' : 'È arrivato un accredito', testo: `${inEuro(a.importo)} su ${banca}${a.attesa ? ', non ancora contabilizzato' : ''}.` };
  }
  return { titolo: `${arrivi.length} accrediti`, testo: `${arrivi.map((a) => inEuro(a.importo) + (a.attesa ? ' (in arrivo)' : '')).join(', ')} su ${banca}.` };
}
