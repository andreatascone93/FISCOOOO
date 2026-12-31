// La parte viva della pagina: la luce di candela che segue il puntatore, l'occhio che guarda,
// le cifre che affiorano dall'inchiostro e il conto alla rovescia della prossima scadenza.

const quieto = () => globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;

function scriviCifra(n) {
  const [interi, decimali] = n.toFixed(2).split('.');
  return `${interi.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decimali}`;
}

let giro = 0;

/** Fa risalire tutte le cifre da zero, con la cifra grande che affiora deformata come inchiostro. */
export function evoca(radice) {
  if (quieto()) return;
  cancelAnimationFrame(giro);
  const voci = [];
  // Le cifre delle schermate nascoste restano ferme: affiorano quando ci si arriva.
  [...radice.querySelectorAll('[data-up]')].filter((el) => !el.closest('[hidden]')).forEach((el, i) => {
    const nodo = el.firstChild;
    if (!nodo || nodo.nodeType !== 3) return;
    const testo = el.dataset.vero || nodo.nodeValue;
    const valore = parseFloat(testo.replace(/\./g, '').replace(',', '.'));
    if (Number.isNaN(valore)) return;
    el.dataset.vero = testo;
    voci.push({ el, nodo, testo, valore, ritardo: Math.min(i, 12) * 120 });
  });
  const eroe = radice.querySelector('[data-hero]');
  const mappa = radice.querySelector('#bleed feDisplacementMap');
  const inizio = performance.now();
  const durata = 2200;
  if (eroe && mappa) eroe.style.filter = 'url(#bleed)';
  const passo = (ora) => {
    let vivo = false;
    for (const v of voci) {
      const p = Math.min(1, Math.max(0, (ora - inizio - v.ritardo) / durata));
      if (p < 1) { vivo = true; v.nodo.nodeValue = scriviCifra(v.valore * (1 - (1 - p) ** 4)); } else if (v.nodo.nodeValue !== v.testo) { v.nodo.nodeValue = v.testo; delete v.el.dataset.vero; }
    }
    const q = Math.min(1, Math.max(0, (ora - inizio) / durata));
    if (eroe && mappa) {
      if (q < 1) mappa.setAttribute('scale', String(Math.round(70 * (1 - q) ** 2)));
      else { eroe.style.filter = ''; mappa.setAttribute('scale', '0'); }
    }
    if (vivo || q < 1) giro = requestAnimationFrame(passo);
  };
  giro = requestAnimationFrame(passo);
}

/** Luce, occhio e motto seguono il puntatore; dopo un po' di quiete tornano a muoversi da soli. */
export function accendi(radice) {
  let riposo = 0;
  const lascia = () => {
    for (const el of radice.querySelectorAll('[data-iris], [data-motto]')) { el.style.animation = ''; el.style.transform = ''; el.style.backgroundPosition = ''; }
  };
  radice.addEventListener('pointermove', (e) => {
    if (quieto()) return;
    const r = radice.getBoundingClientRect();
    const luce = radice.querySelector('[data-glow]');
    if (luce) {
      luce.style.animation = 'flick 3.1s infinite';
      luce.style.transform = `translate(${Math.round(e.clientX - r.left - 450)}px,${Math.round(e.clientY - r.top - 450)}px)`;
    }
    const occhio = radice.querySelector('[data-eye]');
    const iride = radice.querySelector('[data-iris]');
    if (occhio && iride) {
      const b = occhio.getBoundingClientRect();
      const dx = e.clientX - (b.left + b.width / 2);
      const dy = e.clientY - (b.top + b.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 240);
      iride.style.animation = 'none';
      iride.style.transform = `translate(${((dx / d) * 9 * k).toFixed(2)}px,${((dy / d) * 5 * k).toFixed(2)}px)`;
    }
    const motto = radice.querySelector('[data-motto]');
    if (motto) {
      const m = motto.getBoundingClientRect();
      motto.style.animation = 'none';
      motto.style.backgroundPosition = `${Math.round(e.clientX - m.left - 220)}px ${Math.round(e.clientY - m.top - 220)}px, 0 0`;
    }
    clearTimeout(riposo);
    riposo = setTimeout(lascia, 2600);
  });
  radice.addEventListener('pointerleave', lascia);
}

const due = (n) => String(n).padStart(2, '0');

/** Aggiorna ogni secondo il conto alla rovescia delle scadenze che incombono. */
export function contaAllaRovescia(radice) {
  const batti = () => {
    if (quieto()) return;
    for (const el of radice.querySelectorAll('[data-count][data-fino]')) {
      const [a, m, g] = el.dataset.fino.split('-').map(Number);
      const s = Math.floor((new Date(a, m - 1, g).getTime() - Date.now()) / 1000);
      const testo = s <= 0 ? 'oggi' : `${Math.floor(s / 86400)}g ${due(Math.floor((s % 86400) / 3600))}:${due(Math.floor((s % 3600) / 60))}:${due(s % 60)}`;
      if (el.textContent !== testo) el.textContent = testo;
    }
  };
  batti();
  return setInterval(batti, 1000);
}
