// L'app da scrivania: quando il registro viene installato dall'app di Claude prende una finestra sua,
// un'icona, un menu e un numero sull'icona quando una scadenza incombe. Altrove offre solo l'invito a installarla.

/** Ciò che le schermate hanno bisogno di sapere. */
export const scrivania = {
  /** 'disponibile' (si può installare), 'installata' (c'è già, si può aprire) oppure null. */
  invito: null,
  /** Vero dentro la finestra dell'app installata. */
  finestra: false,
};

// Sempre le stesse opzioni: se cambiassero a ogni avvio la finestra si ricostruirebbe senza fine.
const FINESTRA = { titleBarStyle: 'hiddenInset', dragHeight: 40, backgroundColor: '#0c0a0b', width: 1320, height: 900, minWidth: 380, minHeight: 560 };
const CHIAVE_TENTATIVI = 'fiscoooo.finestra.tentativi';

let api = null;
let avvisaCambio = () => {};
let targaMessa = null;

/** L'icona: l'occhio del fisco su una tessera nera bordata d'oro. Restituisce un PNG come indirizzo data:. */
export function iconaApp(lato = 256) {
  const tela = document.createElement('canvas');
  tela.width = lato;
  tela.height = lato;
  const c = tela.getContext('2d');
  const u = lato / 256;
  c.scale(u, u);

  // la tessera, con gli angoli arrotondati che l'icona di un'app deve portarsi da sé
  const margine = 22;
  const largo = 256 - margine * 2;
  const raggio = 48;
  const tessera = new Path2D();
  tessera.roundRect(margine, margine, largo, largo, raggio);
  c.save();
  c.shadowColor = 'rgba(0, 0, 0, .45)';
  c.shadowBlur = 10;
  c.shadowOffsetY = 4;
  c.fillStyle = '#0C0A0B';
  c.fill(tessera);
  c.restore();
  c.save();
  c.clip(tessera);
  const luce = c.createRadialGradient(128, 96, 10, 128, 128, 170);
  luce.addColorStop(0, '#2A1A1B');
  luce.addColorStop(0.55, '#151112');
  luce.addColorStop(1, '#0C0A0B');
  c.fillStyle = luce;
  c.fillRect(0, 0, 256, 256);
  c.restore();
  c.lineWidth = 3;
  c.strokeStyle = '#C8A766';
  c.stroke(tessera);
  const filetto = new Path2D();
  filetto.roundRect(margine + 9, margine + 9, largo - 18, largo - 18, raggio - 8);
  c.lineWidth = 1;
  c.strokeStyle = 'rgba(200, 167, 102, .45)';
  c.stroke(filetto);

  // l'occhio
  const occhio = new Path2D();
  occhio.moveTo(54, 128);
  occhio.quadraticCurveTo(128, 62, 202, 128);
  occhio.quadraticCurveTo(128, 194, 54, 128);
  occhio.closePath();
  c.fillStyle = '#0C0A0B';
  c.fill(occhio);
  c.lineWidth = 6;
  c.lineJoin = 'round';
  c.strokeStyle = '#C8A766';
  c.stroke(occhio);
  c.save();
  c.clip(occhio);
  const iride = c.createRadialGradient(124, 122, 4, 128, 128, 30);
  iride.addColorStop(0, '#FF6B6F');
  iride.addColorStop(0.55, '#E5484D');
  iride.addColorStop(1, '#7A1218');
  c.fillStyle = iride;
  c.beginPath();
  c.arc(128, 128, 29, 0, Math.PI * 2);
  c.fill();
  c.restore();
  c.lineWidth = 3;
  c.strokeStyle = '#C8A766';
  c.beginPath();
  c.arc(128, 128, 29, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = '#0C0A0B';
  c.beginPath();
  c.arc(128, 128, 11, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(255, 255, 255, .85)';
  c.beginPath();
  c.arc(119, 119, 4.5, 0, Math.PI * 2);
  c.fill();

  // le ciglia sopra, la goccia sotto
  c.lineCap = 'round';
  c.lineWidth = 4;
  c.strokeStyle = '#C8A766';
  for (const [x1, y1, x2, y2] of [[128, 80, 128, 62], [98, 88, 90, 72], [158, 88, 166, 72]]) {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  }
  c.fillStyle = '#E5484D';
  c.beginPath();
  c.moveTo(128, 172);
  c.bezierCurveTo(118, 188, 116, 196, 128, 204);
  c.bezierCurveTo(140, 196, 138, 188, 128, 172);
  c.fill();

  return tela.toDataURL('image/png');
}

function tentativiRecenti() {
  try {
    const letti = JSON.parse(globalThis.localStorage.getItem(CHIAVE_TENTATIVI) || '[]');
    return Array.isArray(letti) ? letti.filter((t) => Date.now() - t < 20000) : [];
  } catch (errore) {
    return [];
  }
}

async function vestiFinestra(desktop) {
  // Tre tentativi in venti secondi vogliono dire che la finestra si sta ricaricando a vuoto: si lascia com'è.
  const recenti = tentativiRecenti();
  if (recenti.length >= 3) return;
  try { globalThis.localStorage.setItem(CHIAVE_TENTATIVI, JSON.stringify([...recenti, Date.now()])); } catch (errore) { /* senza memoria si prova lo stesso */ }
  await desktop.window.setOptions(FINESTRA);
}

function modelloMenu(comandi, conFinestre) {
  const voce = (label, comando, accelerator) => ({ label, ...(accelerator ? { accelerator } : {}), click: () => comandi[comando]() });
  return [
    { label: 'Registro', submenu: [
      voce('Nuova fattura', 'fattura', 'CmdOrCtrl+N'),
      voce('Nuovo movimento', 'movimento', 'CmdOrCtrl+Shift+N'),
      voce('Nuovo regalo', 'regalo'),
      voce('Nuovo evento ricorrente', 'ricorrente'),
      voce('Nuovo finanziamento', 'finanziamento'),
      voce('Registra un versamento', 'versamento'),
      { type: 'separator' },
      voce('Importa movimenti…', 'importa', 'CmdOrCtrl+I'),
      voce('Esporta il registro…', 'esporta', 'CmdOrCtrl+E'),
    ] },
    { role: 'editMenu' },
    { label: 'Vai', submenu: [
      voce('Il tributo', 'tributo', 'CmdOrCtrl+1'),
      voce('Le scadenze', 'scadenze', 'CmdOrCtrl+2'),
      voce('La cassa', 'cassa', 'CmdOrCtrl+3'),
      voce('Le carte', 'carte', 'CmdOrCtrl+4'),
      voce('Le catene', 'catene', 'CmdOrCtrl+5'),
      voce('Le fatture', 'fatture', 'CmdOrCtrl+6'),
      voce('Il patto', 'patto', 'CmdOrCtrl+7'),
      { type: 'separator' },
      voce('Anno precedente', 'anno-prima', 'CmdOrCtrl+['),
      voce('Anno successivo', 'anno-dopo', 'CmdOrCtrl+]'),
    ] },
    ...(conFinestre ? [{ role: 'windowMenu' }] : []),
  ];
}

async function mettiMenu(desktop, comandi) {
  if (!desktop.Menu || typeof desktop.Menu.setApplicationMenu !== 'function') return;
  try {
    await desktop.Menu.setApplicationMenu(modelloMenu(comandi, true));
  } catch (errore) {
    // Se il menu Finestra non è gradito, si tiene tutto il resto.
    await desktop.Menu.setApplicationMenu(modelloMenu(comandi, false)).catch(() => {});
  }
}

async function leggiInvito() {
  if (!api || !api.install || typeof api.install.state !== 'function') return;
  try {
    const stato = await api.install.state();
    const nuovo = stato === 'available' ? 'disponibile' : stato === 'installed' && !scrivania.finestra && typeof api.install.open === 'function' ? 'installata' : null;
    if (nuovo !== scrivania.invito) { scrivania.invito = nuovo; avvisaCambio(); }
  } catch (errore) { /* nessun invito */ }
}

/**
 * Da chiamare una volta all'avvio, senza aspettarla: fuori dall'app di Claude può non rispondere per un pezzo.
 * @param {{ alCambio: () => void, comandi: Record<string, () => void> }} opzioni
 */
export async function preparaScrivania({ alCambio, comandi }) {
  const claude = globalThis.claude;
  if (!claude || typeof claude.use !== 'function') return;
  const desktop = await claude.use('desktop').catch(() => null);
  if (!desktop) return;
  api = desktop;
  avvisaCambio = alCambio;
  if (desktop.window && desktop.app && desktop.app.dock) {
    scrivania.finestra = true;
    document.documentElement.classList.add('app-finestra');
    try { desktop.app.dock.setIcon(iconaApp()).catch(() => {}); } catch (errore) { /* l'app resta con l'icona di serie */ }
    const piattaforma = desktop.os && typeof desktop.os.platform === 'function' ? await desktop.os.platform().catch(() => '') : '';
    if (piattaforma === 'darwin') document.documentElement.classList.add('app-mac');
    vestiFinestra(desktop).catch(() => {});
    mettiMenu(desktop, comandi).catch(() => {});
    alCambio();
  }
  await leggiInvito();
}

/** Installa l'app. Va chiamata direttamente dal clic, senza attese prima: altrimenti Claude rifiuta. */
export function installa() {
  if (!api || !api.install) return Promise.resolve('unavailable');
  return api.install.request().then((esito) => {
    if (esito === 'installed') { scrivania.invito = typeof api.install.open === 'function' ? 'installata' : null; avvisaCambio(); }
    return esito;
  });
}

/** Apre l'app già installata. Anche questa direttamente dal clic. */
export function apriApp() {
  if (!api || !api.install || typeof api.install.open !== 'function') return Promise.resolve('unavailable');
  return api.install.open();
}

/**
 * Il numero sull'icona: i giorni alla prossima scadenza quando sono trenta o meno, un punto esclamativo se è scaduta.
 * @param {Array<{ stato: string, giorniMancanti: number }>} scadenze quelle dell'anno in corso e del successivo
 */
export function segnaScadenza(scadenze) {
  if (!scrivania.finestra || !api || !api.app || !api.app.dock || typeof api.app.dock.setBadge !== 'function') return;
  const scaduta = scadenze.some((s) => s.stato === 'scaduta');
  const prossima = scadenze.find((s) => s.stato === 'prossima');
  const testo = scaduta ? '!' : prossima && prossima.giorniMancanti <= 30 ? `${prossima.giorniMancanti}g` : '';
  if (testo === targaMessa) return;
  targaMessa = testo;
  api.app.dock.setBadge(testo).catch(() => {});
}
