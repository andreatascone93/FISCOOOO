// Avvio del registro: apre l'archivio, disegna le pagine e ascolta ciò che viene premuto.

import { profiloAnno } from '../engine/index.js';
import { apriArchivio, archivioEffimero } from './archivio.js';
import { leggi } from './conti.js';
import { registroEsempio } from './esempio.js';
import { esc, numeroDaCampo, oggiIso, plurale } from './formati.js';
import * as disegni from './disegni.js';
import * as viste from './viste.js';
import * as finestre from './finestre.js';
import { accendi, contaAllaRovescia, evoca } from './effetti.js';
import { banca, leggiBanca } from './banca.js';
import { gestionale, leggiGestionale, spiegaGestionale } from './gestionale.js';
import { apriApp, installa, preparaScrivania, scrivania, segnaScadenza } from './scrivania.js';

const app = document.getElementById('app');
const pezzi = Object.fromEntries([...app.querySelectorAll('[data-sez]')].map((el) => [el.dataset.sez, el]));
const schermate = [...app.querySelectorAll('[data-schermata]')];
const disegnato = {};
const SEZIONI = viste.SEZIONI.map(([id]) => id);

const adesso = new Date();
const vista = {
  anno: adesso.getFullYear(),
  mese: { anno: adesso.getFullYear(), mese: adesso.getMonth() + 1 },
  qui: SEZIONI.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'tributo',
  messaggio: null,
};
let archivio = null;
let archivioVero = null;
let ultima = null;
let inSospeso = false;
let nato = false;

const contesto = {
  get archivio() { return archivio; },
  get vista() { return vista; },
  get oggi() { return oggiIso(); },
  avvisa(testo) {
    vista.messaggio = testo;
    disegna();
    setTimeout(() => { if (vista.messaggio === testo) { vista.messaggio = null; disegna(); } }, 7000);
  },
};

/** Legge la banca, ma solo sul registro vero e quando l'archivio ha confermato ciò che contiene. */
async function guardaBanca(daBottone = false) {
  const vero = archivioVero || archivio;
  if (!vero || vero.stato.tipo !== 'privato' || !vero.stato.confermato || vero.stato.errore) return;
  const esito = await leggiBanca({ archivio: vero, oggi: oggiIso(), alCambio: disegna });
  if (esito && esito.movimenti) {
    contesto.avvisa(`Dalla banca: ${esito.movimenti} ${esito.movimenti === 1 ? 'movimento nuovo' : 'movimenti nuovi'}${esito.incassate ? `, ${esito.incassate} ${esito.incassate === 1 ? 'fattura incassata' : 'fatture incassate'}` : ''}.`);
  } else if (daBottone && esito) contesto.avvisa('Dalla banca: niente di nuovo.');
  else if (daBottone && banca.stato !== 'pronta') finestre.apriBanca(contesto);
}
contesto.rileggiBanca = () => { guardaBanca(true); };

/** Legge le fatture dal gestionale, con le stesse cautele della banca. */
async function guardaGestionale(daBottone = false) {
  const vero = archivioVero || archivio;
  if (!vero || vero.stato.tipo !== 'privato' || !vero.stato.confermato || vero.stato.errore) return;
  const esito = await leggiGestionale({ archivio: vero, alCambio: disegna });
  if (esito && (esito.nuove || esito.tolte)) {
    contesto.avvisa(`Dal gestionale: ${[esito.nuove ? plurale(esito.nuove, 'fattura nuova', 'fatture nuove') : '', esito.tolte ? plurale(esito.tolte, 'fattura tolta perché stornata', 'fatture tolte perché stornate') : ''].filter(Boolean).join(', ')}.`);
  } else if (daBottone) contesto.avvisa(esito ? 'Dal gestionale: niente di nuovo.' : gestionale.codice ? spiegaGestionale(gestionale.codice) : 'Il collegamento con il gestionale non è ancora acceso.');
}

/** Una alla volta: la banca abbina gli incassi alle fatture, quindi le fatture arrivano prima. */
async function guardaFuori() {
  await guardaGestionale().catch((errore) => console.error(errore));
  await guardaBanca();
}

function staScrivendo(el) {
  const attivo = document.activeElement;
  return attivo && el.contains(attivo) && /^(INPUT|SELECT|TEXTAREA)$/.test(attivo.tagName);
}

/** Mette l'HTML in una sezione solo se è cambiato, e mai mentre lì dentro si sta scrivendo. */
function metti(nome, html) {
  const el = pezzi[nome];
  if (!el || disegnato[nome] === html) return;
  if (staScrivendo(el)) { inSospeso = true; return; }
  const attivo = document.activeElement;
  let ritrova = null;
  if (attivo && el.contains(attivo) && attivo.dataset && attivo.dataset.azione) {
    ritrova = `[data-azione="${attivo.dataset.azione}"]${['campo', 'valore', 'id', 'passo', 'dove'].filter((k) => attivo.dataset[k] !== undefined).map((k) => `[data-${k}="${CSS.escape(attivo.dataset[k])}"]`).join('')}`;
  }
  disegnato[nome] = html;
  el.innerHTML = html;
  if (ritrova) { const stesso = el.querySelector(ritrova); if (stesso) stesso.focus({ preventScroll: true }); }
}

function registroVuoto(r) {
  return !r.fatture.length && !r.versamenti.length && !r.ricorrenti.length && !r.conti.length && !r.movimenti.length && !Object.keys(r.profili).length;
}

function disegna() {
  if (!archivio) return;
  inSospeso = false;
  try {
    const inEsempio = archivio.stato.tipo === 'esempio';
    const avviso = vista.messaggio ? `<div class="striscia calma" role="status">${esc(vista.messaggio)}</div>` : '';
    metti('strisce', viste.strisce(archivio, inEsempio) + avviso);
    app.classList.toggle('attesa', !archivio.stato.pronto);
    if (!archivio.stato.pronto) {
      metti('soglia', viste.soglia());
      for (const nome of ['testata', 'battito', 'benvenuto', 'motto', 'piede', ...SEZIONI]) metti(nome, '');
      return;
    }
    metti('soglia', '');
    const registro = archivio.registro;
    const v = leggi(registro, vista, oggiIso());
    ultima = v;
    metti('testata', viste.testata(v, vista.qui, scrivania.invito));
    if (!inEsempio && vista.anno === Number(oggiIso().slice(0, 4))) segnaScadenza(v.scadenze || []);
    // Finché l'archivio non ha confermato, un registro senza voci non è ancora un registro vuoto.
    metti('benvenuto', registroVuoto(registro) && archivio.stato.confermato !== false ? viste.benvenuto() : '');
    metti('tributo', viste.tributo(v));
    metti('motto', viste.motto());
    metti('scadenze', viste.scadenze(v));
    // Il polso della cassa resta in vista su ogni schermata, tranne la sua.
    metti('battito', vista.qui === 'cassa' ? '' : viste.battito(v));
    metti('cassa', viste.cassa(v, registro));
    metti('carte', viste.carte(v, registro, banca));
    metti('catene', viste.catene(v, registro));
    metti('fatture', viste.fatture(v, registro, gestionale));
    metti('patto', viste.patto(v, registro, archivio));
    metti('piede', viste.piede(archivio));
    for (const el of schermate) el.hidden = el.dataset.schermata !== vista.qui;
    if (!nato) {
      nato = true;
      app.classList.add('nascita');
      setTimeout(() => evoca(app), 80);
      setTimeout(() => app.classList.remove('nascita'), 3600);
    }
  } catch (errore) {
    console.error(errore);
    metti('strisce', `<div class="striscia" role="alert">Qualcosa si è rotto nel disegnare il registro: ${esc(errore.message)}</div>`);
  }
}

/** Cambia schermata: se ne vede una alla volta, e ognuna riparte dall'alto con le sue cifre che affiorano. */
function vai(dove) {
  if (!SEZIONI.includes(dove)) return;
  const cambia = vista.qui !== dove;
  vista.qui = dove;
  try { history.replaceState(null, '', `#${dove}`); } catch (errore) { /* l'indirizzo resta com'è */ }
  disegna();
  if (!cambia) return;
  const schermata = schermate.find((el) => el.dataset.schermata === dove);
  if (schermata && !schermata.hidden) {
    schermata.classList.remove('entra');
    // Rileggere una misura fa ripartire l'animazione anche se la classe c'era già.
    void schermata.offsetWidth;
    schermata.classList.add('entra');
    evoca(schermata);
  }
  scrollTo({ top: 0, behavior: 'auto' });
  // Su schermi stretti l'indice scorre di lato: la voce scelta resta in vista.
  const voce = app.querySelector('.indice .attiva');
  const indice = voce && voce.parentElement;
  if (indice && indice.scrollWidth > indice.clientWidth) indice.scrollTo({ left: voce.offsetLeft - (indice.clientWidth - voce.offsetWidth) / 2, behavior: 'smooth' });
}

/** Una scelta nel patto: scrive le regole dell'anno che si sta guardando. */
function cambiaPatto(campo, valore) {
  const registro = archivio.registro;
  const p = profiloAnno(registro.profili, vista.anno, registro.impostazioni);
  const proprie = Object.prototype.hasOwnProperty.call(registro.profili, vista.anno);
  const nuovo = {
    regime: 'forfettario', aliquota: p.aliquota, coefficiente: p.coefficiente, cassa: p.cassa, metodoAcconti: p.metodoAcconti,
    enpap: { ...p.enpap }, gestioneSeparata: { ...p.gestioneSeparata }, personalizzata: { ...p.personalizzata },
    previsionale: proprie ? { ...p.previsionale } : {},
  };
  const cifra = () => Math.max(0, numeroDaCampo(valore) ?? 0);
  if (campo === 'regime') nuovo.aliquota = valore === 'forfettario-15' ? 0.15 : 0.05;
  else if (campo === 'coefficiente') nuovo.coefficiente = valore;
  else if (campo === 'cassa') nuovo.cassa = valore;
  else if (campo === 'acconti') nuovo.metodoAcconti = valore;
  else if (campo === 'enpap-aliquota') nuovo.enpap.aliquotaSoggettivo = Number(valore);
  else if (campo === 'enpap-riduzione') nuovo.enpap.riduzione = valore;
  else if (campo === 'gs-altra') nuovo.gestioneSeparata.altraCassa = Boolean(valore);
  else if (campo === 'altra-reddito') nuovo.personalizzata.aliquotaReddito = cifra() / 100;
  else if (campo === 'altra-lordo') nuovo.personalizzata.aliquotaLordo = cifra() / 100;
  else if (campo === 'altra-fisso') nuovo.personalizzata.fisso = cifra();
  else if (campo === 'altra-minimo') nuovo.personalizzata.minimo = cifra();
  else if (campo === 'previsione') {
    const n = numeroDaCampo(valore);
    if (n === null || n < 0) delete nuovo.previsionale.imposta; else nuovo.previsionale.imposta = n;
  } else return;
  archivio.salvaProfilo(vista.anno, nuovo).catch(() => {});
}

/** L'anno di apertura della partita IVA o di iscrizione alla cassa: da lì si contano gli anni. */
function cambiaStoria(campo, valore) {
  if (!['inizioAttivita', 'inizioEnpap'].includes(campo)) return;
  const attuali = archivio.registro.impostazioni || {};
  const scritto = String(valore).trim();
  const { [campo]: tolto, ...resto } = attuali;
  if (!scritto) {
    if (tolto !== undefined) archivio.salvaImpostazioni(resto).catch(() => {});
    return;
  }
  const anno = Number(scritto);
  if (!/^\d{4}$/.test(scritto) || anno < 1950 || anno > new Date().getFullYear() + 1) {
    // Rimette nel campo l'anno che c'era, e dice perché.
    delete disegnato.patto;
    contesto.avvisa("Scrivi l'anno con quattro cifre, per esempio 2024.");
    return;
  }
  if (attuali[campo] !== anno) archivio.salvaImpostazioni({ ...resto, [campo]: anno }).catch(() => {});
}

/** Un regalo: un'entrata che non è reddito. Se c'è il contante, si parte da lì. */
function nuovoRegalo() {
  const tasca = archivio.registro.conti.find((c) => c.tipo === 'contante');
  finestre.apriMovimento(contesto, null, { verso: 'entrata', data: oggiIso(), descrizione: 'Regalo', legame: 'regalo', conto: tasca ? tasca.id : '' });
}

const azioni = {
  evoca: () => evoca(app),
  anno: (d) => { vista.anno += Number(d.passo); disegna(); evoca(app); },
  mese: (d) => {
    const i = vista.mese.anno * 12 + (vista.mese.mese - 1) + Number(d.passo);
    vista.mese = { anno: Math.floor(i / 12), mese: (i % 12) + 1 };
    disegna();
  },
  vai: (d) => vai(d.dove),
  fattura: (d) => finestre.apriFattura(contesto, d.id),
  paga: (d) => { const scadenza = ultima && ultima.scadenze && ultima.scadenze[Number(d.i)]; if (scadenza) finestre.apriVersamento(contesto, { scadenza }); },
  versamento: (d) => finestre.apriVersamento(contesto, { id: d.id }),
  ricorrente: (d) => {
    const evento = d.id ? archivio.registro.ricorrenti.find((e) => e.id === d.id) : null;
    if (evento && evento.tipo === 'finanziamento') finestre.apriFinanziamento(contesto, d.id); else finestre.apriRicorrente(contesto, d.id);
  },
  finanziamento: (d) => finestre.apriFinanziamento(contesto, d.id),
  movimento: (d) => finestre.apriMovimento(contesto, d.id),
  regalo: () => nuovoRegalo(),
  conto: (d) => finestre.apriConto(contesto, d.id),
  contante: () => finestre.apriContante(contesto),
  importa: () => finestre.apriImporta(contesto),
  banca: () => finestre.apriBanca(contesto),
  gestionale: () => { guardaGestionale(true); },
  esporta: () => finestre.apriEsporta(contesto),
  'importa-registro': () => finestre.apriImportaRegistro(contesto),
  svuota: () => finestre.apriSvuota(contesto),
  patto: (d) => cambiaPatto(d.campo, d.valore),
  'patto-eredita': () => archivio.eliminaProfilo(vista.anno).catch(() => {}),
  esempio: () => {
    archivioVero = archivioVero || archivio;
    archivio = archivioEffimero(registroEsempio(new Date().getFullYear()), disegna);
    disegna();
    evoca(app);
  },
  'esempio-esci': () => { if (archivioVero) { archivio = archivioVero; archivioVero = null; disegna(); evoca(app); } },
  'errore-chiudi': () => { archivio.stato.errore = null; disegna(); },
  // Vanno chiamate qui, dentro il clic: Claude installa e apre l'app solo su un gesto di chi guarda.
  'app-installa': () => {
    installa().then((esito) => {
      if (esito === 'installed') contesto.avvisa("L'app si sta installando: tra poco la trovi tra le tue applicazioni.");
      else if (esito !== 'cancelled') contesto.avvisa("Da qui non riesco a installarla. Nell'app di Claude per computer apri il menu di questa pagina e scegli di installarla come app.");
    }).catch(() => contesto.avvisa("Da qui non riesco a installarla. Nell'app di Claude per computer apri il menu di questa pagina e scegli di installarla come app."));
  },
  'app-apri': () => { apriApp().catch(() => {}); },
};

/** I comandi del menu dell'app installata. Non fanno niente finché il registro non è aperto. */
const seAperto = (azione) => () => { if (archivio && archivio.stato.pronto && archivio.registro) azione(); };
const comandi = {
  fattura: seAperto(() => finestre.apriFattura(contesto)),
  movimento: seAperto(() => finestre.apriMovimento(contesto)),
  regalo: seAperto(() => nuovoRegalo()),
  ricorrente: seAperto(() => finestre.apriRicorrente(contesto)),
  finanziamento: seAperto(() => finestre.apriFinanziamento(contesto)),
  versamento: seAperto(() => finestre.apriVersamento(contesto, {})),
  importa: seAperto(() => { if (archivio.registro.conti.length) finestre.apriImporta(contesto); else contesto.avvisa('Prima aggiungi una carta o un conto: i movimenti hanno bisogno di un arcano sotto cui stare.'); }),
  esporta: seAperto(() => finestre.apriEsporta(contesto)),
  'anno-prima': seAperto(() => azioni.anno({ passo: -1 })),
  'anno-dopo': seAperto(() => azioni.anno({ passo: 1 })),
};
for (const nome of SEZIONI) comandi[nome] = seAperto(() => vai(nome));

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-azione]');
  if (!el || el.disabled) return;
  const azione = azioni[el.dataset.azione];
  if (!azione) return;
  if (el.tagName === 'A') e.preventDefault();
  azione(el.dataset, el);
});
app.addEventListener('change', (e) => {
  const el = e.target.closest('[data-patto]');
  if (el) cambiaPatto(el.dataset.patto, el.type === 'checkbox' ? el.checked : el.value);
  const storia = e.target.closest('[data-storia]');
  if (storia) cambiaStoria(storia.dataset.storia, storia.value);
  const converti = e.target.closest('[data-converti]');
  if (converti && converti.value) {
    const id = converti.value;
    converti.value = '';
    converti.blur();
    finestre.apriFinanziamento(contesto, id);
  }
});
app.addEventListener('focusout', () => { if (inSospeso) setTimeout(disegna, 0); });
addEventListener('hashchange', () => { const dove = location.hash.slice(1); if (SEZIONI.includes(dove) && dove !== vista.qui) vai(dove); });

async function avvia(caldo = {}) {
  if (Number.isInteger(caldo.anno)) vista.anno = caldo.anno;
  if (caldo.mese && Number.isInteger(caldo.mese.anno) && Number.isInteger(caldo.mese.mese)) vista.mese = caldo.mese;
  if (SEZIONI.includes(caldo.qui)) vista.qui = caldo.qui;
  pezzi.volo.innerHTML = disegni.pipistrelli() + disegni.filtroSangue();
  finestre.preparaFinestre(document.getElementById('finestre'));
  accendi(app);
  contaAllaRovescia(app);
  // L'app da scrivania si prepara per conto suo: fuori dall'app di Claude può non rispondere per un pezzo.
  preparaScrivania({ alCambio: disegna, comandi }).catch(() => {});
  // Finché l'archivio non risponde si vede la soglia, non una pagina di zeri.
  archivio = { registro: null, stato: { tipo: 'attesa', pronto: false } };
  disegna();
  archivio = await apriArchivio(disegna);
  disegna();
  // Gestionale e banca si guardano appena il registro è confermato, poi ogni mezz'ora finché la pagina resta aperta.
  let giri = 0;
  const attesaBanca = setInterval(() => {
    giri += 1;
    const vero = archivioVero || archivio;
    if (vero.stato.confermato) guardaFuori();
    if (vero.stato.confermato || giri > 120) clearInterval(attesaBanca);
  }, 1000);
  setInterval(() => { if (!document.hidden) guardaFuori(); }, 30 * 60000);
  if (caldo.bozza) {
    const quandoPronto = setInterval(() => {
      if (!archivio.stato.pronto) return;
      clearInterval(quandoPronto);
      finestre.riapri(contesto, caldo.bozza);
    }, 150);
  }
}

// Se la pagina viene aggiornata mentre è aperta, l'anno, il mese e ciò che si stava scrivendo non si perdono.
const caldo = globalThis.claude && globalThis.claude.hot;
if (caldo && caldo.snapshot) caldo.snapshot(() => ({ anno: vista.anno, mese: vista.mese, qui: vista.qui, bozza: finestre.bozza() }));
if (caldo && caldo.ready) caldo.ready((dati) => avvia(dati || {}));
else avvia((caldo && caldo.data) || {});
