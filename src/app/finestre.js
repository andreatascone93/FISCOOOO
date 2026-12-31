// Le finestre in cui si scrive nel registro: fatture, versamenti, eventi ricorrenti, movimenti, carte,
// e quelle per importare un estratto conto o portare il registro dentro e fuori.

import {
  CASSE, COEFFICIENTI, abbina, conImpronta, destinazioni, eDebito, euro, movimentiDaCsv, parolaChiave, pianoFinanziamento, saldoConto, sembraDebito, soloNuovi,
} from '../engine/index.js';
import { esc, soldi, dataBreve, nomeMese, numeroDaCampo, idNuovo, plurale, percento } from './formati.js';
import { ARCANI } from './disegni.js';
import { togliFattura } from './gestionale.js';
import { CONNETTORE, banca, nonDallaBanca, scriviMovimenti, senzaAppunti, spiegaBanca } from './banca.js';
import { registroDaTesto, registroInTesto, registroVuoto } from './archivio.js';

let radice = null;
let aperta = null;

/** Collega le finestre al loro contenitore e ai tasti che le chiudono. */
export function preparaFinestre(elemento) {
  radice = elemento;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && aperta && !aperta.occupata) chiudi(); });
  radice.addEventListener('mousedown', (e) => { if (e.target.classList.contains('velo') && aperta && !aperta.occupata) chiudi(); });
}

export function chiudi() {
  if (!radice) return;
  radice.innerHTML = '';
  const torna = aperta && aperta.torna;
  aperta = null;
  if (torna && document.contains(torna)) torna.focus({ preventScroll: true });
}

/** Ciò che è stato digitato nella finestra aperta, per rimetterlo se la pagina si ricarica. */
export function bozza() {
  if (!aperta || !aperta.chiave) return null;
  const valori = {};
  for (const el of radice.querySelectorAll('[data-campo]')) {
    if (el.type === 'file') continue;
    valori[el.dataset.campo] = el.type === 'checkbox' ? el.checked : el.value;
  }
  return { chiave: aperta.chiave, argomento: aperta.argomento, valori };
}

/** Ciò che è scritto adesso nei campi della finestra, così com'è. */
function grezzi() {
  const valori = {};
  for (const el of radice.querySelectorAll('[data-campo]')) {
    if (el.type === 'file') continue;
    valori[el.dataset.campo] = el.type === 'checkbox' ? el.checked : el.value.trim();
  }
  return valori;
}

function scrivi(valore, tipo) {
  if (valore === undefined || valore === null) return '';
  if (tipo === 'soldi') return (typeof valore === 'number' ? valore.toFixed(2) : String(valore)).replace('.', ',');
  return String(valore);
}

function campoHtml(c, valore) {
  const id = `f-${c.id}`;
  const comune = `id="${id}" data-campo="${c.id}"`;
  if (c.tipo === 'spunta') {
    return `<label class="spunta"><input type="checkbox" ${comune}${valore ? ' checked' : ''}> ${esc(c.etichetta)}</label>`;
  }
  let controllo;
  if (c.tipo === 'scelta') {
    controllo = `<select ${comune}>${c.opzioni.map((o) => `<option value="${esc(o.valore)}"${String(o.valore) === String(valore ?? '') ? ' selected' : ''}>${esc(o.nome)}</option>`).join('')}</select>`;
  } else {
    const tipi = { data: 'type="date"', mese: 'type="month" placeholder="AAAA-MM"', soldi: 'type="text" inputmode="decimal"', intero: 'type="text" inputmode="numeric"', testo: 'type="text"' };
    controllo = `<input ${tipi[c.tipo] || tipi.testo} ${comune} autocomplete="off" value="${esc(scrivi(valore, c.tipo))}"${c.segnaposto ? ` placeholder="${esc(c.segnaposto)}"` : ''}>`;
  }
  return `<label class="campo"><span>${esc(c.etichetta)}</span>${controllo}${c.aiuto ? `<small>${esc(c.aiuto)}</small>` : ''}</label>`;
}

function leggiCampi(campi) {
  const valori = {};
  for (const c of campi) {
    const el = radice.querySelector(`#f-${c.id}`);
    if (!el) continue;
    if (c.tipo === 'spunta') { valori[c.id] = el.checked; continue; }
    const grezzo = el.value.trim();
    if (!grezzo) {
      if (c.obbligatorio) return { errore: `Manca: ${c.etichetta.toLowerCase()}.`, campo: el };
      valori[c.id] = null;
      continue;
    }
    if (c.tipo === 'soldi') {
      const n = numeroDaCampo(grezzo);
      if (n === null || (c.positivo && n <= 0)) return { errore: `${c.etichetta}: scrivi una cifra, per esempio 120,50.`, campo: el };
      valori[c.id] = Math.round(n * 100) / 100;
    } else if (c.tipo === 'intero') {
      const n = Number(grezzo);
      if (!Number.isInteger(n) || n < (c.minimo ?? 0) || n > (c.massimo ?? 99999)) return { errore: `${c.etichetta}: scrivi un numero intero${c.massimo ? ` tra ${c.minimo ?? 0} e ${c.massimo}` : ''}.`, campo: el };
      valori[c.id] = n;
    } else if (c.tipo === 'data') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(grezzo)) return { errore: `${c.etichetta}: la data non è valida.`, campo: el };
      valori[c.id] = grezzo;
    } else if (c.tipo === 'mese') {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(grezzo)) return { errore: `${c.etichetta}: scrivi anno e mese, per esempio 2026-09.`, campo: el };
      valori[c.id] = grezzo;
    } else {
      valori[c.id] = grezzo;
    }
  }
  return { valori };
}

function monta(html, opzioni = {}) {
  const torna = document.activeElement;
  radice.innerHTML = `<div class="velo"><div class="finestra${opzioni.ampia ? ' ampia' : ''}" role="dialog" aria-modal="true" aria-labelledby="finestra-titolo">${html}</div></div>`;
  aperta = { torna, chiave: opzioni.chiave, argomento: opzioni.argomento, occupata: false };
  const primo = radice.querySelector('input:not([type=checkbox]), select, textarea, button');
  if (primo) primo.focus({ preventScroll: true });
  radice.querySelectorAll('[data-chiudi]').forEach((b) => b.addEventListener('click', chiudi));
}

function mostraErrore(testo, campo) {
  const el = radice.querySelector('[data-errore]');
  if (el) { el.textContent = testo; el.hidden = false; }
  if (campo) campo.focus();
}

/**
 * Una finestra con un modulo.
 * @param {object} m titolo, testo, campi, valori, conferma, salva(valori), elimina?: {nome, azione}, chiave, argomento,
 *   anteprima?: (grezzi) => html mostrato sotto i campi e rifatto a ogni tasto,
 *   altro?: {nome, azione(grezzi)} un legame in fondo ai campi, per passare a un'altra finestra
 */
function modulo(m) {
  const valori = m.valori || {};
  const normali = m.campi.filter((c) => !c.avanzato);
  const avanzati = m.campi.filter((c) => c.avanzato);
  const gruppi = [];
  for (let i = 0; i < normali.length; i += 1) {
    const c = normali[i];
    const dopo = normali[i + 1];
    if (c.meta && dopo && dopo.meta) { gruppi.push(`<div class="due">${campoHtml(c, valori[c.id])}${campoHtml(dopo, valori[dopo.id])}</div>`); i += 1; }
    else gruppi.push(campoHtml(c, valori[c.id]));
  }
  const apertoAvanzato = avanzati.some((c) => valori[c.id]);
  monta(`<form novalidate style="display: contents">
<h2 id="finestra-titolo">${esc(m.titolo)}</h2>
${m.testo ? `<p class="nota">${esc(m.testo)}</p>` : ''}
${gruppi.join('\n')}
${avanzati.length ? `<details class="conto-voci"${apertoAvanzato ? ' open' : ''}><summary>${esc(m.titoloAvanzato || 'Casi particolari')}</summary><div style="display: flex; flex-direction: column; gap: 14px; margin-top: 10px">${avanzati.map((c) => campoHtml(c, valori[c.id])).join('\n')}</div></details>` : ''}
${m.anteprima ? '<div class="avviso" data-anteprima aria-live="polite" hidden></div>' : ''}
${m.altro ? `<div><button type="button" class="legame" data-altro>${esc(m.altro.nome)}</button></div>` : ''}
<p class="errore" data-errore role="alert" hidden></p>
<div class="piede">
<div>${m.elimina ? `<button type="button" class="btn" data-elimina>${esc(m.elimina.nome)}</button>` : ''}</div>
<div><button type="button" class="btn" data-chiudi>Annulla</button><button type="submit" class="btn pieno">${esc(m.conferma || 'Salva')}</button></div>
</div>
</form>`, { chiave: m.chiave, argomento: m.argomento });
  const form = radice.querySelector('form');
  if (m.anteprima) {
    const dove = form.querySelector('[data-anteprima]');
    const rifai = () => { const html = m.anteprima(grezzi()); dove.innerHTML = html || ''; dove.hidden = !html; };
    form.addEventListener('input', rifai);
    rifai();
  }
  if (m.altro) form.querySelector('[data-altro]').addEventListener('click', () => m.altro.azione(grezzi()));
  const occupa = (si) => { if (aperta) aperta.occupata = si; form.querySelectorAll('button').forEach((b) => { b.disabled = si; }); };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const letto = leggiCampi(m.campi);
    if (letto.errore) { mostraErrore(letto.errore, letto.campo); return; }
    occupa(true);
    try {
      const esito = await m.salva(letto.valori);
      if (typeof esito === 'string') { occupa(false); mostraErrore(esito); return; }
      chiudi();
    } catch (errore) {
      occupa(false);
      mostraErrore('Non sono riuscito a salvare. Riprova tra poco.');
    }
  });
  const via = form.querySelector('[data-elimina]');
  if (via) {
    via.addEventListener('click', async () => {
      if (via.dataset.sicuro !== 'si') { via.dataset.sicuro = 'si'; via.textContent = 'Sicuro? Premi ancora'; via.classList.add('primo'); return; }
      occupa(true);
      try { await m.elimina.azione(); chiudi(); } catch (errore) { occupa(false); mostraErrore('Non sono riuscito a eliminare. Riprova tra poco.'); }
    });
  }
}

const TIPI_VERSAMENTO = [
  { valore: 'imposta-saldo', nome: 'Saldo imposta sostitutiva' },
  { valore: 'imposta-acconto', nome: 'Acconto imposta sostitutiva' },
  { valore: 'previdenza-saldo', nome: 'Saldo contributi' },
  { valore: 'previdenza-acconto', nome: 'Acconto contributi' },
];
const CASSE_SCELTA = [{ valore: '', nome: 'Come da patto' }, ...CASSE.filter((c) => c.id !== 'nessuna').map((c) => ({ valore: c.id, nome: c.label }))];

function prossimoNumero(registro, anno) {
  const numeri = registro.fatture.filter((f) => (f.emessa || '').startsWith(String(anno))).map((f) => parseInt(f.numero, 10)).filter((n) => Number.isFinite(n));
  return `${(numeri.length ? Math.max(...numeri) : 0) + 1}/${anno}`;
}

export function apriFattura(ctx, id, iniziali) {
  const { archivio, oggi } = ctx;
  const registro = archivio.registro;
  const esistente = id ? registro.fatture.find((f) => f.id === id) : null;
  const anno = Number(oggi.slice(0, 4));
  // Un compenso pagato in contanti resta reddito, ma finisce in tasca e non sul conto.
  const tasche = registro.conti.filter((c) => c.tipo === 'contante');
  modulo({
    chiave: 'fattura', argomento: id || null,
    titolo: esistente ? `Fattura ${esistente.numero || ''}` : 'Registra una fattura',
    testo: "Per il fisco conta il giorno dell'incasso. Se non è ancora stata pagata, lascia vuota la data di incasso.",
    campi: [
      { id: 'numero', etichetta: 'Numero', tipo: 'testo', obbligatorio: true, meta: true },
      // Una nota di credito arrivata dal gestionale è negativa, e deve poter essere salvata di nuovo.
      { id: 'importo', etichetta: 'Importo, €', tipo: 'soldi', obbligatorio: true, positivo: !(esistente && esistente.importo < 0), meta: true },
      { id: 'emessa', etichetta: 'Emessa il', tipo: 'data', obbligatorio: true, meta: true },
      { id: 'incassata', etichetta: 'Incassata il', tipo: 'data', meta: true },
      ...(tasche.length ? [{ id: 'conto', etichetta: 'Dove è arrivata', tipo: 'scelta', opzioni: [{ valore: '', nome: 'Sul conto' }, ...tasche.map((c) => ({ valore: c.id, nome: `In contanti: ${c.nome}` }))] }] : []),
      { id: 'nota', etichetta: 'Nota', tipo: 'testo', aiuto: 'Facoltativa. Meglio non scriverci nomi di clienti.' },
      { id: 'cassa', etichetta: 'Cassa di questa fattura', tipo: 'scelta', opzioni: CASSE_SCELTA, avanzato: true },
      { id: 'coefficiente', etichetta: 'Coefficiente di questa fattura', tipo: 'scelta', opzioni: [{ valore: '', nome: 'Come da patto' }, ...COEFFICIENTI.map((c) => ({ valore: c.id, nome: `${percento(c.coeff)}% · ${c.label}` }))], avanzato: true },
    ],
    titoloAvanzato: "Regole diverse dal patto, per gli anni in cui cambiano a metà",
    valori: iniziali || esistente || { numero: prossimoNumero(registro, anno), emessa: oggi, incassata: oggi },
    salva: (v) => {
      const f = { id: esistente ? esistente.id : idNuovo(), numero: v.numero, importo: v.importo, emessa: v.emessa, incassata: v.incassata || null };
      if (esistente && esistente.gestionale) f.gestionale = esistente.gestionale;
      if (v.nota) f.nota = v.nota;
      if (v.conto) f.conto = v.conto;
      else if (esistente && esistente.conto && !tasche.some((c) => c.id === esistente.conto)) f.conto = esistente.conto;
      if (v.cassa) f.cassa = v.cassa;
      if (v.coefficiente) f.coefficiente = v.coefficiente;
      return archivio.salva('fatture', f);
    },
    elimina: esistente ? {
      nome: 'Elimina',
      azione: async () => {
        // Se arrivava dal gestionale, alla prossima lettura non deve tornare.
        await togliFattura(archivio, esistente, { perSempre: true });
      },
    } : null,
  });
}

/** Versamento: da una scadenza (già compilato), a mano, o uno esistente da correggere. */
export function apriVersamento(ctx, { id, scadenza } = {}, iniziali) {
  const { archivio, oggi } = ctx;
  const esistente = id ? archivio.registro.versamenti.find((v) => v.id === id) : null;
  const daScadenza = Boolean(scadenza) && !esistente;
  const campi = [
    ...(daScadenza ? [] : [
      { id: 'tipo', etichetta: 'Che cosa', tipo: 'scelta', opzioni: TIPI_VERSAMENTO, meta: true },
      { id: 'annoRif', etichetta: 'Per i redditi del', tipo: 'intero', obbligatorio: true, minimo: 2000, massimo: 2100, meta: true },
      { id: 'cassa', etichetta: 'Cassa, se sono contributi', tipo: 'scelta', opzioni: CASSE_SCELTA },
    ]),
    { id: 'data', etichetta: 'Pagato il', tipo: 'data', obbligatorio: true, meta: true },
    { id: 'importo', etichetta: 'Importo, €', tipo: 'soldi', obbligatorio: true, positivo: true, meta: true },
    { id: 'compensato', etichetta: 'Di cui coperto da un credito, €', tipo: 'soldi', aiuto: 'La parte compensata non esce dal conto.', avanzato: true },
  ];
  const base = esistente || (daScadenza
    ? { data: scadenza.data < oggi ? scadenza.data : oggi, importo: scadenza.importo }
    : { tipo: 'imposta-saldo', annoRif: Number(oggi.slice(0, 4)) - 1, data: oggi });
  modulo({
    chiave: daScadenza ? null : 'versamento', argomento: id || null,
    titolo: esistente ? 'Versamento' : daScadenza ? 'Segna come pagata' : 'Registra un versamento',
    testo: daScadenza
      ? `${scadenza.etichetta} ${scadenza.annoRif}, in scadenza il ${dataBreve(scadenza.data)}. Una volta sepolta, non torna a chiedere.`
      : 'Un versamento registrato chiude la scadenza corrispondente e riduce ciò che resta da accantonare.',
    campi,
    titoloAvanzato: 'Compensazione con un credito',
    valori: iniziali || base,
    conferma: daScadenza ? 'Sepolta' : 'Salva',
    salva: (v) => {
      const tipo = daScadenza ? scadenza.tipo : v.tipo;
      const dato = { id: esistente ? esistente.id : idNuovo(), data: v.data, tipo, annoRif: daScadenza ? scadenza.annoRif : v.annoRif, importo: v.importo };
      const cassa = daScadenza ? scadenza.cassa : v.cassa;
      if (cassa && tipo.startsWith('previdenza')) dato.cassa = cassa;
      if (v.compensato) dato.compensato = v.compensato;
      return archivio.salva('versamenti', dato);
    },
    elimina: esistente ? { nome: 'Annulla il versamento', azione: () => archivio.elimina('versamenti', esistente.id) } : null,
  });
}

function sceltaConti(registro, vuoto) {
  return [{ valore: '', nome: vuoto }, ...registro.conti.map((c) => ({ valore: c.id, nome: c.nome }))];
}

export function apriRicorrente(ctx, id, iniziali) {
  const { archivio, vista } = ctx;
  const registro = archivio.registro;
  const esistente = id ? registro.ricorrenti.find((e) => e.id === id) : null;
  modulo({
    chiave: 'ricorrente', argomento: id || null,
    titolo: esistente ? esistente.etichetta : 'Nuovo evento ricorrente',
    testo: 'Affitti, abbonamenti, bollette: tutto ciò che torna a prendersi qualcosa ogni mese.',
    altro: { nome: 'È un finanziamento: aggiungi importo finanziato e rate', azione: (scritto) => apriFinanziamento(ctx, id, daRicorrente(scritto)) },
    campi: [
      { id: 'etichetta', etichetta: 'Che cosa', tipo: 'testo', obbligatorio: true },
      { id: 'importo', etichetta: 'Importo, €', tipo: 'soldi', obbligatorio: true, positivo: true, meta: true },
      { id: 'giorno', etichetta: 'Giorno del mese', tipo: 'intero', obbligatorio: true, minimo: 1, massimo: 31, meta: true },
      { id: 'conto', etichetta: 'Da dove esce', tipo: 'scelta', opzioni: sceltaConti(registro, 'Nessuna carta in particolare'), meta: true },
      { id: 'ogniMesi', etichetta: 'Ogni quanto', tipo: 'scelta', meta: true, opzioni: [{ valore: 1, nome: 'Ogni mese' }, { valore: 2, nome: 'Ogni due mesi' }, { valore: 3, nome: 'Ogni tre mesi' }, { valore: 6, nome: 'Ogni sei mesi' }, { valore: 12, nome: "Una volta l'anno" }] },
      { id: 'dal', etichetta: 'A partire da', tipo: 'mese', obbligatorio: true, meta: true },
      { id: 'rate', etichetta: 'Numero di rate', tipo: 'intero', minimo: 1, massimo: 600, meta: true, aiuto: 'Vuoto se non ha fine.' },
      { id: 'debito', etichetta: 'È la rata di un debito: contala nella pressione delle catene', tipo: 'spunta' },
      { id: 'al', etichetta: 'Ultimo mese', tipo: 'mese', aiuto: 'Solo se finisce in un mese preciso.', avanzato: true },
    ],
    titoloAvanzato: 'Data di fine',
    valori: iniziali || (esistente ? { ...esistente, debito: eDebito(esistente) } : { giorno: 1, ogniMesi: 1, dal: `${vista.mese.anno}-${String(vista.mese.mese).padStart(2, '0')}` }),
    salva: (v) => {
      const e = { id: esistente ? esistente.id : idNuovo(), etichetta: v.etichetta, importo: v.importo, giorno: v.giorno, dal: v.dal };
      if (v.conto) e.conto = v.conto;
      if (Number(v.ogniMesi) > 1) e.ogniMesi = Number(v.ogniMesi);
      if (v.rate) e.rate = v.rate;
      if (v.al) e.al = v.al;
      // La spunta si scrive solo quando dice una cosa diversa da ciò che il nome lascia intendere, o se era già stata scelta.
      const spunta = Boolean(v.debito);
      if (spunta !== sembraDebito(v.etichetta) || (esistente && typeof esistente.debito === 'boolean')) e.debito = spunta;
      if (esistente && esistente.parole) e.parole = esistente.parole;
      return archivio.salva('ricorrenti', e);
    },
    elimina: esistente ? {
      nome: 'Elimina',
      azione: async () => {
        const legati = registro.movimenti.filter((m) => m.ricorrente === esistente.id).map(({ ricorrente, competenza, ...m }) => m);
        if (legati.length) await archivio.salvaMovimenti(legati);
        await archivio.elimina('ricorrenti', esistente.id);
      },
    } : null,
  });
}

/** Porta nella finestra del finanziamento ciò che era scritto in quella dell'evento ricorrente. */
function daRicorrente(scritto) {
  const v = { etichetta: scritto.etichetta, giorno: scritto.giorno, dal: scritto.dal, rate: scritto.rate, conto: scritto.conto };
  const rata = numeroDaCampo(scritto.importo || '');
  if (rata !== null) v.importo = rata;
  return v;
}

function meseScritto(annoMese) {
  return nomeMese(Number(annoMese.slice(0, 4)), Number(annoMese.slice(5, 7)));
}

/** Il conto di un finanziamento mentre lo si scrive: quanto si restituisce, quanto costa, quando finisce. */
function contoFinanziamento(scritto, oggi) {
  const finanziato = numeroDaCampo(scritto.finanziato || '');
  const rata = numeroDaCampo(scritto.importo || '');
  const rate = Number(scritto.rate);
  if (rata === null || rata <= 0 || !Number.isInteger(rate) || rate < 1 || rate > 600) return '';
  const haInizio = /^\d{4}-(0[1-9]|1[0-2])$/.test(scritto.dal || '');
  const giorno = Number(scritto.giorno) >= 1 && Number(scritto.giorno) <= 31 ? Number(scritto.giorno) : 1;
  const p = pianoFinanziamento({ finanziato: finanziato > 0 ? finanziato : undefined, importo: rata, rate, giorno, dal: haInizio ? scritto.dal : oggi.slice(0, 7) }, oggi);
  const frasi = [`Restituirai <b class="num">${soldi(p.totale)} €</b> in ${plurale(rate, 'rata', 'rate')}.`];
  if (p.costo !== null) {
    if (p.costo > 0.005) frasi.push(`Sono <b class="num rosso">${soldi(p.costo)} €</b> più di quanto ricevi${p.tasso ? `: un tasso effettivo del <span class="num">${percento(p.tasso)}%</span> l'anno` : ''}.`);
    else if (p.costo > -0.005) frasi.push('A tasso zero: restituisci esattamente ciò che ricevi.');
    else frasi.push('<span class="rosso">Le rate restituiscono meno dell\'importo finanziato: controlla le cifre.</span>');
  }
  if (haInizio) {
    frasi.push(`Ultima rata: ${meseScritto(p.ultimaRata)}.`);
    if (p.concluso) frasi.push('A oggi risulta già estinto.');
    else if (p.pagate > 0) frasi.push(`A oggi: ${plurale(p.pagate, 'rata già passata', 'rate già passate')}, restano <span class="num">${soldi(p.residuo)} €</span>.`);
  }
  return frasi.join(' ');
}

/** Finanziamento: nuovo, esistente, o un evento ricorrente che lo diventa. */
export function apriFinanziamento(ctx, id, iniziali) {
  const { archivio, vista, oggi } = ctx;
  const registro = archivio.registro;
  const esistente = id ? registro.ricorrenti.find((e) => e.id === id) : null;
  const gia = Boolean(esistente && esistente.tipo === 'finanziamento');
  modulo({
    chiave: 'finanziamento', argomento: id || null,
    titolo: esistente ? esistente.etichetta : 'Nuovo finanziamento',
    testo: `${esistente && !gia ? 'Da evento ricorrente a finanziamento. ' : ''}Quanto hai ricevuto, in quante rate lo restituisci e quanto vale ogni rata. Il resto lo conto io: residuo, costo e ultima rata.`,
    campi: [
      { id: 'etichetta', etichetta: 'Che cosa', tipo: 'testo', obbligatorio: true, segnaposto: 'Auto, portatile, prestito…' },
      { id: 'finanziato', etichetta: 'Importo finanziato, €', tipo: 'soldi', obbligatorio: true, positivo: true, meta: true },
      { id: 'rate', etichetta: 'Numero di rate', tipo: 'intero', obbligatorio: true, minimo: 1, massimo: 600, meta: true },
      { id: 'importo', etichetta: 'Rata mensile, €', tipo: 'soldi', obbligatorio: true, positivo: true, meta: true },
      { id: 'giorno', etichetta: "Giorno dell'addebito", tipo: 'intero', obbligatorio: true, minimo: 1, massimo: 31, meta: true },
      { id: 'dal', etichetta: 'Mese della prima rata', tipo: 'mese', obbligatorio: true, meta: true, aiuto: 'Se è già in corso metti il mese in cui è partito: le rate passate le conto io.' },
      { id: 'conto', etichetta: 'Da dove esce', tipo: 'scelta', opzioni: sceltaConti(registro, 'Nessuna carta in particolare'), meta: true },
    ],
    valori: iniziali || esistente || { giorno: 1, dal: `${vista.mese.anno}-${String(vista.mese.mese).padStart(2, '0')}` },
    anteprima: (scritto) => contoFinanziamento(scritto, oggi),
    salva: (v) => {
      const e = { id: esistente ? esistente.id : idNuovo(), tipo: 'finanziamento', etichetta: v.etichetta, finanziato: v.finanziato, importo: v.importo, rate: v.rate, giorno: v.giorno, dal: v.dal };
      if (v.conto) e.conto = v.conto;
      if (esistente && esistente.ogniMesi > 1) e.ogniMesi = esistente.ogniMesi;
      if (esistente && esistente.parole) e.parole = esistente.parole;
      return archivio.salva('ricorrenti', e);
    },
    elimina: gia ? {
      nome: 'Elimina',
      azione: async () => {
        const legati = registro.movimenti.filter((m) => m.ricorrente === esistente.id).map(({ ricorrente, competenza, ...m }) => m);
        if (legati.length) await archivio.salvaMovimenti(legati);
        await archivio.elimina('ricorrenti', esistente.id);
      },
    } : null,
  });
}

export function apriMovimento(ctx, id, iniziali) {
  const { archivio, oggi } = ctx;
  const registro = archivio.registro;
  const esistente = id ? registro.movimenti.find((m) => m.id === id) : null;
  const tasche = registro.conti.filter((c) => c.tipo === 'contante');
  const legame = esistente
    ? (esistente.regalo ? 'regalo' : esistente.giroconto && esistente.verso ? `tasca:${esistente.verso}` : esistente.ricorrente ? `ric:${esistente.ricorrente}` : esistente.fattura ? `fat:${esistente.fattura}` : esistente.tributo ? 'tributo' : esistente.giroconto ? 'giroconto' : esistente.perCarta ? `carta:${esistente.perCarta}` : '')
    : '';
  const anno = (esistente ? esistente.data : oggi).slice(0, 4);
  const fatture = registro.fatture.filter((f) => (f.incassata || f.emessa || '').startsWith(anno) || (esistente && esistente.fattura === f.id));
  modulo({
    chiave: 'movimento', argomento: id || null,
    titolo: esistente ? 'Movimento' : 'Nuovo movimento',
    testo: esistente && (esistente.origine === 'file' || esistente.origine === 'banca') ? "Arrivato dalla banca. Se l'abbinamento è sbagliato, correggilo qui: la prossima volta me ne ricordo." : 'Una spesa o un’entrata fuori dagli eventi ricorrenti. Un regalo si segna qui: entra nella cassa, non nel reddito.',
    campi: [
      { id: 'verso', etichetta: 'Verso', tipo: 'scelta', opzioni: [{ valore: 'uscita', nome: 'Uscita' }, { valore: 'entrata', nome: 'Entrata' }], meta: true },
      { id: 'importo', etichetta: 'Importo, €', tipo: 'soldi', obbligatorio: true, positivo: true, meta: true },
      { id: 'data', etichetta: 'Quando', tipo: 'data', obbligatorio: true, meta: true },
      { id: 'conto', etichetta: 'Carta o conto', tipo: 'scelta', opzioni: sceltaConti(registro, 'Nessuno in particolare'), meta: true },
      { id: 'descrizione', etichetta: 'Che cosa', tipo: 'testo', obbligatorio: true },
      {
        id: 'legame', etichetta: 'Riconosciuto come', tipo: 'scelta',
        opzioni: [
          { valore: '', nome: 'Niente: una spesa o un’entrata libera' },
          { valore: 'regalo', nome: 'Regalo o entrata esente: non è reddito' },
          ...tasche.map((c) => ({ valore: `tasca:${c.id}`, nome: `Prelievo: il denaro finisce in ${c.nome}` })),
          ...registro.ricorrenti.map((e) => ({ valore: `ric:${e.id}`, nome: `Evento ricorrente: ${e.etichetta}` })),
          ...fatture.map((f) => ({ valore: `fat:${f.id}`, nome: `Incasso della fattura ${f.numero || ''} (${soldi(f.importo)})` })),
          { valore: 'tributo', nome: 'Pagamento di un tributo (già contato nelle scadenze)' },
          ...registro.conti.filter((c) => c.addebito || (esistente && esistente.perCarta === c.id)).map((c) => ({ valore: `carta:${c.id}`, nome: `Addebito della carta ${c.nome}` })),
          { valore: 'giroconto', nome: 'Giroconto tra i miei conti e le mie carte' },
        ],
      },
    ],
    valori: iniziali || (esistente ? { ...esistente, verso: esistente.importo > 0 ? 'entrata' : 'uscita', importo: Math.abs(esistente.importo), legame } : { verso: 'uscita', data: oggi }),
    salva: async (v) => {
      const m = { id: esistente ? esistente.id : idNuovo(), data: v.data, importo: v.verso === 'entrata' ? v.importo : -v.importo, descrizione: v.descrizione, origine: esistente ? esistente.origine : 'mano', manuale: true };
      if (v.conto) m.conto = v.conto;
      if (esistente && esistente.impronta) m.impronta = esistente.impronta;
      if (esistente && esistente.banca) m.banca = esistente.banca;
      const scelta = v.legame || '';
      if (scelta === 'regalo') {
        if (v.verso !== 'entrata') return 'Un regalo è un’entrata: cambia il verso, oppure togli “regalo”.';
        m.regalo = true;
      } else if (scelta.startsWith('tasca:')) {
        if (v.verso !== 'uscita' || v.conto === scelta.slice(6)) return 'Un prelievo è un’uscita da un conto o da una carta, non dal contante.';
        m.giroconto = true;
        m.verso = scelta.slice(6);
      } else if (scelta.startsWith('ric:')) {
        m.ricorrente = scelta.slice(4);
        m.competenza = esistente && esistente.ricorrente === m.ricorrente && esistente.competenza ? esistente.competenza : v.data.slice(0, 7);
        // L'abbinamento fatto a mano insegna: la prossima volta l'esercente viene riconosciuto da solo.
        const evento = registro.ricorrenti.find((e) => e.id === m.ricorrente);
        const parola = parolaChiave(v.descrizione);
        if (evento && parola && !(evento.parole || []).includes(parola)) await archivio.salva('ricorrenti', { ...evento, parole: [...(evento.parole || []), parola] });
      } else if (scelta.startsWith('fat:')) {
        m.fattura = scelta.slice(4);
      } else if (scelta === 'tributo') {
        m.tributo = true;
      } else if (scelta === 'giroconto') {
        m.giroconto = true;
      } else if (scelta.startsWith('carta:')) {
        m.perCarta = scelta.slice(6);
      }
      return archivio.salvaMovimenti([m]);
    },
    elimina: esistente ? {
      nome: 'Elimina',
      azione: async () => {
        // Un movimento della banca tolto a mano non deve tornare alla prossima lettura.
        if (esistente.banca) {
          const memoria = (registro.impostazioni && registro.impostazioni.banca) || {};
          await archivio.salvaImpostazioni({ ...registro.impostazioni, banca: { ...memoria, scartati: [...(memoria.scartati || []), esistente.banca].slice(-400) } });
        }
        await archivio.eliminaMovimenti([esistente.id]);
      },
    } : null,
  });
}

/** Il contante: un conto di cui si tiene il saldo a mano, partendo da quanto si è contato. */
export function apriContante(ctx, id, iniziali) {
  const { archivio } = ctx;
  const registro = archivio.registro;
  const esistente = id ? registro.conti.find((c) => c.id === id) : null;
  const attuale = esistente ? saldoConto(esistente, registro) : 0;
  const usati = new Set(registro.conti.map((c) => c.arcano));
  modulo({
    chiave: 'contante', argomento: id || null,
    titolo: esistente ? esistente.nome : 'Il contante',
    testo: 'Ciò che hai in tasca. Regali, compensi pagati a mano, prelievi e spese in contanti passano da qui: il saldo si aggiorna da solo.',
    campi: [
      { id: 'nome', etichetta: 'Nome', tipo: 'testo', obbligatorio: true, meta: true },
      { id: 'arcano', etichetta: 'Arcano', tipo: 'scelta', opzioni: ARCANI.map((a) => ({ valore: a.id, nome: a.nome })), meta: true },
      { id: 'inTasca', etichetta: 'In tasca adesso, €', tipo: 'soldi', aiuto: esistente ? 'Se contando trovi una cifra diversa, scrivila: riparto da lì.' : 'Quanto hai contato oggi. Da qui in poi lo aggiorno con i movimenti.' },
      { id: 'descrizione', etichetta: 'A che cosa serve', tipo: 'testo', segnaposto: 'Le spese spicciole' },
    ],
    valori: iniziali || (esistente ? { ...esistente, inTasca: attuale } : { nome: 'Contante', arcano: usati.has('denari') ? (ARCANI.find((a) => !usati.has(a.id)) || ARCANI[0]).id : 'denari', inTasca: 0 }),
    salva: (v) => {
      const contato = v.inTasca ?? attuale;
      if (contato < 0) return 'In tasca non si può avere meno di zero.';
      const c = { id: esistente ? esistente.id : idNuovo(), nome: v.nome, tipo: 'contante', arcano: v.arcano };
      if (v.descrizione) c.descrizione = v.descrizione;
      // Il punto di partenza si sposta di quanto il conteggio a mano differisce da quello tenuto dal registro.
      c.saldoIniziale = euro(((esistente && esistente.saldoIniziale) || 0) + (contato - attuale));
      return archivio.salva('conti', c);
    },
    elimina: esistente ? { nome: 'Elimina', azione: () => archivio.elimina('conti', esistente.id) } : null,
  });
}

export function apriConto(ctx, id, iniziali) {
  const { archivio } = ctx;
  const registro = archivio.registro;
  const esistente = id ? registro.conti.find((c) => c.id === id) : null;
  if (esistente && esistente.tipo === 'contante') { apriContante(ctx, id, iniziali); return; }
  const usati = new Set(registro.conti.map((c) => c.arcano));
  const libero = (ARCANI.find((a) => !usati.has(a.id) && a.id !== 'denari') || ARCANI[0]).id;
  modulo({
    chiave: 'conto', argomento: id || null,
    titolo: esistente ? esistente.nome : 'Nuova carta o conto',
    testo: 'Ogni carta e ogni conto riceve un arcano. Le spese che importi finiscono sotto il suo.',
    campi: [
      { id: 'nome', etichetta: 'Nome', tipo: 'testo', obbligatorio: true, segnaposto: 'Conto corrente, Revolut, Amex…' },
      { id: 'descrizione', etichetta: 'A che cosa serve', tipo: 'testo', segnaposto: 'Le spese di ogni giorno' },
      { id: 'tipo', etichetta: 'Che cos’è', tipo: 'scelta', opzioni: [{ valore: 'conto', nome: 'Conto' }, { valore: 'carta', nome: 'Carta' }], meta: true },
      { id: 'arcano', etichetta: 'Arcano', tipo: 'scelta', opzioni: ARCANI.map((a) => ({ valore: a.id, nome: a.nome })), meta: true },
      { id: 'budget', etichetta: 'Budget del mese, €', tipo: 'soldi', positivo: true, aiuto: 'Quanto vuoi spenderci al mese. Vuoto se non ha un tetto.' },
      { id: 'addebito', etichetta: 'È una carta di credito: contala quando il conto la paga', tipo: 'spunta' },
    ],
    valori: iniziali || esistente || { tipo: registro.conti.length ? 'carta' : 'conto', arcano: libero },
    salva: (v) => {
      const c = { id: esistente ? esistente.id : idNuovo(), nome: v.nome, tipo: v.tipo, arcano: v.arcano };
      if (v.descrizione) c.descrizione = v.descrizione;
      if (v.budget) c.budget = v.budget;
      if (v.addebito && v.tipo === 'carta') c.addebito = true;
      return archivio.salva('conti', c);
    },
    elimina: esistente ? { nome: 'Elimina', azione: () => archivio.elimina('conti', esistente.id) } : null,
  });
}

async function leggiFile(file) {
  const dati = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(dati);
  } catch (errore) {
    return new TextDecoder('windows-1252').decode(dati);
  }
}

function motivoBreve(m, registro) {
  if (m.giroconto) return 'giroconto';
  if (m.tributo) return 'tributo';
  if (m.perCarta) return 'addebito della carta';
  if (m.ricorrente) return (registro.ricorrenti.find((e) => e.id === m.ricorrente) || {}).etichetta || 'evento ricorrente';
  if (m.fattura) return `fattura ${(registro.fatture.find((f) => f.id === m.fattura) || {}).numero || ''}`;
  return '—';
}

/** Importa un estratto conto: legge il file, toglie i doppioni, abbina, mostra l'anteprima e poi scrive. */
export function apriImporta(ctx) {
  const { archivio } = ctx;
  const registro = archivio.registro;
  const stato = { testo: null, nome: '', inverti: undefined, pronti: [] };
  monta(`<h2 id="finestra-titolo">Importa movimenti</h2>
<p class="nota">Scarica l'estratto in CSV dall'app della banca o della carta e scegli qui il file. Riconosco Revolut e ogni file con data, descrizione e importo. Il file non lascia questo dispositivo: nel registro entrano solo data, descrizione e importo.</p>
<div class="due">
<label class="campo"><span>Carta o conto</span><select id="imp-conto">${registro.conti.map((c) => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('')}</select></label>
<label class="campo"><span>File</span><input type="file" id="imp-file" accept=".csv,.txt,.tsv,text/csv,text/plain"></label>
</div>
<div id="imp-esito" aria-live="polite"></div>
<p class="errore" data-errore role="alert" hidden></p>
<div class="piede"><div></div><div><button type="button" class="btn" data-chiudi>Annulla</button><button type="button" class="btn pieno" id="imp-vai" disabled>Importa</button></div></div>`, { ampia: true });
  const esito = radice.querySelector('#imp-esito');
  const vai = radice.querySelector('#imp-vai');
  const sceltaConto = radice.querySelector('#imp-conto');

  const elabora = () => {
    if (stato.testo === null) return;
    const conto = registro.conti.find((c) => c.id === sceltaConto.value);
    const letto = movimentiDaCsv(stato.testo, { carta: conto && conto.tipo === 'carta', usciteInPositivo: stato.inverti });
    const tutti = conImpronta(letto.movimenti, conto ? conto.id : undefined);
    const nuovi = nonDallaBanca(soloNuovi(tutti, registro.movimenti), registro.movimenti);
    stato.pronti = abbina(nuovi, { ricorrenti: registro.ricorrenti, fatture: registro.fatture, conti: registro.conti, esistenti: registro.movimenti });
    const quanti = (prova) => stato.pronti.filter(prova).length;
    const riconosciuti = [
      [quanti((m) => m.ricorrente), 'evento ricorrente', 'eventi ricorrenti'], [quanti((m) => m.fattura), 'incasso di fattura', 'incassi di fatture'],
      [quanti((m) => m.tributo), 'tributo', 'tributi'], [quanti((m) => m.giroconto), 'giroconto', 'giroconti'],
    ].filter(([n]) => n).map(([n, uno, molti]) => plurale(n, uno, molti)).join(', ');
    const anteprima = stato.pronti.slice(0, 12).map((m) => `<tr><th scope="row">${dataBreve(m.data)}</th><td>${esc(m.descrizione)}</td><td class="destra${m.importo > 0 ? ' oro' : ''}">${m.importo > 0 ? '+ ' : '− '}${soldi(Math.abs(m.importo))}</td><td class="destra"><span class="stato ${m.ricorrente || m.fattura ? 'oro' : 'muto'}">${esc(motivoBreve(m, registro))}</span></td></tr>`).join('');
    esito.innerHTML = letto.formato === 'sconosciuto'
      ? `<div class="avviso sangue">${esc(letto.avvisi[0])}</div>`
      : `<div style="display: flex; flex-direction: column; gap: 12px">
<div class="avviso"><strong style="color: var(--ink)">${esc(stato.nome)}</strong>: ${plurale(stato.pronti.length, 'movimento nuovo', 'movimenti nuovi')}${tutti.length - nuovi.length ? `, ${tutti.length - nuovi.length} già nel registro` : ''}${letto.formato === 'revolut' ? ' · formato Revolut' : ''}.${riconosciuti ? ` Riconosciuti: ${riconosciuti}.` : ''}</div>
${letto.avvisi.map((a) => `<div class="avviso">${esc(a)}</div>`).join('')}
<label class="spunta"><input type="checkbox" id="imp-inverti"${letto.usciteInPositivo ? ' checked' : ''}> In questo file le spese sono scritte in positivo</label>
${stato.pronti.length ? `<div class="scorri"><table class="t" style="min-width: 560px"><thead><tr><th scope="col">Quando</th><th scope="col">Cosa</th><th scope="col" class="destra">Importo</th><th scope="col" class="destra">Riconosciuto come</th></tr></thead><tbody>${anteprima}</tbody></table></div>${stato.pronti.length > 12 ? `<p class="nota">…e altri ${stato.pronti.length - 12}.</p>` : ''}` : ''}
</div>`;
    const inverti = esito.querySelector('#imp-inverti');
    if (inverti) inverti.addEventListener('change', () => { stato.inverti = inverti.checked; elabora(); });
    vai.disabled = !stato.pronti.length;
    vai.textContent = stato.pronti.length ? `Importa ${plurale(stato.pronti.length, 'movimento', 'movimenti')}` : 'Importa';
  };

  radice.querySelector('#imp-file').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { mostraErrore('Il file è troppo grande: un estratto conto pesa di solito meno di un megabyte.'); return; }
    stato.testo = await leggiFile(file);
    stato.nome = file.name;
    stato.inverti = undefined;
    elabora();
  });
  sceltaConto.addEventListener('change', () => { stato.inverti = undefined; elabora(); });
  vai.addEventListener('click', async () => {
    if (!stato.pronti.length) return;
    aperta.occupata = true;
    vai.disabled = true;
    vai.textContent = 'Scrivo nel registro…';
    try {
      const righe = stato.pronti.map((m) => ({ ...senzaAppunti(m), id: idNuovo(), origine: 'file' }));
      const incassate = await scriviMovimenti(archivio, righe, stato.pronti);
      chiudi();
      ctx.avvisa(`${plurale(righe.length, 'movimento importato', 'movimenti importati')}${incassate ? `, ${plurale(incassate, 'fattura segnata come incassata', 'fatture segnate come incassate')}` : ''}.`);
    } catch (errore) {
      aperta.occupata = false;
      vai.disabled = false;
      mostraErrore('Non sono riuscito a scrivere i movimenti. Riprova tra poco.');
    }
  });
}

const quandoLetto = (iso) => (iso ? new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : 'mai');
const GUASTI = { scaduto: 'autorizzazione scaduta: ricollega la banca', limite: 'la banca ha chiuso le letture di oggi', banca: "la banca non ha risposto all'ultima lettura" };

/** Le banche collegate: dove finiscono i loro movimenti, quando sono state lette, che cosa sta arrivando. */
export function apriBanca(ctx) {
  const { archivio } = ctx;
  const registro = archivio.registro;
  const r = banca.rapporto;
  if (!r || !r.conti.length) {
    const testo = r ? 'Il servizio risponde, ma non ha ancora una banca collegata.' : banca.stato === 'errore' || banca.codice ? spiegaBanca(banca.codice) : 'Il collegamento non è ancora acceso.';
    monta(`<h2 id="finestra-titolo">La banca</h2>
<p>${esc(testo)}</p>
<p class="nota">I movimenti di conto e carte possono entrare da soli, in sola lettura, tramite un servizio privato che appartiene solo a te. <a href="https://github.com/andreatascone93/FISCOOOO/tree/main/servizio-banca#readme" target="_blank" rel="noopener" style="color: var(--gold)">La guida per accenderlo</a></p>
<p class="nota">In Claude il connettore deve chiamarsi <b>${esc(CONNETTORE)}</b>. Intanto i file CSV funzionano come sempre.</p>
<div class="piede"><div></div><div><button type="button" class="btn" data-chiudi>Chiudi</button><button type="button" class="btn pieno" id="ban-rileggi">Rileggi</button></div></div>`);
    radice.querySelector('#ban-rileggi').addEventListener('click', () => { chiudi(); ctx.rileggiBanca(); });
    return;
  }
  const memoria = (registro.impostazioni && registro.impostazioni.banca) || {};
  const verso = destinazioni(r.conti, registro.conti, memoria.verso);
  monta(`<h2 id="finestra-titolo">La banca</h2>
<p class="nota">Il servizio guarda le banche quattro volte al giorno; qui arriva ciò che ha letto. Scegli sotto quale arcano finisce ogni conto.</p>
${r.conti.map((c, i) => `<label class="campo"><span>${esc(c.banca)}${c.nome && c.nome !== c.banca ? ` · ${esc(c.nome)}` : ''}</span><select data-conto-banca="${i}"><option value="">Lascialo fuori</option>${registro.conti.map((k) => `<option value="${esc(k.id)}"${verso[c.id] === k.id ? ' selected' : ''}>${esc(k.nome)}</option>`).join('')}</select></label>
<p class="nota${c.errore ? ' rosso' : ''}">letto: ${esc(quandoLetto(c.aggiornato))}${c.scade ? ` · autorizzato fino al ${esc(dataBreve(c.scade.slice(0, 10)))}` : ''}${c.errore ? ` · ${esc(GUASTI[c.errore] || c.errore)}` : ''}${c.attesa.length ? `<br>In arrivo, non ancora contabilizzato: ${c.attesa.map((m) => `<b class="num">${m.importo > 0 ? '+ ' : '− '}${soldi(Math.abs(m.importo))}</b>`).join(', ')}` : ''}</p>`).join('\n')}
${r.indirizzo ? `<p class="nota">Aspetti un bonifico? <a href="${esc(r.indirizzo)}/" target="_blank" rel="noopener" style="color: var(--gold)">Apri il servizio e premi “Controlla ora”</a>, poi torna qui e rileggi.</p>` : ''}
<p class="errore" data-errore role="alert" hidden></p>
<div class="piede"><div><button type="button" class="btn" id="ban-rileggi">Rileggi</button></div><div><button type="button" class="btn" data-chiudi>Annulla</button><button type="button" class="btn pieno" id="ban-salva">Salva</button></div></div>`, { ampia: true });
  radice.querySelector('#ban-rileggi').addEventListener('click', () => { chiudi(); ctx.rileggiBanca(); });
  radice.querySelector('#ban-salva').addEventListener('click', async () => {
    const scelte = { ...memoria.verso };
    radice.querySelectorAll('[data-conto-banca]').forEach((el) => { scelte[r.conti[Number(el.dataset.contoBanca)].id] = el.value; });
    aperta.occupata = true;
    try {
      await archivio.salvaImpostazioni({ ...registro.impostazioni, banca: { ...((registro.impostazioni && registro.impostazioni.banca) || {}), verso: scelte } });
      chiudi();
      ctx.rileggiBanca();
    } catch (errore) {
      aperta.occupata = false;
      mostraErrore('Non sono riuscito a salvare. Riprova tra poco.');
    }
  });
}

export async function apriEsporta(ctx) {
  const { archivio, oggi } = ctx;
  const testo = registroInTesto(archivio.registro);
  const nome = `fiscoooo-registro-${oggi}.json`;
  const dentroClaude = Boolean(globalThis.claude && typeof globalThis.claude.use === 'function');
  monta(`<h2 id="finestra-titolo">Esporta il registro</h2>
<p class="nota">Una copia completa: fatture, versamenti, eventi ricorrenti, movimenti, carte e regole. Tienila al sicuro: contiene i tuoi conti.</p>
<label class="campo"><span>Il registro</span><textarea id="esp-testo" readonly spellcheck="false"></textarea></label>
<p class="nota" data-esito role="status"></p>
<div class="piede"><div></div><div><button type="button" class="btn" data-chiudi>Chiudi</button><button type="button" class="btn" id="esp-copia">Copia</button><button type="button" class="btn pieno" id="esp-scarica" hidden>Scarica il file</button></div></div>`);
  radice.querySelector('#esp-testo').value = testo;
  const esito = radice.querySelector('[data-esito]');
  radice.querySelector('#esp-copia').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(testo); esito.textContent = 'Copiato.'; } catch (errore) { radice.querySelector('#esp-testo').select(); esito.textContent = 'Seleziona il testo e copialo a mano.'; }
  });
  const scarica = radice.querySelector('#esp-scarica');
  if (dentroClaude) {
    const downloads = await globalThis.claude.use('downloads').catch(() => null);
    if (!downloads || !document.contains(scarica)) return;
    scarica.hidden = false;
    scarica.addEventListener('click', async () => {
      try { await downloads.save({ filename: nome, data: testo }); esito.textContent = 'File salvato.'; } catch (errore) { esito.textContent = errore && errore.code === 'declined' ? 'Salvataggio annullato.' : 'Il salvataggio non è riuscito: usa Copia.'; }
    });
  } else {
    scarica.hidden = false;
    scarica.addEventListener('click', () => {
      const indirizzo = URL.createObjectURL(new Blob([testo], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: indirizzo, download: nome });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(indirizzo), 1000);
    });
  }
}

function riepilogo(r) {
  return [
    plurale(r.fatture.length, 'fattura', 'fatture'), plurale(r.versamenti.length, 'versamento', 'versamenti'),
    plurale(r.ricorrenti.length, 'evento ricorrente', 'eventi ricorrenti'), plurale(r.movimenti.length, 'movimento', 'movimenti'),
    plurale(r.conti.length, 'carta o conto', 'carte e conti'),
  ].join(', ');
}

/** Sostituisce il registro con quello di un file, o lo svuota. */
function apriSostituzione(ctx, { titolo, testo, conFile, conferma, nuovo }) {
  const { archivio } = ctx;
  let pronto = nuovo || null;
  monta(`<h2 id="finestra-titolo">${esc(titolo)}</h2>
<p class="nota">${esc(testo)}</p>
${conFile ? '<label class="campo"><span>File del registro</span><input type="file" id="sos-file" accept=".json,application/json"></label>' : ''}
<div class="avviso sangue">Ora nel registro: ${esc(riepilogo(archivio.registro))}. Tutto questo verrà sostituito.</div>
<div id="sos-esito" aria-live="polite"></div>
<p class="errore" data-errore role="alert" hidden></p>
<div class="piede"><div></div><div><button type="button" class="btn" data-chiudi>Annulla</button><button type="button" class="btn pieno" id="sos-vai"${pronto ? '' : ' disabled'}>${esc(conferma)}</button></div></div>`);
  const vai = radice.querySelector('#sos-vai');
  const esito = radice.querySelector('#sos-esito');
  const file = radice.querySelector('#sos-file');
  if (file) {
    file.addEventListener('change', async (e) => {
      const scelto = e.target.files && e.target.files[0];
      pronto = null;
      vai.disabled = true;
      if (!scelto) return;
      try {
        pronto = registroDaTesto(await leggiFile(scelto));
        esito.innerHTML = `<div class="avviso">Nel file: ${esc(riepilogo(pronto))}.</div>`;
        vai.disabled = false;
      } catch (errore) {
        esito.innerHTML = '';
        mostraErrore('Questo file non è un registro di FISCOOOO.');
      }
    });
  }
  vai.addEventListener('click', async () => {
    if (!pronto) return;
    if (vai.dataset.sicuro !== 'si') { vai.dataset.sicuro = 'si'; vai.textContent = 'Sicuro? Premi ancora'; return; }
    aperta.occupata = true;
    vai.disabled = true;
    try {
      await archivio.sostituisci(pronto, (fatti, totale) => { vai.textContent = `Scrivo… ${fatti} di ${totale}`; });
      chiudi();
      ctx.avvisa(conFile ? 'Registro importato.' : 'Registro svuotato.');
    } catch (errore) {
      aperta.occupata = false;
      vai.disabled = false;
      vai.textContent = conferma;
      mostraErrore('La scrittura si è interrotta a metà. Riprova: riparte da capo.');
    }
  });
}

export function apriImportaRegistro(ctx) {
  apriSostituzione(ctx, { titolo: 'Importa un registro', testo: 'Scegli un file esportato da FISCOOOO. Prende il posto di tutto ciò che c’è ora.', conFile: true, conferma: 'Sostituisci il registro' });
}

export function apriSvuota(ctx) {
  apriSostituzione(ctx, { titolo: 'Svuota il registro', testo: 'Cancella tutto e ricomincia da zero. Se non hai una copia, esportala prima.', conFile: false, conferma: 'Svuota tutto', nuovo: registroVuoto() });
}

const RIAPRI = { fattura: apriFattura, ricorrente: apriRicorrente, finanziamento: apriFinanziamento, movimento: apriMovimento, conto: apriConto, contante: apriContante, versamento: (ctx, id, valori) => apriVersamento(ctx, { id }, valori) };

/** Rimette aperta la finestra che c'era prima di un ricaricamento, con ciò che era stato digitato. */
export function riapri(ctx, salvata) {
  const apri = salvata && RIAPRI[salvata.chiave];
  if (!apri) return;
  const valori = { ...salvata.valori };
  for (const k of ['importo', 'budget', 'compensato', 'finanziato']) {
    if (typeof valori[k] === 'string') valori[k] = numeroDaCampo(valori[k]) ?? '';
  }
  apri(ctx, salvata.argomento || undefined, valori);
}
