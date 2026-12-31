// Le pagine del registro. Ogni funzione restituisce l'HTML di una sezione a partire dalle cifre già calcolate.
// Tutto ciò che viene dal registro passa da esc() prima di entrare nella pagina.

import { CASSE, COEFFICIENTI, ENPAP, SOGLIA_RATE, profiloAnno, storiaAnno } from '../engine/index.js';
import { esc, soldi, percento, dataBreve, nomeMese, plurale } from './formati.js';
import * as disegni from './disegni.js';
import { polso } from './conti.js';
import { spiegaGestionale } from './gestionale.js';

/** Le schermate, nell'ordine in cui compaiono nell'indice. */
export const SEZIONI = [['tributo', 'Il tributo'], ['scadenze', 'Le scadenze'], ['cassa', 'La cassa'], ['carte', 'Le carte'], ['catene', 'Le catene'], ['fatture', 'Le fatture'], ['patto', 'Il patto']];
const NUMERI = ['Nessun arcano', 'Un arcano, un modo', 'Due arcani, due modi', 'Tre arcani, tre modi', 'Quattro arcani, quattro modi', 'Cinque arcani, cinque modi', 'Sei arcani, sei modi'];

const ORDINALI = ['primo', 'secondo', 'terzo', 'quarto', 'quinto', 'sesto', 'settimo', 'ottavo', 'nono', 'decimo'];
const ordinale = (n) => ORDINALI[n - 1] || `${n}º`;

/** Numeri romani, per contare gli anni come sulle lapidi. */
function romano(n) {
  let resto = n;
  let scritto = '';
  for (const [valore, segno] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) {
    while (resto >= valore) { scritto += segno; resto -= valore; }
  }
  return scritto;
}

const euroSegno = (n) => `${n < 0 ? '− ' : ''}€ <span data-up>${soldi(Math.abs(n))}</span>`;

export function testata(v, qui, invito = null) {
  return `<header class="fianco">
<div class="marchio p">
<button type="button" class="occhio" data-azione="evoca" aria-label="L'occhio del fisco: evoca di nuovo le cifre">${disegni.occhio()}</button>
<div>
<h1>FISCOOOO</h1>
<div class="sottotitolo"><span>Anno fiscale</span>
<button type="button" class="passo" data-azione="anno" data-passo="-1" aria-label="Anno precedente">‹</button><span class="anno num">${v.anno}</span><button type="button" class="passo" data-azione="anno" data-passo="1" aria-label="Anno successivo">›</button>${v.storia && v.storia.annoAttivita ? `<span class="eta" title="Partita IVA aperta nel ${v.storia.inizioAttivita}">· anno ${romano(v.storia.annoAttivita)}<span class="solo-lettori"> di partita IVA</span></span>` : ''}</div>
</div>
</div>
<nav class="indice" aria-label="Schermate">
${SEZIONI.map(([id, nome], i) => `<a href="#${id}" data-azione="vai" data-dove="${id}"${id === qui ? ' class="attiva" aria-current="page"' : ''}><span class="capitolo" aria-hidden="true">${romano(i + 1)}</span><span>${nome}</span></a>`).join('\n')}
</nav>
${invito ? `<div class="fianco-piede"><button type="button" class="btn piccolo" data-azione="${invito === 'installata' ? 'app-apri' : 'app-installa'}">${invito === 'installata' ? "Apri l'app" : 'Installa come app'}</button></div>` : ''}
</header>`;
}

/** Il segno e la cifra, per i totali che possono andare sotto zero. */
const conSegno = (n) => `${n < 0 ? '− ' : ''}€ ${soldi(Math.abs(n))}`;

/** Il margine da mostrare in grande: per un mese che deve ancora venire vale la stima, se c'è. */
function margineInVista(g) {
  const stima = g.tempo === 'futuro' && g.previsto ? g.previsto : null;
  return { stima: Boolean(stima), resta: stima ? stima.resta : g.resta, alGiorno: stima ? stima.alGiorno : g.alGiorno };
}

/** Il polso della cassa, in vista su ogni schermata: il mese che si sta guardando, in una riga. */
export function battito(v) {
  const m = v.cassa;
  const g = v.margine;
  const vista = margineInVista(g);
  const uscite = Math.abs(m.totaleRicorrenti) + Math.abs(m.totaleAltreUscite);
  const mese = nomeMese(m.anno, m.mese);
  return `<button type="button" class="battito ${polso(m).classe}" data-azione="vai" data-dove="cassa" aria-label="La cassa di ${mese}: apri">
<span class="battito-capo"><span class="etichetta oro">La cassa · ${mese}</span>${disegni.tracciatoPolso()}</span>
<span class="battito-voce"><span class="etichetta">Entrate</span><b class="num">+ ${soldi(m.totaleEntrate)}</b></span>
<span class="battito-voce"><span class="etichetta">Uscite</span><b class="num">− ${soldi(uscite)}</b></span>
<span class="battito-voce"><span class="etichetta">Per il fisco</span><b class="num rosso">− ${soldi(m.quotaFisco)}</b></span>
<span class="battito-voce fine"><span class="etichetta oro">${vista.stima ? 'Margine stimato' : g.tempo === 'passato' ? 'Margine rimasto' : 'Margine che resta'}</span><b class="num${vista.resta < 0 ? ' rosso' : ''}">${conSegno(vista.resta)}</b>${vista.alGiorno > 0 && g.giorniRimasti > 1 ? `<small class="num">${soldi(vista.alGiorno)} al giorno</small>` : ''}</span>
</button>`;
}

export function benvenuto() {
  return `<div class="pannello p" style="display: flex; flex-direction: column; gap: 14px; border-color: var(--gold)">
<h2>Il registro è vuoto</h2>
<p class="muto" style="max-width: 640px">Scegli le tue regole nel patto, poi registra la prima fattura: il resto lo calcola l'Esattore. Se preferisci guardare prima come funziona, apri i dati d'esempio: non salvano niente.</p>
<div class="azioni">
<button type="button" class="btn primo" data-azione="vai" data-dove="patto">Scegli le regole</button>
<button type="button" class="btn" data-azione="fattura">+ Registra fattura</button>
<button type="button" class="btn" data-azione="esempio">Guarda i dati d'esempio</button>
<button type="button" class="btn" data-azione="importa-registro">Importa un registro</button>
</div>
</div>`;
}

function voceConto(nome, valore, classe = '') {
  return `<dt${classe ? ` class="${classe}"` : ''}>${nome}</dt><dd${classe ? ` class="${classe}"` : ''}>${valore}</dd>`;
}

function contoVocePerVoce(v) {
  const c = v.calcolo;
  const righe = [
    voceConto(`Incassato nel ${v.anno}`, soldi(c.lordo)),
    voceConto(`Reddito secondo il coefficiente${v.coefficiente ? ` (${percento(v.coefficiente)}%)` : ''}`, soldi(c.redditoNetto)),
    voceConto(`Contributi versati nel ${v.anno}, che si deducono`, soldi(-c.previdenzaDedotta)),
    voceConto('Imponibile', soldi(c.imponibile)),
    voceConto(`Imposta sostitutiva (${percento(c.aliquota)}%)`, soldi(c.imposta)),
  ];
  let stimato = false;
  for (const p of c.previdenza) {
    stimato = stimato || p.stimato;
    if (p.cassa === 'enpap') {
      righe.push(voceConto(`ENPAP, contributo soggettivo (${percento(c.profilo.enpap.aliquotaSoggettivo)}%)`, soldi(p.soggettivo)));
      righe.push(voceConto('ENPAP, contributo integrativo (2%)', soldi(p.integrativo)));
      righe.push(voceConto('ENPAP, contributo di maternità', soldi(p.maternita)));
    } else if (p.cassa === 'gestione-separata') {
      righe.push(voceConto(`Gestione Separata INPS (${percento(p.aliquota)}%)`, soldi(p.totale)));
    } else {
      righe.push(voceConto('Contributi alla cassa', soldi(p.totale)));
    }
  }
  righe.push(voceConto(`Dovuto sui redditi ${v.anno}`, soldi(c.totaleDovuto), 'somma'));
  return `<details class="conto-voci"><summary>Il conto, voce per voce</summary>
<dl class="voci num">${righe.join('')}</dl>
${stimato ? `<p class="nota" style="margin-top: 10px">I valori ${v.anno} della cassa non sono ancora in tabella: uso gli ultimi noti.</p>` : ''}
</details>`;
}

export function tributo(v) {
  if (v.errore) {
    return `<section id="vista-tributo"><div class="pannello eroe p"><div class="eroe-testo"><div class="etichetta oro">Redditi ${v.anno}</div><p class="sentenza">${esc(v.errore)}</p></div></div></section>`;
  }
  const c = v.calcolo;
  const percentuale = String(Math.round(v.frazioneVersata * 1000) / 10).replace('.', ',');
  const sentenza = c.numeroFatture
    ? `Su ogni 100 € che incassi, <span class="cut">${soldi(v.quota)} € non sono mai stati tuoi.</span>`
    : `Nessun incasso nel ${v.anno}. <span class="cut">L'Esattore aspetta.</span>`;
  const tessera = (etichetta, valore, dorata) => `<div class="tessera p${dorata ? ' dorata' : ''}">
<div class="etichetta${dorata ? ' oro' : ''}">${etichetta}</div>
<div class="valore num">${euroSegno(valore)}</div>
</div>`;
  return `<section id="vista-tributo">
${disegni.ragno()}
<div class="pannello eroe p">
<div class="eroe-testo">
<div class="etichetta oro" style="font-size: 12px; letter-spacing: .18em">Da mettere da parte · redditi ${v.anno}</div>
<div class="cifra" data-hero>€ <span data-up>${soldi(c.totaleDovuto)}</span></div>
<p class="sentenza">${sentenza}</p>
<div class="sotto-eroe num">
<span>Già versato <strong>€ <span data-up>${soldi(v.versato)}</span></strong></span>
<span>${c.restaDaVersare < 0 ? 'A tuo credito' : 'Ancora da accantonare'} <strong>€ <span data-up>${soldi(Math.abs(c.restaDaVersare))}</span></strong></span>
</div>
</div>
<div class="esattore">
${disegni.esattore(v.frazioneVersata, `L'Esattore raccoglie il sangue versato: ${percentuale} per cento del tributo`)}
<div class="dida">L'Esattore · sangue versato<br><b>${percentuale}%</b></div>
</div>
${contoVocePerVoce(v)}
</div>
<div class="tessere">
${tessera(`Incassato nel ${v.anno}`, c.lordo)}
${tessera(`Imponibile${v.coefficiente ? ` · ${percento(v.coefficiente)}%` : ' · coefficienti misti'}, tolti i contributi`, c.imponibile)}
${tessera('Ciò che resta a te', c.netto, true)}
</div>
</section>`;
}

export const motto = () => '<div class="motto" data-motto aria-hidden="true">nihil certius morte et tributis</div>';

function statoScadenza(s, i) {
  const paga = `<button type="button" class="legame" data-azione="paga" data-i="${i}">l'ho pagata</button>`;
  if (s.stato === 'pagata') {
    const quando = `† sepolta${s.pagataIl ? ` · ${dataBreve(s.pagataIl)}` : ''}`;
    return s.versamento
      ? `<button type="button" class="legame" style="color: var(--mute); text-decoration: none; letter-spacing: .08em; font-size: 12px" data-azione="versamento" data-id="${esc(s.versamento)}" aria-label="${quando}: apri il versamento">${quando}</button>`
      : `<span class="stato muto">${quando}</span>`;
  }
  if (s.stato === 'credito') return '<span class="stato oro">a tuo credito</span>';
  if (s.stato === 'prossima') return `<span class="omen">incombe · <span data-count data-fino="${s.data}">${plurale(s.giorniMancanti, 'giorno', 'giorni')}</span></span><br>${paga}`;
  if (s.stato === 'scaduta') return `<span class="stato rosso">scaduta da ${plurale(-s.giorniMancanti, 'giorno', 'giorni')}</span><br>${paga}`;
  return `<span class="stato oro">attende</span><br>${paga}`;
}

export function scadenze(v) {
  const voci = v.scadenze || [];
  const righe = voci.map((s, i) => {
    const sotto = [s.codiceTributo ? `F24 · codice ${s.codiceTributo}` : '', s.nota || ''].filter(Boolean).join(' · ');
    const classe = s.stato === 'pagata' ? 'sepolta' : s.stato === 'prossima' ? 'prossima' : '';
    return `<tr${classe ? ` class="${classe}"` : ''}><th scope="row">${dataBreve(s.data)}</th><td>${esc(s.etichetta)}${sotto ? `<span class="sub">${esc(sotto)}</span>` : ''}</td><td data-e="per il">${s.annoRif}</td><td class="destra">${soldi(s.importo)}</td><td class="destra">${statoScadenza(s, i)}</td></tr>`;
  }).join('\n');
  const piede = voci.length ? `<tfoot>
${v.daPagareAnno > 0 ? `<tr><th scope="row" colspan="3" style="font-weight: 500; border-top-color: var(--line)">Ancora da pagare nel ${v.anno}</th><td class="destra" style="border-top-color: var(--line)">${soldi(v.daPagareAnno)}</td><td style="border-top-color: var(--line)"></td></tr>` : ''}
<tr><th scope="row" colspan="3">Da pagare nel ${v.anno + 1}</th><td class="destra" style="font-size: 18px">${soldi(v.daPagareProssimo)}</td><td></td></tr>
</tfoot>` : '';
  return `<div id="vista-scadenze" class="pannello p">
<div class="capo">
<div class="titolo">
<h2>Le scadenze</h2>
<p>Quando si paga, e per quale anno. Nessuna arriva senza preavviso.</p>
</div>
${disegni.cimitero()}
</div>
${voci.length ? `<div class="scorri"><table class="t pila" style="min-width: 600px">
<thead><tr><th scope="col" style="width: 16%">Quando</th><th scope="col" style="width: 34%">Cosa</th><th scope="col" style="width: 9%">Anno</th><th scope="col" class="destra" style="width: 14%">Importo</th><th scope="col" class="destra" style="width: 27%">Stato</th></tr></thead>
<tbody>
${righe}
</tbody>
${piede}
</table></div>` : `<p class="vuoto">${v.errore ? esc(v.errore) : "Nessuna scadenza in vista: l'Esattore non ha niente da chiedere."}</p>`}
<div class="azioni" style="margin-top: 14px"><button type="button" class="legame" data-azione="versamento">+ registra un versamento a mano</button></div>
</div>`;
}

const UN_DECIMALE = (frazione) => String(Math.round(frazione * 1000) / 10).replace('.', ',');

/** Il margine di spesa del mese: quanto resta, come ci si arriva, e quanto fa al giorno. */
function margine(v) {
  const g = v.margine;
  const m = v.cassa;
  const mese = nomeMese(m.anno, m.mese);
  const vista = margineInVista(g);
  const p = g.previsto;
  const base = p ? (p.origine === 'media' ? `la tua media (${soldi(p.atteso)} € incassati in un mese)` : `dicono i tuoi conteggi (${soldi(p.atteso)} € attesi)`) : '';
  let frase;
  if (g.tempo === 'passato') {
    frase = g.resta >= 0 ? `${mese[0].toUpperCase()}${mese.slice(1)} si è chiuso con questo margine ancora in tasca.` : `A ${mese} è uscito più di quanto era libero: la differenza è venuta da ciò che c'era prima.`;
  } else if (g.tempo === 'futuro') {
    frase = p
      ? `È una stima: vale se ${mese} chiude come ${base}. Per ora non c'è ancora un incasso registrato.`
      : `Per ${mese} non c'è ancora un incasso registrato: per ora ci sono solo le uscite fisse.`;
  } else if (g.entrate === 0 && g.fisse === 0 && g.speso === 0) {
    frase = `A ${mese} non è ancora successo niente: il margine nasce con il primo incasso.`;
  } else if (g.resta <= 0) {
    frase = `Il margine di ${mese} è finito: ogni altra spesa intacca ciò che c'era prima.`;
  } else if (g.giorniRimasti <= 1) {
    frase = "È l'ultimo giorno del mese: ciò che non spendi resta a te.";
  } else {
    frase = `Sono <b class="num">€ ${soldi(g.alGiorno)} al giorno</b> per i ${g.giorniRimasti} giorni che restano.`;
  }
  const seChiude = g.tempo === 'corrente' && p
    ? `<div class="avviso">Se ${mese} chiude come ${base}, entrano ancora <b class="num">€ ${soldi(p.ancora)}</b>, <span class="num">${soldi(p.netto)}</span> tolta la quota per il fisco${p.daRendere > 0 ? `, e <span class="num">${soldi(p.daRendere)}</span> sono da rendere allo studio` : ''}: ti resterebbero <b class="num">${conSegno(p.resta)}</b>${p.alGiorno > 0 && g.giorniRimasti > 1 ? `, <span class="num">${soldi(p.alGiorno)}</span> al giorno` : ''}.</div>`
    : '';
  const quota = Math.round(g.usato * 100);
  const righe = [
    voceConto('Entrate del mese', `+ ${soldi(g.entrate)}`),
    voceConto('Quota per il fisco', `− ${soldi(g.fisco)}`),
    voceConto(`Uscite fisse: eventi ricorrenti e rate${g.fisseInArrivo > 0 ? ` <span class="fatto">· ${soldi(g.fisseInArrivo)} ancora da addebitare</span>` : ''}`, `− ${soldi(g.fisse)}`),
    ...(g.daRendere > 0 ? [voceConto('Già entrato, da rendere allo studio', `− ${soldi(g.daRendere)}`)] : []),
    voceConto('Margine di spesa del mese', conSegno(g.margine), 'somma'),
    voceConto('Già speso', `− ${soldi(g.speso)}`),
    voceConto(g.tempo === 'passato' ? 'Rimasto' : 'Ti resta', conSegno(g.resta), 'somma'),
  ];
  if (vista.stima) righe.push(voceConto(`Incassi attesi, tolta la quota per il fisco`, `+ ${soldi(p.netto)}`), ...(p.daRendere > 0 ? [voceConto('Da rendere allo studio', `− ${soldi(p.daRendere)}`)] : []), voceConto('Margine stimato', conSegno(p.resta), 'somma'));
  return `<div class="pannello margine p">
<div class="capo">
<div class="titolo">
<h2>Il margine di spesa</h2>
<p>Ciò che a ${mese} puoi spendere senza toccare il fisco né le uscite fisse.</p>
</div>
${disegni.clessidra(g.usato, g.tempo === 'corrente' && g.resta > 0)}
</div>
<div>
<div class="etichetta${vista.resta < 0 ? '' : ' oro'}">${vista.stima ? 'Margine stimato' : g.tempo === 'passato' ? 'Margine rimasto' : 'Ti resta da spendere'}</div>
<div class="cifra-media num${vista.resta < 0 ? ' rosso' : ''}">${vista.resta < 0 ? '− ' : ''}€ <span data-up>${soldi(Math.abs(vista.resta))}</span></div>
</div>
<p class="frase">${frase}</p>
${g.margine > 0 ? `<div class="misura" role="img" aria-label="Speso il ${quota} per cento del margine del mese"><div class="barra${g.usato >= 1 ? ' oltre' : ''}"><i style="width: ${quota}%"></i></div><div class="misura-note num"><span>speso ${soldi(g.speso)}</span><span>margine ${soldi(g.margine)}</span></div></div>` : ''}
${seChiude}
<dl class="voci num">${righe.join('')}</dl>
</div>`;
}

const PAROLE_PRESSIONE = { libero: 'nessuna catena', lieve: 'lieve', seria: 'si fa sentire', grave: 'stringe', ignota: 'da misurare' };

/** La pressione delle rate sui guadagni medi: una percentuale, una morsa e la soglia di un terzo. */
export function pressione(v, conLegame = true) {
  const c = v.catene;
  const p = c.pressione;
  const media = v.guadagni || v.media;
  const resa = media && media.resa > 0;
  const misura = p.suNetto ?? p.suLordo;
  const periodo = media ? (media.mesi >= 12 ? 'negli ultimi dodici mesi' : media.mesi === 1 ? "nell'ultimo mese intero" : `negli ultimi ${media.mesi} mesi`) : '';
  const scala = 0.5;
  const note = [];
  if (p.livello === 'ignota') {
    note.push(`Le rate ci sono (<b class="num">€ ${soldi(p.alMese)}</b> al mese), ma per misurarle serve almeno un mese intero di incassi registrati.`);
  } else if (p.livello === 'libero') {
    note.push(`Nessuna rata in corso.${p.finoAllaSoglia ? ` Un terzo del tuo guadagno medio, la misura oltre cui di solito anche le banche si fermano, sarebbe <b class="num">€ ${soldi(p.finoAllaSoglia)}</b> al mese.` : ''}`);
  } else {
    note.push(resa
      ? `Rate: <b class="num">€ ${soldi(p.alMese)}</b> al mese. Guadagno medio: <b class="num">€ ${soldi(media.netto)}</b> al mese, tolte la quota per il fisco e la parte che rendi allo studio (<span class="num">${soldi(media.incassato)}</span> incassati, di cui <span class="num">${soldi(media.resa)}</span> da rendere secondo i tuoi conteggi), ${periodo}.`
      : `Rate: <b class="num">€ ${soldi(p.alMese)}</b> al mese. Guadagno medio: <b class="num">€ ${soldi(media.netto)}</b> al mese tolta la quota per il fisco (<span class="num">${soldi(media.lordo)}</span> incassati), ${periodo}.`);
    const lordo = p.suNetto !== null ? `${resa ? 'Sul tuo lordo, senza la parte resa,' : "Sull'incassato lordo"} è il <span class="num">${UN_DECIMALE(p.suLordo)}%</span>. ` : '';
    note.push(p.finoAllaSoglia >= 0
      ? `${lordo}Prima di arrivare a un terzo del netto, la misura oltre cui di solito anche le banche si fermano, c'è ancora spazio per <b class="num">€ ${soldi(p.finoAllaSoglia)}</b> al mese.`
      : `${lordo}Hai passato di <b class="num">€ ${soldi(-p.finoAllaSoglia)}</b> al mese un terzo del netto, la misura oltre cui di solito anche le banche si fermano.`);
  }
  if (c.senzaPiano.length) {
    const nomi = c.senzaPiano.map((e) => esc(e.etichetta)).join(', ');
    note.push(`Nel conto ${c.senzaPiano.length === 1 ? 'entra anche una rata' : `entrano anche ${c.senzaPiano.length} rate`} senza piano (${nomi}): ${c.senzaPiano.length === 1 ? 'esce' : 'escono'} ogni mese, ma non so quando ${c.senzaPiano.length === 1 ? 'finisce' : 'finiscono'}.${conLegame ? ' <button type="button" class="legame" data-azione="vai" data-dove="catene">Completale nelle catene</button>' : ''}`);
  }
  const barra = misura !== null && p.livello !== 'libero'
    ? `<div class="manometro ${p.livello}" role="img" aria-label="Le rate sono il ${UN_DECIMALE(misura)} per cento dei guadagni medi; la soglia è un terzo">
<div class="manometro-barra"><i style="width: ${Math.min(100, (misura / scala) * 100).toFixed(1)}%"></i><b style="left: ${((SOGLIA_RATE / scala) * 100).toFixed(1)}%"></b></div>
<div class="manometro-note num"><span>0%</span><span style="left: ${((SOGLIA_RATE / scala) * 100).toFixed(1)}%">un terzo</span><span>50%</span></div>
</div>`
    : '';
  return `<div class="pannello pressione p">
<div class="capo">
<div class="titolo">
<h2>La pressione</h2>
<p>Quanto stringono le rate sui tuoi guadagni medi.</p>
</div>
${disegni.morsa(misura, p.livello)}
</div>
<div class="pressione-cifra">
<div>
<div class="etichetta oro">${misura !== null && p.livello !== 'libero' ? `Dei tuoi guadagni medi${p.suNetto !== null ? (resa ? ', tolti il fisco e la parte resa' : ', al netto del fisco') : ''}` : 'Sui tuoi guadagni medi'}</div>
<div class="cifra-media num${p.livello === 'grave' ? ' rosso' : ''}">${misura !== null ? `${UN_DECIMALE(misura)}%` : '—'}</div>
</div>
<span class="targa${p.livello === 'grave' ? ' sangue' : p.livello === 'lieve' || p.livello === 'libero' ? ' spenta' : ''}">${PAROLE_PRESSIONE[p.livello]}</span>
</div>
${barra}
${note.map((n) => `<p class="nota">${n}</p>`).join('\n')}
</div>`;
}

/** Quanto deve ancora entrare secondo i conteggi del gestionale: si vede sotto le entrate, ma non si somma a ciò che è entrato. */
function attesoDaiConteggi(v) {
  const p = v.previsione;
  if (!p || v.margine.tempo === 'passato') return '';
  const di = nomeMese(...p.di.split('-').map(Number));
  const resa = p.daRendere > 0 ? ` Il tuo lavoro vale <b class="num">${soldi(p.compenso)}</b>; <b class="num">${soldi(p.daRendere)}</b> sono da rendere allo studio.`
    : p.daRendere < 0 ? ` Il tuo lavoro vale <b class="num">${soldi(p.compenso)}</b>: lo studio ti deve <b class="num">${soldi(-p.daRendere)}</b>.` : '';
  return `<div class="linea"><span>Ancora da fatturare, dai conteggi</span><span class="oro" style="font-weight: 600; white-space: nowrap">+ ${soldi(p.manca)}</span></div>
<p class="nota">Conteggio di ${di}: <b class="num">${soldi(p.conteggio)}</b>, già fatturati <b class="num">${soldi(p.fatturato)}</b>.${resa}${p.incompleto ? ' Il conteggio non è ancora completo.' : ''}</p>`;
}

export function cassa(v, registro) {
  const m = v.cassa;
  const battito = polso(m);
  const mese = nomeMese(m.anno, m.mese);
  const rata = (r) => (r.rata ? ` <span class="fatto">· rata ${r.rata.numero} di ${r.rata.di}${r.rata.numero === r.rata.di ? ", l'ultima" : ''}</span>` : '');
  const ricorrenti = m.ricorrenti.map((r) => `<button type="button" class="voce" data-azione="${r.finanziamento ? 'finanziamento' : 'ricorrente'}" data-id="${esc(r.evento)}"><span><span class="g">g. ${r.giorno}</span> · ${esc(r.etichetta)}${r.stato === 'addebitato' ? ' <span class="fatto">· addebitato</span>' : r.stato === 'compreso' ? ' <span class="fatto">· nell’addebito della carta</span>' : ''}${rata(r)}</span><span${r.stato === 'compreso' ? ' class="muto"' : ''}>${soldi(Math.abs(r.stato === 'compreso' ? r.previsto : r.importo))}</span></button>`).join('\n');
  const incassi = m.entrate.filter((e) => e.fattura).length;
  const nomi = Object.fromEntries(registro.conti.map((c) => [c.id, c.nome]));
  // Le entrate che non sono fatture si vedono una per una: regali, rimborsi, tutto ciò che non è reddito.
  const libere = m.entrate.filter((e) => !e.fattura).map((e) => `<button type="button" class="voce" data-azione="movimento" data-id="${esc(e.movimento)}"><span><span class="g">g. ${Number(e.data.slice(8, 10))}</span> · ${esc(e.etichetta)}${e.regalo ? ' <span class="fatto oro">· regalo</span>' : ''}${nomi[e.conto] ? ` <span class="fatto">· ${esc(nomi[e.conto])}</span>` : ''}</span><span>+ ${soldi(e.importo)}</span></button>`).join('\n');
  const dalLavoro = incassi ? `<div class="voce ferma"><span>Dal lavoro · ${plurale(incassi, 'fattura incassata', 'fatture incassate')}</span><span>+ ${soldi(m.totaleLavoro)}</span></div>` : '';
  const percentuale = m.totaleLavoro > 0 && m.quotaFisco > 0 ? ` (${UN_DECIMALE(m.quotaFisco / m.totaleLavoro)}% del lavoro)` : '';
  const tributi = m.tributi.filter((t) => t.stato !== 'pagata');
  const stimati = v.prossimiMesi.some((f) => f.margine.previsto);
  const stime = v.prossimiMesi.map((f) => f.margine.previsto).filter(Boolean);
  const origini = new Set(stime.map((p) => p.origine));
  const daRendere = stime.some((p) => p.daRendere > 0);
  const futuri = v.prossimiMesi.map((f) => {
    const resta = margineInVista(f.margine).resta;
    return `<tr><td>${nomeMese(f.anno, f.mese)}</td><td class="num">${f.tributi.length ? `<span class="croce" title="${esc(f.tributi.map((t) => t.etichetta).join(', '))}">† ${soldi(Math.abs(f.totaleTributi))}</span>` : ''}</td><td class="num muto">− ${soldi(f.margine.fisse)}</td><td class="num${resta < 0 ? ' rosso' : ''}">${soldi(resta)}</td></tr>`;
  }).join('');
  const regali = v.regali;
  const tasca = registro.conti.find((c) => c.tipo === 'contante');
  return `<section id="vista-cassa" class="schermo">
<div class="schermo-capo p">
<div class="schermo-titolo">
${disegni.bara()}
<div>
<h2>La cassa del mese</h2>
<p>Ciò che entra, e ciò che torna a prenderselo.</p>
</div>
</div>
<div class="mese-nav"><button type="button" class="passo" data-azione="mese" data-passo="-1" aria-label="Mese precedente">‹</button><b>${mese}</b><button type="button" class="passo" data-azione="mese" data-passo="1" aria-label="Mese successivo">›</button></div>
<div class="azioni"><button type="button" class="btn piccolo primo" data-azione="movimento">+ Movimento</button><button type="button" class="btn piccolo" data-azione="regalo">+ Regalo</button><button type="button" class="btn piccolo" data-azione="ricorrente">+ Evento ricorrente</button><button type="button" class="btn piccolo" data-azione="finanziamento">+ Finanziamento</button></div>
</div>
<div class="due-colonne">
<div class="colonna">
<div class="pannello flusso p">
<div class="etichetta">Il flusso di ${mese}</div>
<div class="linea testa"><span>Entrate del mese</span><span class="grande">+ <span data-up>${soldi(m.totaleEntrate)}</span></span></div>
${dalLavoro || libere ? `<div class="elenco">${dalLavoro}${libere}</div>` : '<p class="nota">Ancora nessuna entrata in questo mese.</p>'}
${attesoDaiConteggi(v)}
<div class="linea somma"><span>Uscite ricorrenti</span><span>− ${soldi(Math.abs(m.totaleRicorrenti))}</span></div>
${ricorrenti ? `<div class="elenco">${ricorrenti}</div>` : '<p class="nota">Nessun evento ricorrente in questo mese.</p>'}
${m.altreUscite.length ? `<div class="linea somma"><span>Altre uscite <span class="muto" style="font-size: 13px">· ${plurale(m.altreUscite.length, 'movimento', 'movimenti')}</span></span><span>− ${soldi(Math.abs(m.totaleAltreUscite))}</span></div>` : ''}
<div class="linea somma"><span>Quota per il fisco${percentuale}</span><span class="rosso">− ${soldi(m.quotaFisco)}</span></div>
<div class="linea fine"><span class="nome">Ciò che sopravvive</span><span class="grande">${euroSegno(m.sopravvive)}</span></div>
<div class="polso ${battito.classe}">
${disegni.tracciatoPolso()}
<div class="etichetta" style="letter-spacing: .14em">Polso della cassa: ${battito.parola}</div>
</div>
${tributi.length ? `<div class="avviso sangue">Questo mese l'Esattore passa a riscuotere: ${tributi.map((t) => `${esc(t.etichetta)}, <span class="num">${soldi(Math.abs(t.importo))}</span> il ${dataBreve(t.data)}`).join('; ')}. Si paga con ciò che hai messo da parte.</div>` : ''}
</div>
<div class="pannello fuori p">
<div class="etichetta">Fuori dal fisco</div>
<p class="nota">I regali e le altre entrate esenti contano nella cassa e nel margine, ma non sono reddito: niente imposta, niente contributi. Un compenso pagato in contanti invece resta reddito, e va registrato come fattura.</p>
<div class="linea"><span>Regali ricevuti nel ${m.anno}${regali.voci.length ? ` <span class="muto" style="font-size: 13px">· ${regali.voci.length}</span>` : ''}</span><span style="font-weight: 600; white-space: nowrap">${soldi(regali.totale)}</span></div>
${tasca ? `<div class="linea"><span>In tasca, in contanti</span><span style="font-weight: 600; white-space: nowrap">${conSegno(v.saldi[tasca.id] ?? 0)}</span></div>` : ''}
<div class="azioni"><button type="button" class="btn piccolo" data-azione="regalo">+ Regalo</button>${tasca ? `<button type="button" class="btn piccolo" data-azione="conto" data-id="${esc(tasca.id)}">Riconta il contante</button>` : '<button type="button" class="btn piccolo" data-azione="contante">+ Contante</button>'}</div>
</div>
</div>
<div class="colonna">
${margine(v)}
${pressione(v)}
<div class="pannello prossimi p">
<div class="etichetta" style="margin-bottom: 10px">I prossimi sei mesi</div>
<table class="futuro"><thead><tr><th scope="col">Mese</th><th scope="col">Tributi</th><th scope="col">Uscite fisse</th><th scope="col">Margine</th></tr></thead><tbody>${futuri}</tbody></table>
<p class="nota" style="margin-top: 8px">${stimati ? `Il margine è una stima: dove gli incassi mancano ancora conto ${origini.has('conteggi') && origini.has('media') ? `quelli attesi dai tuoi conteggi e, per i mesi che i conteggi non coprono, la tua media${v.media ? ` di ${soldi(v.media.lordo)} € al mese` : ''}` : origini.has('conteggi') ? 'quelli attesi dai tuoi conteggi' : `la tua media${v.media ? ` di ${soldi(v.media.lordo)} € al mese` : ''}`}, tolta la quota per il fisco${daRendere ? ' e ciò che va reso allo studio' : ''}.` : 'Il margine conta solo le entrate già registrate.'} La croce segna i tributi in scadenza: si pagano con ciò che hai messo da parte.</p>
</div>
</div>
</div>
</section>`;
}

function riconosciuto(m, registro) {
  if (m.regalo) return '<span class="stato oro">regalo</span>';
  if (m.giroconto && m.verso) return `<span class="stato muto">prelievo, in ${esc((registro.conti.find((c) => c.id === m.verso) || {}).nome || 'contanti')}</span>`;
  if (m.giroconto) return '<span class="stato muto">giroconto</span>';
  if (m.perCarta) return `<span class="stato oro">addebito ${esc((registro.conti.find((c) => c.id === m.perCarta) || {}).nome || 'carta')}</span>`;
  if (m.tributo) return '<span class="stato rosso">tributo</span>';
  if (m.ricorrente) {
    const e = registro.ricorrenti.find((x) => x.id === m.ricorrente);
    return `<span class="stato oro">${e ? esc(e.etichetta) : 'evento rimosso'}</span>`;
  }
  if (m.fattura) {
    const f = registro.fatture.find((x) => x.id === m.fattura);
    return `<span class="stato oro">fattura ${f ? esc(f.numero || '') : 'rimossa'}</span>`;
  }
  return '<span class="stato muto">—</span>';
}

/** Che cosa dice il bottone della banca. */
function statoBanca(b) {
  if (b.stato === 'leggo') return 'Banca: leggo…';
  if (b.stato === 'errore') return 'Banca: da guardare';
  const conti = b.rapporto ? b.rapporto.conti : [];
  if (b.stato !== 'pronta' || !conti.length) return 'Collega la banca';
  if (conti.some((c) => c.errore === 'scaduto')) return 'Banca: da ricollegare';
  const ultima = conti.map((c) => c.aggiornato).filter(Boolean).sort().pop();
  return ultima ? `Banca: letta ${new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ultima))}` : 'Banca collegata';
}

export function carte(v, registro, banca = { stato: 'spenta' }) {
  const conti = registro.conti;
  const nomi = Object.fromEntries(conti.map((c) => [c.id, c.nome]));
  const mazzo = conti.map((c) => {
    const s = v.spese[c.id] || { totale: 0, fisse: 0, variabili: 0 };
    const quota = c.budget ? Math.round((s.totale / c.budget) * 100) : null;
    const ultimo = registro.movimenti.filter((m) => m.conto === c.id && (m.origine === 'file' || m.origine === 'banca')).map((m) => m.data).sort().pop();
    if (c.tipo === 'contante') {
      const saldo = v.saldi[c.id] ?? 0;
      return `<button type="button" class="arcano" data-azione="conto" data-id="${esc(c.id)}" aria-label="${esc(c.nome)}: apri">
<div class="arc">${disegni.tarocco(c.arcano)}</div>
<div class="dati">
<div class="etichetta oro">${esc(c.nome)}</div>
<div class="piccolo">${esc(c.descrizione || 'Ciò che hai in tasca')}</div>
<div class="speso num${saldo < 0 ? ' rosso' : ''}">${saldo < 0 ? '− ' : ''}€ <span data-up>${soldi(Math.abs(saldo))}</span></div>
<div class="piccolo num">in tasca adesso${s.totale ? ` · ${soldi(s.totale)} usciti nel mese` : ''}</div>
<div class="piccolo">${saldo < 0 ? 'sotto zero: manca un’entrata o un prelievo, oppure riconta' : 'tenuto a mano: tocca per ricontare'}</div>
</div>
</button>`;
    }
    return `<button type="button" class="arcano" data-azione="conto" data-id="${esc(c.id)}" aria-label="${esc(c.nome)}: apri">
<div class="arc">${disegni.tarocco(c.arcano)}</div>
<div class="dati">
<div class="etichetta oro">${esc(c.nome)}</div>
<div class="piccolo">${esc(c.descrizione || (c.tipo === 'carta' ? 'Carta' : 'Conto'))}</div>
<div class="speso num">€ <span data-up>${soldi(s.totale)}</span></div>
<div class="piccolo num">${c.budget ? `su ${soldi(c.budget)} di budget` : 'uscite del mese, senza budget'}${s.variabili && s.fisse ? ` · ${soldi(s.fisse)} fisse` : ''}</div>
${c.budget ? `<div class="barra${quota > 100 ? ' oltre' : ''}" role="img" aria-label="Speso il ${quota} per cento del budget"><i style="width: ${Math.min(100, quota)}%"></i></div>` : ''}
<div class="piccolo">${c.addebito ? 'contata quando il conto la paga' : ultimo ? `ultimo movimento importato: ${dataBreve(ultimo)}` : 'alimentata a mano'}</div>
</div>
</button>`;
  }).join('\n');
  const movimenti = v.movimentiDelMese.map((m) => `<tr class="tocca" data-azione="movimento" data-id="${esc(m.id)}"><th scope="row">${dataBreve(m.data)}</th><td><button type="button" class="legame" style="color: inherit; text-decoration: none; text-align: left; font-size: inherit" data-azione="movimento" data-id="${esc(m.id)}">${esc(m.descrizione || 'Movimento')}</button></td><td class="muto">${esc(nomi[m.conto] || '—')}</td><td class="destra${m.importo > 0 ? ' oro' : ''}">${m.importo > 0 ? '+ ' : ''}${soldi(Math.abs(m.importo))}</td><td class="destra">${riconosciuto(m, registro)}</td></tr>`).join('\n');
  return `<section id="vista-carte" class="pannello p">
<div class="capo" style="margin-bottom: 0">
<div class="titolo">
<h2>Le carte</h2>
<p>${conti.length ? `${NUMERI[conti.length] || `${conti.length} arcani, ${conti.length} modi`} in cui il denaro prende congedo. Uscite di ${nomeMese(v.cassa.anno, v.cassa.mese)}.` : 'Ogni conto e ogni carta ha il suo arcano.'}</p>
</div>
<div class="azioni">
<button type="button" class="btn piccolo" data-azione="banca">${statoBanca(banca)}</button>
<button type="button" class="btn piccolo primo" data-azione="importa"${conti.length ? '' : ' disabled'}>Importa movimenti</button>
<button type="button" class="btn piccolo" data-azione="conto">+ Carta o conto</button>
${conti.some((c) => c.tipo === 'contante') ? '' : '<button type="button" class="btn piccolo" data-azione="contante">+ Contante</button>'}
</div>
</div>
${conti.length ? `<div class="mazzo">${mazzo}</div>` : '<p class="vuoto">Nessuna carta sul tavolo. Aggiungi il conto corrente e le carte: ogni spesa finirà sotto il suo arcano.</p>'}
${v.movimentiDelMese.length ? `<details class="conto-voci"${v.movimentiDelMese.length <= 12 ? ' open' : ''}><summary>I movimenti di ${nomeMese(v.cassa.anno, v.cassa.mese)} (${v.movimentiDelMese.length})</summary>
<div class="scorri"><table class="t pila" style="min-width: 620px">
<thead><tr><th scope="col" style="width: 15%">Quando</th><th scope="col" style="width: 35%">Cosa</th><th scope="col" style="width: 18%">Carta</th><th scope="col" class="destra" style="width: 14%">Importo</th><th scope="col" class="destra" style="width: 18%">Riconosciuto come</th></tr></thead>
<tbody>
${movimenti}
</tbody>
</table></div>
</details>` : ''}
</section>`;
}

function meseAnno(annoMese) {
  return annoMese ? nomeMese(Number(annoMese.slice(0, 4)), Number(annoMese.slice(5, 7))) : '';
}

function catena(f, nomi) {
  const dove = nomi[f.conto] ? ` · ${esc(nomi[f.conto])}` : '';
  let punto;
  if (f.concluso) punto = `estinto · ${plurale(f.rate, 'rata pagata', 'rate pagate')} · ultima: ${meseAnno(f.ultimaRata)}`;
  else if (!f.iniziato) punto = `non ancora cominciato · prima rata il ${dataBreve(f.prossimaRata)}`;
  else punto = `pagate ${f.pagate} rate su ${f.rate} · la prossima il ${dataBreve(f.prossimaRata)}`;
  const conto = [];
  if (f.finanziato !== null) {
    conto.push(`finanziati ${soldi(f.finanziato)}`);
    conto.push(`ne restituisci ${soldi(f.totale)}`);
    if (f.costo > 0.005) conto.push(`<span class="rosso">costo ${soldi(f.costo)}</span>${f.tasso ? ` (tasso effettivo ${percento(f.tasso)}% l'anno)` : ''}`);
    else if (f.costo > -0.005) conto.push('a tasso zero');
  } else {
    conto.push(`in tutto ${soldi(f.totale)}`);
  }
  const etichetta = f.concluso ? 'Tutte le rate pagate' : `Pagate ${f.pagate} rate su ${f.rate}`;
  return `<button type="button" class="ceppo${f.concluso ? ' libero' : ''}" data-azione="finanziamento" data-id="${esc(f.id)}" aria-label="${esc(f.etichetta)}: apri">
<span class="ceppo-capo"><span class="ceppo-nome">${esc(f.etichetta)}</span><span class="ceppo-rata num">€ ${soldi(f.rata)} <small>al mese · g. ${f.giorno}${dove}</small></span></span>
${disegni.maglie(f.pagate, f.rate, etichetta)}
<span class="ceppo-piede num"><span>${punto}</span><span class="ceppo-resto">${f.concluso ? 'libero' : `restano <b>€ <span data-up>${soldi(f.residuo)}</span></b>`}</span></span>
<span class="ceppo-conto num"><span>${conto.join(' · ')}</span>${f.concluso ? '' : `<span>fine: ${meseAnno(f.ultimaRata)}</span>`}</span>
</button>`;
}

/** Una rata rimasta tra gli eventi ricorrenti: si sa quanto esce, non quanto manca. */
function rataSenzaPiano(e, nomi) {
  const dove = nomi[e.conto] ? ` · ${esc(nomi[e.conto])}` : '';
  return `<button type="button" class="ceppo vago" data-azione="ricorrente" data-id="${esc(e.id)}" aria-label="${esc(e.etichetta)}: apri">
<span class="ceppo-capo"><span class="ceppo-nome">${esc(e.etichetta)}</span><span class="ceppo-rata num">€ ${soldi(e.rata)} <small>al mese · g. ${e.giorno}${dove}</small></span></span>
<span class="ceppo-conto num"><span>${e.ogniMesi > 1 ? `addebitata ogni ${e.ogniMesi} mesi · ` : ''}piano da completare: importo finanziato e numero di rate</span><span>fine: ignota</span></span>
</button>`;
}

export function catene(v, registro) {
  const c = v.catene;
  const nomi = Object.fromEntries(registro.conti.map((x) => [x.id, x.nome]));
  const vaghe = new Set(c.senzaPiano.map((e) => e.id));
  const candidati = registro.ricorrenti.filter((e) => e.tipo !== 'finanziamento' && !vaghe.has(e.id));
  const pesi = c.aperte || c.senzaPiano.length ? `<div class="pesi num">
<div><div class="etichetta">Ancora da restituire</div><div class="peso">€ <span data-up>${soldi(c.residuo)}</span></div>${c.senzaPiano.length ? '<div class="piccolo">senza le rate che non hanno un piano</div>' : ''}</div>
<div><div class="etichetta">Esce ogni mese</div><div class="peso">€ <span data-up>${soldi(c.alMeseTutto)}</span></div>${c.senzaPiano.length && c.alMese > 0 ? `<div class="piccolo">${soldi(c.alMese)} con un piano, ${soldi(c.alMeseTutto - c.alMese)} senza</div>` : ''}</div>
<div><div class="etichetta oro">Libero da ogni catena</div><div class="peso testo">${c.senzaPiano.length ? (c.liberoDal ? `non prima di ${meseAnno(c.liberoDal)}` : 'non si sa ancora') : meseAnno(c.liberoDal)}</div></div>
</div>` : '';
  return `<section id="vista-catene" class="schermo">
<div class="pannello p" style="display: flex; flex-direction: column; gap: 22px">
<div class="capo" style="margin-bottom: 0; align-items: center">
<div style="display: flex; align-items: center; gap: 18px; flex: 1 1 320px; min-width: 0">
${disegni.pallaAlPiede()}
<div class="titolo">
<h2>Le catene</h2>
<p>I finanziamenti: ciò che hai firmato, una maglia per rata. Ogni rata pagata ne spezza una.</p>
</div>
</div>
<div class="azioni"><button type="button" class="btn piccolo primo" data-azione="finanziamento">+ Finanziamento</button></div>
</div>
${pesi}
${c.voci.length ? `<div class="ceppi">${c.voci.map((f) => catena(f, nomi)).join('\n')}</div>` : '<p class="vuoto">Nessuna catena ai polsi. Se firmi un finanziamento, registralo qui: importo finanziato, numero di rate e rata.</p>'}
${c.senzaPiano.length ? `<div style="display: flex; flex-direction: column; gap: 12px">
<div class="etichetta">Rate senza piano</div>
<p class="nota" style="max-width: 720px">Sono tra gli eventi ricorrenti e dal nome sembrano rate di un debito: escono ogni mese e contano nella pressione, ma non so quanto manca alla fine. Tocca una rata per completarla come finanziamento; se non è un debito, togli la spunta e smetto di contarla.</p>
<div class="ceppi">${c.senzaPiano.map((e) => rataSenzaPiano(e, nomi)).join('\n')}</div>
</div>` : ''}
<div class="catene-piede">
<p class="nota">Le rate entrano da sole nella cassa del mese e nei prossimi sei mesi, e smettono dopo l'ultima.${candidati.length ? ' Anche un altro evento ricorrente può diventare un finanziamento: sceglilo qui accanto e completa le cifre.' : ''}</p>
${candidati.length ? `<label class="campo"><span>Trasforma un evento ricorrente</span><select id="catene-converti" data-converti><option value="">Scegli quale…</option>${candidati.map((e) => `<option value="${esc(e.id)}">${esc(e.etichetta)} · ${soldi(Math.abs(e.importo))}</option>`).join('')}</select></label>` : ''}
</div>
</div>
${pressione(v, false)}
</section>`;
}

const quando = (iso) => new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/** Il collegamento con il gestionale: a che punto è, e le fatture che là e qui non dicono la stessa cosa. */
function collegamento(registro, g) {
  const memoria = (registro.impostazioni && registro.impostazioni.gestionale) || {};
  const arrivate = registro.fatture.filter((f) => f.gestionale).length;
  let testo;
  if (g.stato === 'leggo') testo = 'Leggo le fatture dal gestionale…';
  else if (g.stato === 'errore') testo = esc(spiegaGestionale(g.codice));
  else if (g.stato === 'pronto') testo = `Le fatture nuove entrano da sole.${g.riconosciute ? ` ${plurale(g.riconosciute, 'era già qui e non è stata ripetuta', 'erano già qui e non sono state ripetute')}.` : ''}`;
  else testo = g.codice ? esc(spiegaGestionale(g.codice)) : 'Il collegamento non è ancora acceso: quando lo è, le fatture che emetti entrano qui da sole.';
  const dettagli = [arrivate ? `${plurale(arrivate, 'fattura arrivata', 'fatture arrivate')} da lì` : '', memoria.stimaIl ? `conteggi del ${quando(memoria.stimaIl)}` : ''].filter(Boolean).join(' · ');
  const note = (memoria.note || []).filter((n) => registro.fatture.some((f) => f.id === n.id)).map((n) => `<div class="avviso">${n.tipo === 'stornata'
    ? `La fattura ${esc(n.numero)} nel gestionale è stata stornata, ma qui c'è ancora.`
    : `La fattura ${esc(n.numero)} qui vale <b class="num">${soldi(n.qui)}</b>, nel gestionale <b class="num">${soldi(n.la)}</b>.`} <button type="button" class="legame" data-azione="fattura" data-id="${esc(n.id)}">Guardala</button></div>`).join('\n');
  return `<div class="collegamento">
<div class="linea"><span><span class="etichetta oro">Dal gestionale</span><br><span class="nota${g.stato === 'errore' ? ' rosso' : ''}">${testo}${dettagli ? ` ${dettagli[0].toUpperCase()}${dettagli.slice(1)}.` : ''}</span></span><button type="button" class="btn piccolo" data-azione="gestionale"${g.stato === 'leggo' ? ' disabled' : ''}>Rileggi</button></div>
${note}
</div>`;
}

export function fatture(v, registro, gestionale = { stato: 'spento', codice: null, riconosciute: 0 }) {
  const righe = v.fatture.map((f) => `<tr class="tocca" data-azione="fattura" data-id="${esc(f.id)}"><th scope="row"><button type="button" class="legame" style="color: inherit; text-decoration: none; font-size: inherit; font-weight: inherit" data-azione="fattura" data-id="${esc(f.id)}">${esc(f.numero || 'senza numero')}</button>${f.gestionale ? '<span class="sub">dal gestionale</span>' : ''}</th><td data-e="emessa">${dataBreve(f.emessa) || '—'}</td><td data-e="incassata">${f.incassata ? dataBreve(f.incassata) : '<span class="stato oro">attende</span>'}</td><td class="destra">${soldi(f.importo)}</td><td class="destra rosso" data-e="al fisco">${soldi(f.quota)}</td></tr>`).join('\n');
  const quote = v.fatture.reduce((t, f) => t + f.quota, 0);
  return `<div id="vista-fatture" class="pannello p">
<div class="capo">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px 20px">
<div><h2>Le fatture</h2><p class="muto" style="font-size: 14px; margin-top: 4px">Conta il giorno in cui il denaro arriva, non quello della fattura.</p></div>
${disegni.penna()}
</div>
<button type="button" class="btn primo" data-azione="fattura">+ Registra fattura</button>
</div>
${collegamento(registro, gestionale)}
${v.fatture.length ? `<div class="scorri"><table class="t pila" style="min-width: 560px">
<thead><tr><th scope="col" style="width: 20%">Numero</th><th scope="col" style="width: 20%">Emessa</th><th scope="col" style="width: 20%">Incassata</th><th scope="col" class="destra" style="width: 20%">Importo</th><th scope="col" class="destra" style="width: 20%">Da accantonare</th></tr></thead>
<tbody>
${righe}
</tbody>
<tfoot><tr><th scope="row" colspan="3">${plurale(v.fatture.length, 'fattura', 'fatture')} nel ${v.anno}${v.inAttesa ? ` · ${v.inAttesa} in attesa di incasso` : ''}</th><td class="destra">${soldi(v.totaleFatture)}</td><td class="destra rosso" data-e="al fisco">${soldi(quote)}</td></tr></tfoot>
</table></div>` : `<p class="vuoto">Nessuna fattura nel ${v.anno}. La penna è pronta.</p>`}
</div>`;
}

function scelte(campo, opzioni, attuale) {
  return `<div class="scelte">${opzioni.map((o) => `<button type="button" class="btn" data-azione="patto" data-campo="${campo}" data-valore="${esc(o.valore)}" aria-pressed="${String(o.valore) === String(attuale)}"${o.spento ? ` disabled title="${esc(o.spento)}"` : ''}>${esc(o.nome)}</button>`).join('')}</div>`;
}

function menu(campo, etichetta, opzioni, attuale, aiuto) {
  return `<label class="campo"><span>${etichetta}</span><select id="patto-${campo}" data-patto="${campo}">${opzioni.map((o) => `<option value="${esc(o.valore)}"${String(o.valore) === String(attuale) ? ' selected' : ''}>${esc(o.nome)}</option>`).join('')}</select>${aiuto ? `<small>${aiuto}</small>` : ''}</label>`;
}

function numero(campo, etichetta, valore, aiuto) {
  return `<label class="campo"><span>${etichetta}</span><input id="patto-${campo}" data-patto="${campo}" inputmode="decimal" autocomplete="off" value="${valore === undefined || valore === null || valore === '' ? '' : esc(String(valore).replace('.', ','))}">${aiuto ? `<small>${aiuto}</small>` : ''}</label>`;
}

function anno4(campo, etichetta, valore) {
  return `<label class="campo"><span>${etichetta}</span><input id="storia-${campo}" data-storia="${campo}" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="anno" value="${valore === null || valore === undefined ? '' : esc(valore)}"></label>`;
}

/** Ciò che l'anno di apertura e quello di iscrizione dicono dell'anno che si sta guardando. */
function storia(v, p, impostazioni) {
  const s = storiaAnno(impostazioni, v.anno);
  const conEnpap = p.cassa === 'enpap' || s.inizioEnpap !== null;
  const note = [];
  if (s.inizioAttivita === null) note.push("Scrivi l'anno in cui hai aperto la partita IVA: tengo io il conto dei cinque anni al 5%.");
  else if (s.annoAttivita === null) note.push(`Nel ${v.anno} la partita IVA non era ancora aperta.`);
  else if (v.anno <= s.startupFinoAl) note.push(`Il ${v.anno} è il tuo <b>${ordinale(s.annoAttivita)} anno</b> di partita IVA: il 5% vale fino al ${s.startupFinoAl}, dal ${s.startupFinoAl + 1} si passa al 15%.`);
  else note.push(`Il ${v.anno} è il tuo <b>${ordinale(s.annoAttivita)} anno</b> di partita IVA: i cinque anni al 5% sono finiti con il ${s.startupFinoAl}.`);
  if (conEnpap) {
    if (s.inizioEnpap === null) note.push("Scrivi l'anno di iscrizione all'ENPAP: per quell'anno l'acconto non è dovuto, e senza saperlo lo metterei in conto.");
    else if (s.annoEnpap === null) note.push(`Nel ${v.anno} non eri ancora iscritto all'ENPAP.`);
    else {
      const ridotto = v.anno <= s.ridottoFinoAl
        ? ` Il minimo ridotto a un terzo si può chiedere fino ai redditi ${s.ridottoFinoAl}.`
        : ` Il minimo ridotto dei primi tre anni è finito con il ${s.ridottoFinoAl}.`;
      if (s.annoEnpap === 1) note.push(`Il ${v.anno} è l'<b>anno di iscrizione</b> all'ENPAP: niente acconto, i contributi ${v.anno} si versano tutti a saldo il 1° ottobre ${v.anno + 1}.${ridotto}`);
      else if (s.annoEnpap === 2) note.push(`Il ${v.anno} è il tuo <b>secondo anno</b> di ENPAP: per il ${v.anno - 1} c'era solo il saldo; il primo acconto è quello del 1° marzo ${v.anno + 1}, per i redditi ${v.anno}.${ridotto}`);
      else note.push(`Il ${v.anno} è il tuo <b>${ordinale(s.annoEnpap)} anno</b> di ENPAP: acconto il 1° marzo e saldo il 1° ottobre dell'anno dopo.${ridotto}`);
    }
  }
  return `<div class="gruppo">
<div class="etichetta">La tua storia</div>
<div class="due">
${anno4('inizioAttivita', 'Partita IVA aperta nel', s.inizioAttivita)}
${conEnpap ? anno4('inizioEnpap', "Iscritto all'ENPAP dal", s.inizioEnpap) : ''}
</div>
${note.map((n) => `<p class="nota">${n}</p>`).join('\n')}
</div>`;
}

export function patto(v, registro, archivio) {
  const p = profiloAnno(registro.profili, v.anno, registro.impostazioni);
  const s = storiaAnno(registro.impostazioni, v.anno);
  const auto = p.automatico || {};
  const tutti = Object.keys(registro.profili).map(Number).sort((a, b) => a - b);
  const anni = tutti.filter((a) => a <= v.anno);
  const origine = anni.length ? anni[anni.length - 1] : null;
  const provenienza = origine === v.anno ? '' : origine !== null ? `, ereditate dal ${origine}` : tutti.length ? `: le stesse del ${tutti[0]}` : ': quelle più comuni, finché non scegli';
  const proprie = origine === v.anno;
  const regime = `forfettario-${p.aliquota === 0.15 ? '15' : '5'}`;
  let dettagli = '';
  if (p.cassa === 'enpap') {
    dettagli = `<div class="due">
${menu('enpap-aliquota', 'Soggettivo', ENPAP.aliquoteSoggettivo.map((a) => ({ valore: a, nome: `${percento(a)}%` })), p.enpap.aliquotaSoggettivo)}
${menu('enpap-riduzione', 'Minimo', ENPAP.riduzioni.map((r) => ({ valore: r.id, nome: r.label })), p.enpap.riduzione)}
</div>${auto.riduzione ? `<p class="nota">I primi tre anni di iscrizione sono finiti con il ${s.ridottoFinoAl}: il minimo è tornato pieno da solo. Se ti spetta un'altra riduzione, sceglila qui.</p>` : ''}${p.enpap.riduzione === 'nuovi-iscritti' && s.annoEnpap !== null && s.annoEnpap > 3 ? `<p class="nota rosso">Sei iscritto dal ${s.inizioEnpap}: il minimo ridotto a un terzo vale solo nei primi tre anni.</p>` : ''}`;
  } else if (p.cassa === 'gestione-separata') {
    dettagli = `<label class="spunta"><input type="checkbox" id="patto-gs-altra" data-patto="gs-altra"${p.gestioneSeparata.altraCassa ? ' checked' : ''}> Ho già un'altra cassa o una pensione (aliquota 24%)</label>`;
  } else if (p.cassa === 'personalizzata') {
    dettagli = `<div class="due">
${numero('altra-reddito', '% sul reddito netto', p.personalizzata.aliquotaReddito * 100)}
${numero('altra-lordo', '% sul fatturato', p.personalizzata.aliquotaLordo * 100)}
${numero('altra-fisso', 'Quota fissa, €', p.personalizzata.fisso)}
${numero('altra-minimo', 'Minimo annuo, €', p.personalizzata.minimo)}
</div>`;
  }
  const dove = archivio.stato.tipo === 'privato'
    ? 'Custodito nel tuo archivio privato dentro Claude: lo vedi solo tu, da ogni dispositivo.'
    : archivio.stato.tipo === 'esempio'
      ? "Dati d'esempio: niente viene salvato."
      : "Vive in questo browser. Esportalo ogni tanto: è l'unica copia.";
  return `<div id="vista-patto" class="pannello patto p">
<div class="capo">
<div class="titolo">
<h2>Il patto</h2>
<p>Le regole le detta il fisco. Tu scegli solo quali ti riguardano.</p>
</div>
${disegni.pergamena()}
</div>
<div class="patto-colonne">
<div class="patto-colonna">
${storia(v, p, registro.impostazioni)}
<p class="nota" style="border-top: 1px solid var(--line); padding-top: 14px">Regole del ${v.anno}${provenienza}. Ogni scelta vale da quest'anno in poi.${proprie && anni.length > 1 ? ` <button type="button" class="legame" data-azione="patto-eredita">torna alle regole del ${anni[anni.length - 2]}</button>` : ''}</p>
<div class="gruppo">
<div class="etichetta">Regime</div>
${scelte('regime', [{ valore: 'forfettario-5', nome: 'Forfettario 5%' }, { valore: 'forfettario-15', nome: 'Forfettario 15%' }, { valore: 'ordinario', nome: 'Ordinario', spento: "Il regime ordinario non è ancora calcolato: arriva in una prossima versione" }], regime)}
<p class="nota${p.aliquota === 0.05 && s.annoAttivita !== null && v.anno > s.startupFinoAl ? ' rosso' : ''}">${auto.aliquota
    ? `I cinque anni al 5% sono finiti con il ${s.startupFinoAl}: dal ${s.startupFinoAl + 1} l'aliquota è passata da sola al 15%.`
    : p.aliquota === 0.05 && s.annoAttivita !== null && v.anno > s.startupFinoAl
      ? `Hai aperto nel ${s.inizioAttivita}: il 5% vale solo per i primi cinque anni, fino al ${s.startupFinoAl}.`
      : 'Il 5% vale per i primi cinque anni di una nuova attività; poi si passa al 15%.'}</p>
</div>
${menu('coefficiente', 'Attività e coefficiente di redditività', COEFFICIENTI.map((c) => ({ valore: c.id, nome: `${percento(c.coeff)}% · ${c.label}` })), p.coefficiente, 'Dipende dal codice ATECO.')}
</div>
<div class="patto-colonna">
<div class="gruppo">
<div class="etichetta">Cassa previdenziale</div>
${scelte('cassa', [{ valore: 'enpap', nome: 'ENPAP' }, { valore: 'gestione-separata', nome: 'Gestione Separata' }, { valore: 'personalizzata', nome: 'Altra cassa' }, { valore: 'nessuna', nome: 'Nessuna' }], p.cassa)}
${dettagli}
</div>
<div class="gruppo">
<div class="etichetta">Acconti</div>
${scelte('acconti', [{ valore: 'storico', nome: 'Metodo storico' }, { valore: 'previsionale', nome: 'Previsionale' }], p.metodoAcconti)}
${p.metodoAcconti === 'previsionale' ? numero('previsione', `Imposta che prevedi per il ${v.anno}, €`, p.previsionale.imposta, "Gli acconti si calcolano su questa cifra. Se manca, uso l'imposta calcolata finora.") : `<p class="nota">Acconti pari all'imposta dell'anno prima. È il metodo che non espone a sanzioni.</p>`}
</div>
<div class="gruppo" style="border-top: 1px solid var(--line); padding-top: 16px">
<div class="etichetta">Il registro</div>
<p class="nota">${dove}</p>
<div class="azioni">
<button type="button" class="btn piccolo" data-azione="esporta">Esporta</button>
<button type="button" class="btn piccolo" data-azione="importa-registro">Importa</button>
<button type="button" class="btn piccolo" data-azione="svuota">Svuota</button>
</div>
</div>
</div>
</div>
</div>`;
}

export function piede(archivio) {
  const s = archivio.stato;
  const dove = s.tipo === 'privato' ? (s.confermato ? 'Registro al sicuro nel tuo archivio privato.' : 'Apro il tuo archivio privato…') : s.tipo === 'esempio' ? "Dati d'esempio." : 'Registro salvato in questo browser.';
  return `<footer class="piede-pagina"><span>${dove}</span><span>Le cifre sono calcoli, non una dichiarazione: prima di versare, un'occhiata del commercialista non guasta.</span></footer>`;
}

export function strisce(archivio, inEsempio) {
  const s = archivio.stato;
  const pezzi = [];
  if (inEsempio) pezzi.push('<div class="striscia" role="status">Stai guardando dati d\'esempio: niente di ciò che fai qui viene salvato. <button type="button" class="btn piccolo" data-azione="esempio-esci">Torna al tuo registro</button></div>');
  if (!inEsempio && s.tipo === 'browser' && s.motivo === 'irraggiungibile') pezzi.push('<div class="striscia" role="alert">L\'archivio privato non risponde: quello che registri ora resta solo in questo browser. Ricarica la pagina per riprovare.</div>');
  if (s.lento && !s.confermato) pezzi.push('<div class="striscia calma" role="status">Non riesco ancora a raggiungere l\'archivio: quello che vedi potrebbe non essere aggiornato.</div>');
  if (s.errore) pezzi.push(`<div class="striscia" role="alert">${esc(s.errore)} <button type="button" class="btn piccolo" data-azione="errore-chiudi">Ho capito</button></div>`);
  return pezzi.join('');
}

export function soglia() {
  return `<div class="soglia"><div class="occhio">${disegni.occhio()}</div><h2>Apro il registro…</h2><p>Un momento: l'Esattore sta cercando le chiavi.</p></div>`;
}

export { CASSE };
