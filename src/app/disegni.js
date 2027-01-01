// Le illustrazioni della Cripta, disegnate a mano in SVG e animate dal foglio di stile.
// Ogni funzione restituisce il disegno come testo pronto da inserire nella pagina.

export const pipistrelli = () => `<div class="volo" aria-hidden="true">
<div class="bat" style="top: 12px"><div class="batb"><svg width="36" height="17" viewBox="0 0 34 16" fill="none" stroke-linejoin="round"><g class="wing"><path d="M15 7C11 2 6 2 1 5C4 6 5 8 5 10C7 8 9 8 10 10C11 8 13 8 15 9Z" fill="var(--bg)" stroke="var(--gold)" stroke-width="0.9"></path><path d="M19 7C23 2 28 2 33 5C30 6 29 8 29 10C27 8 25 8 24 10C23 8 21 8 19 9Z" fill="var(--bg)" stroke="var(--gold)" stroke-width="0.9"></path></g><path d="M15 5l1 2.4h2l1-2.4-1.6 1.4h-0.8z" fill="var(--gold)"></path><ellipse cx="17" cy="9" rx="2.5" ry="3.8" fill="var(--bg)" stroke="var(--gold)" stroke-width="0.9"></ellipse></svg></div></div>
<div class="bat" style="top: 40px; animation-delay: 1.1s"><div class="batb" style="animation-delay: 0.4s"><svg width="24" height="11" viewBox="0 0 34 16" fill="none" stroke-linejoin="round"><g class="wing"><path d="M15 7C11 2 6 2 1 5C4 6 5 8 5 10C7 8 9 8 10 10C11 8 13 8 15 9Z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.1"></path><path d="M19 7C23 2 28 2 33 5C30 6 29 8 29 10C27 8 25 8 24 10C23 8 21 8 19 9Z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.1"></path></g><ellipse cx="17" cy="9" rx="2.5" ry="3.8" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.1"></ellipse></svg></div></div>
</div>`;

export const filtroSangue = () => `<svg aria-hidden="true" width="0" height="0" style="position: absolute"><filter id="bleed" x="-10%" y="-30%" width="120%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="2" seed="7" result="n"></feTurbulence><feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"></feDisplacementMap></filter></svg>`;

export const occhio = () => `<svg data-eye aria-hidden="true" width="72" height="46" viewBox="0 0 72 46" fill="none">
<clipPath id="lidclip"><path d="M3 23Q36 -7 69 23Q36 53 3 23Z"></path></clipPath>
<g class="lid">
<path d="M3 23Q36 -7 69 23Q36 53 3 23Z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.2"></path>
<g clip-path="url(#lidclip)">
<g class="iris" data-iris>
<circle cx="36" cy="23" r="11" fill="var(--pan)" stroke="var(--gold)" stroke-width="1.2"></circle>
<circle cx="36" cy="23" r="5" fill="var(--acc)"></circle>
<circle cx="33.4" cy="20.2" r="1.4" fill="var(--ink)"></circle>
</g>
</g>
</g>
</svg>`;

export const ragno = () => `<div class="spi" aria-hidden="true">
<svg width="26" height="210" viewBox="0 0 26 210" fill="none" stroke-linecap="round">
<g class="spd">
<path d="M13 -220V178" stroke="var(--mute)" stroke-width="0.7"></path>
<g class="legs"><path d="M9 182q-7-6-8 2M9 185q-8-1-8 6M9 188q-6 3-6 9M10 190q-3 5-2 10M17 182q7-6 8 2M17 185q8-1 8 6M17 188q6 3 6 9M16 190q3 5 2 10" stroke="var(--gold)" stroke-width="1"></path></g>
<circle cx="13" cy="184" r="6" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.2"></circle>
<circle cx="13" cy="192" r="3.6" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.2"></circle>
<circle cx="11.6" cy="192.8" r="0.9" fill="var(--acc)"></circle><circle cx="14.4" cy="192.8" r="0.9" fill="var(--acc)"></circle>
</g>
</svg>
</div>`;

/**
 * L'Esattore con la falce che gocciola nell'ampolla.
 * @param {number} frazione quanta parte del tributo è già stata versata, da 0 a 1
 * @param {string} etichetta descrizione per chi non vede il disegno
 */
export function esattore(frazione, etichetta) {
  const livello = Math.round(226 - Math.min(1, Math.max(0, frazione)) * 174);
  return `<svg role="img" aria-label="${etichetta}" width="238" height="240" viewBox="0 0 250 252" fill="none" stroke-linecap="round" stroke-linejoin="round">
<clipPath id="tube"><path d="M196 52h28v160a14 14 0 0 1-28 0z"></path></clipPath>
<path d="M6 239h238" stroke="var(--line)" stroke-width="1.2"></path>
<g clip-path="url(#tube)"><g transform="translate(178 0)"><g class="liq-in"><g class="liq" style="transform: translateY(${livello}px)"><g class="rip"><path class="wav" d="M-32 0q8-3 16 0t16 0 16 0 16 0 16 0 16 0 16 0v60h-128z" fill="var(--acc)"></path></g></g></g></g></g>
<circle class="drp" cx="210" cy="50" r="3" fill="var(--acc)"></circle>
<path d="M196 52h28v160a14 14 0 0 1-28 0z" stroke="var(--gold)" stroke-width="1.2"></path>
<path d="M190 52h40M224 96h-8M224 139h-8M224 183h-8M192 239h36" stroke="var(--gold)" stroke-width="1.2"></path>
<ellipse cx="66" cy="240" rx="42" ry="3.5" fill="#000000" opacity="0.5"></ellipse>
<path d="M118 237L128 22" stroke="var(--gold)" stroke-width="2.2"></path>
<path d="M127 25C150 5 198 12 211 47C191 31 157 29 128 39Z" fill="var(--line)" stroke="var(--gold)" stroke-width="1.2"></path>
<g class="breath">
<path d="M66 100C40 100 30 124 30 150C30 182 22 214 16 232q7 6 14 0q7 6 14 0q7 6 14 0q7 6 14 0q7 6 14 0q7 6 14 0q7 6 14 0C110 214 102 182 102 150C102 124 92 100 66 100Z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.4"></path>
<path d="M44 196q4 16 2 34M66 200v32M88 196q-4 16-2 34" stroke="var(--line)" stroke-width="1.2"></path>
<g transform="rotate(-10 44 176)"><rect x="33" y="162" width="22" height="28" rx="2" fill="var(--deep)" stroke="var(--gold)" stroke-width="1.2"></rect><path d="M38 170h12M38 175h12M38 180h7" stroke="var(--gold)" stroke-width="1"></path></g>
<circle cx="54" cy="186" r="5" fill="var(--ink)"></circle>
<path d="M93 148C104 142 118 146 125 155C119 166 105 168 94 165Z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.4"></path>
<circle cx="123" cy="156" r="5.2" fill="var(--ink)"></circle>
<g class="nod">
<path d="M66 74C34 76 23 106 27 137C42 153 90 153 105 137C109 106 98 76 66 74Z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.4"></path>
<ellipse cx="66" cy="119" rx="27" ry="25" fill="#050404"></ellipse>
<circle cx="66" cy="115" r="19" fill="var(--ink)"></circle>
<rect x="55" y="126" width="22" height="13" rx="5.5" fill="var(--ink)"></rect>
<ellipse cx="58" cy="116" rx="5.4" ry="6.4" fill="#050404"></ellipse>
<ellipse cx="74" cy="116" rx="5.4" ry="6.4" fill="#050404"></ellipse>
<g class="peek"><circle class="glint" cx="58" cy="116.5" r="1.9" fill="var(--acc)"></circle><circle class="glint" cx="74" cy="116.5" r="1.9" fill="var(--acc)"></circle></g>
<path d="M66 122.5l-2.4 4.4h4.8z" fill="#050404"></path>
<path d="M60.5 132.5v4.5M64.2 132.5v5.5M67.8 132.5v5.5M71.5 132.5v4.5" stroke="#050404" stroke-width="1.1"></path>
</g>
</g>
</svg>`;
}

export const cimitero = () => `<svg aria-hidden="true" width="240" height="80" viewBox="0 0 300 100" fill="none" stroke-linecap="round" stroke-linejoin="round" style="flex: 0 0 auto">
<path class="moon" d="M34 9a14 14 0 1 0 8 23a11 11 0 0 1-8-23z" stroke="var(--gold)" stroke-width="1.2"></path>
<g class="gho"><path d="M100 66c0-17 26-17 26 0v24q-4.3-5-8.7 0q-4.3-5-8.6 0q-4.4-5-8.7 0z" fill="var(--ink)"></path><circle cx="108.5" cy="63" r="1.8" fill="var(--bg)"></circle><circle cx="117.5" cy="63" r="1.8" fill="var(--bg)"></circle><ellipse cx="113" cy="69.5" rx="2" ry="2.6" fill="var(--bg)"></ellipse></g>
<path d="M56 90V62a13 13 0 0 1 26 0v28z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.2"></path><path d="M69 60v14M64 65h10" stroke="var(--gold)" stroke-width="1.2"></path>
<g transform="rotate(-5 113 90)"><path d="M99 90V56a14 14 0 0 1 28 0v34z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.2"></path><path d="M113 54v16M107 60h12" stroke="var(--gold)" stroke-width="1.2"></path></g>
<path d="M146 90V70q0-5 5-5h14q5 0 5 5v20z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.2"></path><path d="M158 70v12M154 74h8" stroke="var(--gold)" stroke-width="1.2"></path>
<path d="M4 90h292" stroke="var(--line)" stroke-width="1.2"></path>
<path d="M40 90l2-6 2 6M90 90l2-5 2 5M136 90l2-6 2 6M182 90l2-5 2 5" stroke="var(--gold)" stroke-width="1"></path>
<path d="M266 90C264 72 268 52 262 24M264 66C252 60 236 60 204 60M263 46C270 40 276 32 278 18M244 60C240 54 239 48 240 42M266 76C274 72 282 70 292 60M262 34C256 30 252 24 251 16" stroke="var(--gold)" stroke-width="1.5"></path>
<g class="rav">
<path d="M224 56v4M231 56.5v4" stroke="var(--gold)" stroke-width="1.1"></path>
<path d="M207 46C207 34 220 28 232 32C242 35 247 42 249 49L262 58L246 55C236 59 214 58 207 46Z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.3"></path>
<path d="M221 41C230 40 240 45 245 53" stroke="var(--gold)" stroke-width="1"></path>
<g class="rhead"><circle cx="212" cy="34" r="8" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.3"></circle><path d="M205 31L192 35.5L205.5 38Z" fill="var(--gold)" stroke="var(--gold)" stroke-width="1"></path><circle class="glint" cx="210.5" cy="32.5" r="1.6" fill="var(--acc)"></circle></g>
</g>
</svg>`;

export const bara = () => `<svg aria-hidden="true" width="62" height="74" viewBox="0 0 84 100" fill="none" stroke-linecap="round" stroke-linejoin="round" style="flex: 0 0 auto">
<path d="M28 6h28l12 24-10 64H26L16 30z" fill="#050404" stroke="var(--gold)" stroke-width="1.3"></path>
<circle class="glint" cx="36.5" cy="36" r="2" fill="var(--acc)"></circle><circle class="glint" cx="47.5" cy="36" r="2" fill="var(--acc)"></circle>
<g stroke="var(--gold)" stroke-width="1.1" fill="var(--bg)"><ellipse cx="42" cy="86" rx="11" ry="3.6"></ellipse><ellipse cx="42" cy="81" rx="11" ry="3.6"></ellipse><ellipse cx="42" cy="76" rx="11" ry="3.6"></ellipse><ellipse cx="42" cy="71" rx="11" ry="3.6"></ellipse></g>
<path class="spark" d="M42 54v10M37 59h10" stroke="var(--gold)" stroke-width="1.3"></path>
<g class="lid2"><path d="M28 6h28l12 24-10 64H26L16 30z" fill="var(--pan)" stroke="var(--gold)" stroke-width="1.3"></path><text x="42" y="52" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="32" fill="var(--gold)">€</text></g>
</svg>`;

export const tracciatoPolso = () => `<svg aria-hidden="true" width="100%" height="40" viewBox="0 0 600 40" preserveAspectRatio="none" fill="none">
<path d="M0 22H96l6-3 5 3 4-11 6 20 5-9H246l6-3 5 3 4-11 6 20 5-9H396l6-3 5 3 4-11 6 20 5-9H546l6-3 5 3 4-11 6 20 5-9H600" stroke="var(--line)" stroke-width="1.5"></path>
<path class="ecg" pathLength="600" d="M0 22H96l6-3 5 3 4-11 6 20 5-9H246l6-3 5 3 4-11 6 20 5-9H396l6-3 5 3 4-11 6 20 5-9H546l6-3 5 3 4-11 6 20 5-9H600" stroke="var(--acc)" stroke-width="1.8"></path>
</svg>`;

export const penna = () => `<svg aria-hidden="true" width="168" height="64" viewBox="0 0 168 64" fill="none" stroke-linecap="round" stroke-linejoin="round" style="flex: 0 0 auto">
<path class="inkline" pathLength="100" d="M8 50c10-16 16 8 26-4s12-12 18 0 10 8 18-2 14-6 22 2 12 4 20-6" stroke="var(--acc)" stroke-width="1.5"></path>
<g class="qui"><g class="qw">
<path d="M8 50L47 3" stroke="var(--gold)" stroke-width="1.2"></path>
<path d="M18 38C12 26 20 12 30 8L29 12C35 6 41 4 48 2C49 9 47 15 43 20L46 20C42 28 34 34 24 38Z" fill="var(--ink)" stroke="var(--gold)" stroke-width="1"></path>
<path d="M24 31l-5-1M29 25l-6-2M34 19l-6-3M39 13l-5-3" stroke="var(--bg)" stroke-width="1"></path>
<path d="M8 50l3.4-1.2-1.8-2.2z" fill="var(--gold)"></path>
</g></g>
</svg>`;

/** La palla al piede: pende dall'anello e dondola piano. */
export const pallaAlPiede = () => `<svg aria-hidden="true" width="64" height="98" viewBox="0 0 60 92" fill="none" stroke-linecap="round" stroke-linejoin="round" style="flex: 0 0 auto">
<path d="M22 2h16v8H22z" fill="var(--pan)" stroke="var(--gold)" stroke-width="1.2"></path>
<g class="pendolo">
<g stroke="var(--gold)" stroke-width="1.2">
<ellipse cx="30" cy="14" rx="4" ry="6" fill="var(--bg)"></ellipse>
<path d="M30 19v8" stroke-width="2.4"></path>
<ellipse cx="30" cy="31" rx="4" ry="6" fill="var(--bg)"></ellipse>
<path d="M30 36v8" stroke-width="2.4"></path>
<ellipse cx="30" cy="48" rx="4" ry="6" fill="var(--bg)"></ellipse>
</g>
<circle cx="30" cy="70" r="17" fill="#050404" stroke="var(--gold)" stroke-width="1.3"></circle>
<path d="M19 62a14 14 0 0 1 9-7" stroke="var(--mute)" stroke-width="1" opacity="0.7"></path>
<text x="30" y="78" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="24" fill="var(--gold)">€</text>
<circle class="glint" cx="41" cy="60" r="1.6" fill="var(--acc)"></circle>
</g>
</svg>`;

/**
 * La catena di un finanziamento: una maglia per rata. Quelle pagate sono spezzate,
 * quella che tocca adesso pulsa, le altre tengono ancora.
 */
export function maglie(pagate, totali, etichetta) {
  const n = Math.max(1, Math.min(totali, 48));
  const fatte = totali > n ? Math.floor((pagate / totali) * n) : pagate;
  const passo = 11;
  const largo = (n - 1) * passo + 17;
  const una = (i) => {
    const x = 1 + i * passo;
    const stato = i < fatte ? 'rotta' : i === fatte ? 'ora' : 'salda';
    return i % 2 === 0
      ? `<rect class="${stato}" x="${x}" y="1.5" width="15" height="9" rx="4.5"></rect>`
      : `<rect class="${stato}" x="${x + 2.5}" y="4" width="10" height="4" rx="2"></rect>`;
  };
  return `<svg class="maglie" role="img" aria-label="${etichetta}" viewBox="0 0 ${largo} 12" style="width: ${Math.round(largo * 1.5)}px" fill="none">${Array.from({ length: n }, (_, i) => una(i)).join('')}</svg>`;
}

export const pergamena = () => `<svg aria-hidden="true" width="68" height="65" viewBox="0 0 96 92" fill="none" stroke-linecap="round" stroke-linejoin="round" style="flex: 0 0 auto">
<path d="M20 12h56v58H20z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.2"></path>
<rect x="12" y="6" width="72" height="11" rx="5.5" fill="var(--pan)" stroke="var(--gold)" stroke-width="1.2"></rect>
<rect x="12" y="65" width="72" height="11" rx="5.5" fill="var(--pan)" stroke="var(--gold)" stroke-width="1.2"></rect>
<path d="M29 27h38M29 34h38M29 41h24" stroke="var(--mute)" stroke-width="1" opacity="0.7"></path>
<path class="sig" pathLength="100" d="M29 53c4-7 7 6 11 0s6-6 9 1" stroke="var(--acc)" stroke-width="1.4"></path>
<path d="M58 62l-5 23 7-5 5 7 3-23z" fill="var(--deep)" stroke="var(--acc)" stroke-width="1"></path>
<g class="seal"><circle cx="63" cy="56" r="11" fill="var(--deep)" stroke="var(--acc)" stroke-width="1.2"></circle><path d="M56 56q7-7 14 0q-7 7-14 0z" stroke="var(--gold)" stroke-width="1"></path><circle cx="63" cy="56" r="1.8" fill="var(--gold)"></circle></g>
</svg>`;

const VETRO = 'M17 9H43V19C43 32 32 38 32 46C32 54 43 60 43 73V83H17V73C17 60 28 54 28 46C28 38 17 32 17 19Z';

/**
 * La clessidra del margine: sopra, in oro, ciò che resta da spendere; sotto, in rosso, ciò che è già andato.
 * @param {number} usato frazione del margine già spesa, da 0 a 1
 * @param {boolean} scorre se la sabbia sta ancora cadendo (il mese è in corso)
 */
export function clessidra(usato, scorre = true) {
  const u = Math.min(1, Math.max(0, usato || 0));
  const su = (15 + 31 * u).toFixed(1);
  const giu = (83 - 30 * u).toFixed(1);
  return `<svg class="clessidra" aria-hidden="true" width="62" height="95" viewBox="0 0 60 92" fill="none" stroke-linecap="round" stroke-linejoin="round" style="flex: 0 0 auto; display: block">
<defs><clipPath id="vetro"><path d="${VETRO}"></path></clipPath></defs>
<g clip-path="url(#vetro)">
<rect x="15" y="${su}" width="30" height="${(46 - su).toFixed(1)}" fill="var(--gold)" opacity=".9"></rect>
<rect x="15" y="${giu}" width="30" height="${(83 - giu).toFixed(1)}" fill="var(--acc)" opacity=".85"></rect>
${scorre && u < 1 ? `<path class="granelli" d="M30 45V${giu}" stroke="var(--gold)" stroke-width="1.3" stroke-dasharray="1.5 3.5"></path>` : ''}
</g>
<path d="${VETRO}" stroke="var(--ink)" stroke-width="1.2"></path>
<path d="M13 6v80M47 6v80" stroke="var(--line)" stroke-width="1.2"></path>
<path d="M10 6h40M10 86h40" stroke="var(--gold)" stroke-width="2.4"></path>
</svg>`;
}

/**
 * La morsa: due ganasce che si chiudono su una moneta. Più le rate pesano sui guadagni, più stringe;
 * oltre un terzo la moneta si incrina.
 * @param {number|null} frazione rate diviso guadagni medi
 * @param {string} livello libero, lieve, seria, grave, ignota
 */
export function morsa(frazione, livello) {
  const f = Math.min(0.5, Math.max(0, frazione || 0));
  const spazio = 13 * (1 - f / 0.5);
  const sx = (45 - spazio).toFixed(1);
  const dx = (71 + spazio).toFixed(1);
  const grave = livello === 'grave';
  const viva = livello === 'seria' || grave;
  const filetti = [];
  for (let x = Number(dx) + 19; x < 114; x += 5) filetti.push(`M${x.toFixed(1)} 33.6l2 4.8`);
  const righe = (x) => [22, 30, 38, 46, 54].map((y) => `M${x} ${y}h6`).join('');
  return `<svg class="morsa${viva ? ' viva' : ''}" aria-hidden="true" width="132" height="72" viewBox="0 0 132 72" fill="none" stroke-linecap="round" stroke-linejoin="round" style="flex: 0 0 auto; display: block; max-width: 100%; height: auto">
<path d="M6 64h120M14 64v4M118 64v4" stroke="var(--gold)" stroke-width="1.2"></path>
<path d="M${(Number(dx) + 14).toFixed(1)} 36H119" stroke="var(--ink)" stroke-width="2.4"></path>
<path d="${filetti.join('')}" stroke="var(--bg)" stroke-width="1"></path>
<g class="vite"><path d="M121 23v26" stroke="var(--gold)" stroke-width="2"></path><circle cx="121" cy="23" r="2.4" fill="var(--gold)"></circle><circle cx="121" cy="49" r="2.4" fill="var(--gold)"></circle></g>
${grave
    ? '<ellipse cx="58" cy="36" rx="11.8" ry="14.6" fill="var(--bg)" stroke="var(--acc)" stroke-width="1.5"></ellipse><ellipse cx="58" cy="36" rx="8.4" ry="10.6" stroke="var(--gold)" stroke-width="0.7"></ellipse>'
    : `<circle cx="58" cy="36" r="13" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.5"${livello === 'libero' ? ' class="moon"' : ''}></circle><circle cx="58" cy="36" r="9.4" stroke="var(--gold)" stroke-width="0.7"></circle>`}
<text x="58" y="40.4" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="12" font-weight="600" fill="var(--gold)">€</text>
${grave ? '<path d="M57 21.6l-2.6 5.2 3.6 2.6-1.8 4M60 50.4l1.8-4.2-2.8-2.2" stroke="var(--acc)" stroke-width="1.2"></path>' : ''}
<g class="ganascia-sx"><path d="M${(sx - 14).toFixed(1)} 12h14v52h-14z" fill="var(--pan)" stroke="var(--gold)" stroke-width="1.2"></path><path d="${righe((sx - 10).toFixed(1))}" stroke="var(--line)" stroke-width="1.2"></path></g>
<g class="ganascia-dx"><path d="M${dx} 12h14v52h-14z" fill="var(--pan)" stroke="var(--gold)" stroke-width="1.2"></path><path d="${righe((Number(dx) + 4).toFixed(1))}" stroke="var(--line)" stroke-width="1.2"></path></g>
</svg>`;
}

const TAROCCHI = {
  torre: `<svg aria-hidden="true" width="140" height="220" viewBox="0 0 140 220" fill="none" stroke-linecap="round" stroke-linejoin="round" style="flex: 0 0 auto; display: block">
<rect x="2" y="2" width="136" height="216" rx="8" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.4"></rect>
<rect x="9" y="9" width="122" height="202" rx="4" stroke="var(--gold)" stroke-width="0.8"></rect>
<text x="70" y="29" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="15" fill="var(--gold)">XVI</text>
<path d="M30 56a11 11 0 1 0 6 18a8.5 8.5 0 0 1-6-18z" stroke="var(--gold)" stroke-width="1"></path>
<path d="M90 50a7 7 0 0 1 12-5a8 8 0 0 1 14 4a6 6 0 0 1-2 11H92a5.5 5.5 0 0 1-2-10z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1"></path>
<path class="bolt" d="M106 62l-9 13h7l-10 15" stroke="var(--acc)" stroke-width="1.8"></path>
<path d="M22 178h96" stroke="var(--gold)" stroke-width="1"></path>
<path d="M52 178V90h36v88z" fill="var(--pan)" stroke="var(--gold)" stroke-width="1.2"></path>
<path d="M47 90V76h8v6h9v-6h12v6h9v-6h8v14z" fill="var(--pan)" stroke="var(--gold)" stroke-width="1.2"></path>
<path d="M56 100h8M74 126h9M57 140h7M76 152h8M58 120h5" stroke="var(--line)" stroke-width="1.2"></path>
<path class="win" d="M64 116v-8a6 6 0 0 1 12 0v8z" fill="var(--gold)" stroke="var(--gold)" stroke-width="1"></path>
<path d="M63 178v-15a7 7 0 0 1 14 0v15z" fill="#050404" stroke="var(--gold)" stroke-width="1.2"></path>
<g stroke="var(--gold)" stroke-width="1" fill="var(--bg)"><circle class="coin c1" cx="70" cy="118" r="3.2"></circle><circle class="coin c2" cx="70" cy="118" r="3.2"></circle><circle class="coin c3" cx="70" cy="118" r="3.2"></circle></g>
<text x="70" y="202" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="13" letter-spacing="2.4" fill="var(--ink)">LA TORRE</text>
</svg>`,
  ruota: `<svg aria-hidden="true" width="140" height="220" viewBox="0 0 140 220" fill="none" stroke-linecap="round" stroke-linejoin="round" style="flex: 0 0 auto; display: block">
<rect x="2" y="2" width="136" height="216" rx="8" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.4"></rect>
<rect x="9" y="9" width="122" height="202" rx="4" stroke="var(--gold)" stroke-width="0.8"></rect>
<text x="70" y="29" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="15" fill="var(--gold)">X</text>
<path d="M70 108L50 180M70 108L90 180M40 180h60" stroke="var(--gold)" stroke-width="1.2"></path>
<g class="wheel">
<circle cx="70" cy="108" r="42" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.4"></circle>
<circle cx="70" cy="108" r="32" stroke="var(--gold)" stroke-width="0.8"></circle>
<path d="M70 66v84M28 108h84M40.3 78.3l59.4 59.4M99.7 78.3l-59.4 59.4" stroke="var(--gold)" stroke-width="0.9"></path>
<circle cx="70" cy="71" r="5.4" fill="var(--bg)" stroke="var(--gold)" stroke-width="1"></circle><text x="70" y="74.2" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="8" font-weight="600" fill="var(--gold)">€</text>
<circle cx="70" cy="145" r="5.6" fill="var(--ink)"></circle><circle cx="68" cy="144.4" r="1.3" fill="#050404"></circle><circle cx="72" cy="144.4" r="1.3" fill="#050404"></circle><path d="M68.6 148.2h2.8" stroke="#050404" stroke-width="0.9"></path>
<circle cx="107" cy="108" r="3.4" fill="var(--acc)"></circle><circle cx="33" cy="108" r="3.4" fill="var(--gold)"></circle>
<circle cx="70" cy="108" r="6.5" fill="var(--deep)" stroke="var(--gold)" stroke-width="1.2"></circle>
</g>
<path d="M70 62l-5.5-10h11z" fill="var(--acc)" stroke="var(--acc)" stroke-width="1"></path>
<text x="70" y="202" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="13" letter-spacing="2.4" fill="var(--ink)">LA RUOTA</text>
</svg>`,
  diavolo: `<svg aria-hidden="true" width="140" height="220" viewBox="0 0 140 220" fill="none" stroke-linecap="round" stroke-linejoin="round" style="flex: 0 0 auto; display: block">
<rect x="2" y="2" width="136" height="216" rx="8" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.4"></rect>
<rect x="9" y="9" width="122" height="202" rx="4" stroke="var(--gold)" stroke-width="0.8"></rect>
<text x="70" y="29" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="15" fill="var(--gold)">XV</text>
<path d="M22 180h96" stroke="var(--gold)" stroke-width="1"></path>
<g class="dwl"><path d="M50 116C34 100 22 104 17 118C23 116 27 120 27 126C31 122 36 124 37 130C41 125 46 125 50 128Z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.1"></path></g>
<g class="dwr"><path d="M90 116C106 100 118 104 123 118C117 116 113 120 113 126C109 122 104 124 103 130C99 125 94 125 90 128Z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.1"></path></g>
<g class="tail"><path d="M58 170C42 176 32 164 38 150" stroke="var(--acc)" stroke-width="1.8"></path><path d="M38 150l-5.5 3 3.5-9 5 7z" fill="var(--acc)" stroke="var(--acc)" stroke-width="1"></path></g>
<path d="M57 128C53 148 55 164 58 180h24C85 164 87 148 83 128Z" fill="var(--deep)" stroke="var(--gold)" stroke-width="1.2"></path>
<path d="M101 180V96M95 96v-9M101 96v-13M107 96v-9M95 96h12" stroke="var(--gold)" stroke-width="1.3"></path>
<circle cx="97" cy="140" r="4.6" fill="var(--deep)" stroke="var(--gold)" stroke-width="1.1"></circle>
<path d="M53 90C46 80 46 69 50 62C54 71 58 77 63 83Z" fill="var(--ink)" stroke="var(--gold)" stroke-width="1"></path>
<path d="M87 90C94 80 94 69 90 62C86 71 82 77 77 83Z" fill="var(--ink)" stroke="var(--gold)" stroke-width="1"></path>
<circle cx="70" cy="106" r="24" fill="var(--deep)" stroke="var(--gold)" stroke-width="1.2"></circle>
<path d="M54 95l10 3.4M86 95l-10 3.4" stroke="var(--gold)" stroke-width="1.5"></path>
<ellipse cx="61" cy="105" rx="4.6" ry="5.6" fill="#050404"></ellipse><ellipse cx="79" cy="105" rx="4.6" ry="5.6" fill="#050404"></ellipse>
<circle class="glint" cx="61.6" cy="105.4" r="1.7" fill="var(--gold)"></circle><circle class="glint" cx="79.6" cy="105.4" r="1.7" fill="var(--gold)"></circle>
<path d="M58 116q12 9 24 0" stroke="var(--gold)" stroke-width="1.3"></path>
<path d="M62.5 118.6l1.6 4 1.6-3.2zM74.3 119.4l1.6 3.2 1.6-4z" fill="var(--ink)" stroke="var(--ink)" stroke-width="0.6"></path>
<text x="70" y="202" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="13" letter-spacing="2.4" fill="var(--ink)">IL DIAVOLO</text>
</svg>`,
  luna: `<svg aria-hidden="true" width="140" height="220" viewBox="0 0 140 220" fill="none" stroke-linecap="round" stroke-linejoin="round" style="display: block">
<rect x="2" y="2" width="136" height="216" rx="8" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.4"></rect>
<rect x="9" y="9" width="122" height="202" rx="4" stroke="var(--gold)" stroke-width="0.8"></rect>
<text x="70" y="29" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="15" fill="var(--gold)">XVIII</text>
<circle cx="70" cy="68" r="23" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.2"></circle>
<path class="moon" d="M70 45a23 23 0 1 0 0 46a15 23 0 0 1 0-46z" fill="var(--ink)"></path>
<circle class="glint" cx="59" cy="64" r="1.7" fill="var(--bg)"></circle>
<path d="M55 75q4 3 8 0" stroke="var(--bg)" stroke-width="1.1"></path>
<g fill="var(--gold)"><path class="goccia" d="M48 98q2.4 4.6 0 6.4q-2.4-1.8 0-6.4z"></path><path class="goccia g2" d="M70 102q2.4 4.6 0 6.4q-2.4-1.8 0-6.4z"></path><path class="goccia g3" d="M92 98q2.4 4.6 0 6.4q-2.4-1.8 0-6.4z"></path></g>
<path d="M22 180h96" stroke="var(--gold)" stroke-width="1"></path>
<path d="M20 180v-38h-3v-8h5v4h5v-4h5v4h5v-4h5v8h-3v38z" fill="var(--pan)" stroke="var(--gold)" stroke-width="1.1"></path>
<path d="M101 180v-38h-3v-8h5v4h5v-4h5v4h5v-4h5v8h-3v38z" fill="var(--pan)" stroke="var(--gold)" stroke-width="1.1"></path>
<path class="win" d="M27 158v-6a3 3 0 0 1 6 0v6zM108 158v-6a3 3 0 0 1 6 0v6z" fill="var(--gold)"></path>
<g class="ulula">
<path d="M56 180c-3-12 0-22 8-27l1-5l-3-9l7 5l4-13l3 13l6 3l-5 4c5 7 7 18 5 29z" fill="var(--deep)" stroke="var(--gold)" stroke-width="1.2"></path>
<circle cx="72" cy="143" r="1.3" fill="var(--gold)"></circle>
<path d="M52 180c-6-2-9-8-6-14" stroke="var(--gold)" stroke-width="1.2"></path>
</g>
<text x="70" y="202" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="13" letter-spacing="2.4" fill="var(--ink)">LA LUNA</text>
</svg>`,
  morte: `<svg aria-hidden="true" width="140" height="220" viewBox="0 0 140 220" fill="none" stroke-linecap="round" stroke-linejoin="round" style="display: block">
<rect x="2" y="2" width="136" height="216" rx="8" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.4"></rect>
<rect x="9" y="9" width="122" height="202" rx="4" stroke="var(--gold)" stroke-width="0.8"></rect>
<text x="70" y="29" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="15" fill="var(--gold)">XIII</text>
<path d="M22 180h96" stroke="var(--gold)" stroke-width="1"></path>
<path d="M92 180a13 13 0 0 1 26 0z" fill="var(--deep)" stroke="var(--gold)" stroke-width="1.1"></path>
<path d="M105 160v-6M93 166l-4-4M117 166l4-4" stroke="var(--gold)" stroke-width="1"></path>
<g class="falce2">
<path d="M96 176L106 56" stroke="var(--gold)" stroke-width="1.8"></path>
<path d="M105 58C88 44 58 48 46 70C64 60 86 62 104 70Z" fill="var(--line)" stroke="var(--gold)" stroke-width="1.1"></path>
</g>
<path d="M68 92C48 92 40 110 40 132C40 152 36 168 32 180h72C100 168 96 152 96 132C96 110 88 92 68 92Z" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.2"></path>
<ellipse cx="68" cy="122" rx="20" ry="19" fill="#050404"></ellipse>
<circle cx="68" cy="119" r="14" fill="var(--ink)"></circle>
<rect x="60" y="127" width="16" height="10" rx="4.5" fill="var(--ink)"></rect>
<ellipse cx="62.5" cy="120" rx="4" ry="4.8" fill="#050404"></ellipse><ellipse cx="73.5" cy="120" rx="4" ry="4.8" fill="#050404"></ellipse>
<circle class="glint" cx="62.5" cy="120.4" r="1.5" fill="var(--acc)"></circle><circle class="glint" cx="73.5" cy="120.4" r="1.5" fill="var(--acc)"></circle>
<path d="M68 124.5l-1.8 3.4h3.6z" fill="#050404"></path>
<path d="M64 132v3.4M66.7 132v4.2M69.3 132v4.2M72 132v3.4" stroke="#050404" stroke-width="0.9"></path>
<path d="M50 176c0-8 1-14 3-19" stroke="var(--gold)" stroke-width="1"></path>
<path d="M51 168c-3-1-5-3-5-5M52 164c3-1 4-3 4-5" stroke="var(--gold)" stroke-width="0.9"></path>
<circle class="rosa" cx="53.5" cy="153" r="4.4" fill="var(--acc)" stroke="var(--deep)" stroke-width="1"></circle>
<text x="70" y="202" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="13" letter-spacing="2.4" fill="var(--ink)">LA MORTE</text>
</svg>`,
  denari: `<svg aria-hidden="true" width="140" height="220" viewBox="0 0 140 220" fill="none" stroke-linecap="round" stroke-linejoin="round" style="display: block">
<rect x="2" y="2" width="136" height="216" rx="8" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.4"></rect>
<rect x="9" y="9" width="122" height="202" rx="4" stroke="var(--gold)" stroke-width="0.8"></rect>
<text x="70" y="29" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="15" fill="var(--gold)">I</text>
<path d="M22 180h96" stroke="var(--gold)" stroke-width="1"></path>
<path class="moon" d="M44 75l-6-3.5M55 64l-3.5-6M70 60v-7M85 64l3.5-6M96 75l6-3.5" stroke="var(--gold)" stroke-width="1.1"></path>
<path class="spark" d="M36 45L37.3 48.7L41 50L37.3 51.3L36 55L34.7 51.3L31 50L34.7 48.7Z" fill="var(--gold)"></path>
<path class="spark" style="animation-delay: 2.6s" d="M106 48L107.1 50.9L110 52L107.1 53.1L106 56L104.9 53.1L102 52L104.9 50.9Z" fill="var(--gold)"></path>
<path d="M64 180v-24M76 180v-24" stroke="var(--ink)" stroke-width="2.2"></path>
<g fill="var(--ink)"><circle cx="63" cy="152" r="2"></circle><circle cx="67.6" cy="151" r="2"></circle><circle cx="72.4" cy="151" r="2"></circle><circle cx="77" cy="152" r="2"></circle></g>
<path d="M63 149l-5-15M67.6 148l-2.6-15M72.4 148l2.6-15M77 149l5-15" stroke="var(--ink)" stroke-width="1.8"></path>
<g class="gira">
<circle cx="70" cy="90" r="24" fill="var(--bg)" stroke="var(--gold)" stroke-width="1.5"></circle>
<circle cx="70" cy="90" r="18.5" stroke="var(--gold)" stroke-width="0.8"></circle>
<text x="70" y="98.6" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="24" font-weight="600" fill="var(--gold)">€</text>
</g>
<path d="M58 133l-5-10l-3-14M65 133l-2.4-9l-0.6-10M75 133l2.4-9l0.6-10M82 133l5-10l3-14" stroke="var(--ink)" stroke-width="2"></path>
<g fill="var(--ink)"><circle cx="53" cy="123" r="1.6"></circle><circle cx="62.6" cy="124" r="1.6"></circle><circle cx="77.4" cy="124" r="1.6"></circle><circle cx="87" cy="123" r="1.6"></circle><circle cx="58" cy="133.5" r="1.7"></circle><circle cx="65" cy="133" r="1.7"></circle><circle cx="75" cy="133" r="1.7"></circle><circle cx="82" cy="133.5" r="1.7"></circle></g>
<path class="goccia" d="M70 116q2.4 4.6 0 6.4q-2.4-1.8 0-6.4z" fill="var(--acc)"></path>
<text x="70" y="202" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-size="13" letter-spacing="2.4" fill="var(--ink)">I DENARI</text>
</svg>`,
};

/** Gli arcani tra cui scegliere per un conto o una carta. */
export const ARCANI = [
  { id: 'torre', nome: 'La Torre' },
  { id: 'ruota', nome: 'La Ruota' },
  { id: 'diavolo', nome: 'Il Diavolo' },
  { id: 'luna', nome: 'La Luna' },
  { id: 'morte', nome: 'La Morte' },
  { id: 'denari', nome: 'I Denari' },
];

export const tarocco = (arcano) => TAROCCHI[arcano] || TAROCCHI.torre;
