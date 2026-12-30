// Le pagine del servizio: poche, sobrie, con i colori della Cripta. Ogni valore passa da esc().

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STILE = `*{box-sizing:border-box}body{margin:0;background:#0C0A0B;color:#EDE6DA;font:16px/1.55 system-ui,sans-serif;color-scheme:dark}
main{max-width:680px;margin:0 auto;padding:36px 20px 80px}h1{font:500 38px/1.1 Georgia,serif;margin:0 0 6px}h2{font:500 23px/1.2 Georgia,serif;margin:0 0 10px;color:#C9A45C}
section{border:1px solid #3a2f30;padding:20px;margin-top:18px}p{margin:0 0 12px}.muto{color:#a89c90;font-size:14px}.sangue{color:#e5736b}.oro{color:#C9A45C}
label{display:block;margin-bottom:12px}input,select{width:100%;min-height:46px;margin-top:5px;padding:9px 12px;background:#171213;color:inherit;border:1px solid #4a3c3d;font:inherit}
button{min-height:46px;padding:0 20px;background:#7d1a1f;color:#fff;border:0;font:500 15px system-ui;cursor:pointer}button.lieve{background:none;border:1px solid #4a3c3d;color:inherit}
:focus-visible{outline:2px solid #C9A45C;outline-offset:2px}code{background:#171213;padding:3px 7px;overflow-wrap:anywhere;user-select:all}.riga{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center;border-top:1px solid #2a2223;padding:12px 0}a{color:#C9A45C}form{margin:0}ol{padding-left:20px}`;

export function pagina(titolo, corpo, { stato = 200, intestazioni } = {}) {
  const h = new Headers(intestazioni);
  h.set('Content-Type', 'text/html; charset=utf-8');
  h.set('Cache-Control', 'no-store');
  h.set('Referrer-Policy', 'same-origin');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");
  return new Response(`<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(titolo)}</title><style>${STILE}</style></head><body><main>${corpo}</main></body></html>`, { status: stato, headers: h });
}

export function ingresso(poi, errore = '') {
  return pagina('FISCOOOO banca', `<h1>Il guardiano della banca</h1><p class="muto">Qui entra solo chi conosce la parola d'ordine.</p>
<section><form method="post" action="/entra"><input type="hidden" name="poi" value="${esc(poi)}">
<label>Parola d'ordine<input type="password" name="parola" autocomplete="current-password" required autofocus></label>
${errore ? `<p class="sangue" role="alert">${esc(errore)}</p>` : ''}<button>Entra</button></form></section>`, { stato: errore ? 401 : 200 });
}

export const avviso = (titolo, testo, stato = 200) => pagina(titolo, `<h1>${esc(titolo)}</h1><section><p>${esc(testo)}</p><a href="/">Torna al servizio</a></section>`, { stato });

const giorno = (iso) => (iso ? new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeZone: 'Europe/Rome' }).format(new Date(iso)) : '');
const ora = (iso) => (iso ? new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Rome' }).format(new Date(iso)) : 'mai');
const ERRORI = { scaduto: 'autorizzazione scaduta: collega di nuovo la banca', limite: 'la banca ha raggiunto le letture di oggi: riprovo al prossimo turno', banca: "la banca non ha risposto all'ultima lettura: riprovo al prossimo turno" };
const CERCATE = [['Mediolanum', /mediolanum/i], ['Revolut', /revolut/i], ['American Express', /american express|amex/i]];

export function pannello({ origine, app, stato, elenco, canale, messaggio }) {
  const chiave = `<section><h2>1. La chiave di Enable Banking</h2>${app ? `<p>Chiave custodita e cifrata. <span class="muto">Applicazione ${esc(app.id)}</span></p>` : `<ol>
<li>Su <a href="https://enablebanking.com/sign-in/" target="_blank" rel="noopener">enablebanking.com</a> registrati e apri <b>API applications</b>.</li>
<li>Crea un'applicazione <b>Production</b>. Come indirizzo di ritorno (redirect URL) incolla <code>${esc(origine)}/ritorno</code>. Per privacy e condizioni va bene <code>${esc(origine)}/</code>.</li>
<li>Il browser scarica un file .pem: è la chiave. Caricalo qui sotto.</li>
<li>Sempre lì, premi <b>Activate by linking accounts</b> e autorizza i tuoi conti.</li></ol>`}
<details${app ? '' : ' open'}><summary class="muto">${app ? 'Sostituisci la chiave' : 'Carica la chiave'}</summary><form method="post" action="/chiave" enctype="multipart/form-data" style="margin-top:12px">
<label>Il file .pem<input type="file" name="pem" accept=".pem" required></label>
<label>Application ID <span class="muto">(vuoto se il file si chiama ancora come l'ID)</span><input name="id" autocomplete="off"></label><button>Custodisci la chiave</button></form></details></section>`;

  let banche = '<p class="muto">Prima serve la chiave.</p>';
  if (app && !elenco) banche = '<p class="sangue">Enable Banking non risponde: riprova tra poco.</p>';
  if (app && elenco) {
    const trovate = CERCATE.flatMap(([nome, forma]) => {
      const v = elenco.filter((b) => forma.test(b.nome));
      const italiane = v.filter((b) => b.paese === 'IT');
      const scelte = italiane.length ? italiane : v;
      return scelte.length ? [`<div class="riga"><span><b>${esc(nome)}</b> <span class="muto">si può collegare${italiane.length ? '' : ', ma non dall\'elenco italiano'}</span></span></div>${scelte.map((b) => `<form method="post" action="/collega" style="margin:0 0 12px"><input type="hidden" name="banca" value="${esc(`${b.paese}|${b.nome}`)}"><button class="lieve">Collega ${esc(b.nome)} (${esc(b.paese)})</button></form>`).join('')}`]
        : [`<div class="riga"><span><b>${esc(nome)}</b> <span class="sangue">non è nell'elenco</span></span></div>`];
    }).join('');
    banche = `${trovate}<details><summary class="muto">Un'altra banca italiana</summary><form method="post" action="/collega" style="margin-top:12px"><label>Banca<select name="banca">${elenco.filter((b) => b.paese === 'IT').map((b) => `<option value="${esc(`${b.paese}|${b.nome}`)}">${esc(b.nome)}</option>`).join('')}</select></label><button>Collega</button></form></details>`;
  }

  const collegate = stato.collegamenti.map((c) => `<div class="riga"><span><b>${esc(c.banca)}</b> <span class="muto">fino al ${esc(giorno(c.scade))}</span>${c.conti.map((k) => `<br>${esc(k.nome)} <span class="muto">${esc(k.valuta)} · letto: ${esc(ora(k.ultimo))}${k.attesa && k.attesa.length ? ` · ${k.attesa.length} in attesa` : ''}</span>${k.errore ? `<br><span class="sangue">${esc(ERRORI[k.errore] || k.errore)}</span>` : ''}`).join('')}${c.conti.length ? '' : '<br><span class="sangue">nessun conto: aggiungilo prima con "Link accounts" su Enable Banking</span>'}</span>
<form method="post" action="/scollega"><input type="hidden" name="id" value="${esc(c.id)}"><button class="lieve">Scollega</button></form></div>`).join('');

  return pagina('FISCOOOO banca', `<h1>Il guardiano della banca</h1><p class="muto">Legge soltanto: da qui nessuno può muovere denaro.</p>
${messaggio ? `<section role="status"><p class="oro" style="margin:0">${esc(messaggio)}</p></section>` : ''}
${collegate ? `<section><h2>Le banche collegate</h2>${collegate}<form method="post" action="/controlla" style="margin-top:12px"><button>Controlla ora</button></form><p class="muto" style="margin:12px 0 0">Da solo guarda quattro volte al giorno. Con il bottone guarda subito.</p></section>` : ''}
${chiave}
<section><h2>2. Le banche</h2>${banche}</section>
<section><h2>3. L'avviso quando arriva un bonifico</h2>${canale ? `<p>Nell'app gratuita <b>ntfy</b> (iPhone o Android) aggiungi questo canale: <code>${esc(canale)}</code></p><p class="muto">Il nome è segreto: chi lo conosce legge gli avvisi. L'avviso dice l'importo e la banca, mai chi ha pagato.</p><div class="riga"><form method="post" action="/avvisi"><button class="lieve" name="fare" value="prova">Manda un avviso di prova</button></form><form method="post" action="/avvisi"><button class="lieve" name="fare" value="spegni">Spegni gli avvisi</button></form></div>` : '<p>Gli avvisi arrivano con l\'app gratuita <b>ntfy</b>.</p><form method="post" action="/avvisi"><button name="fare" value="accendi">Accendi gli avvisi</button></form>'}</section>
<section><h2>4. FISCOOOO</h2><p>In Claude: Impostazioni, Connettori, <b>aggiungi un connettore personalizzato</b>.</p><p>Nome: <code>FISCOOOO banca</code></p><p style="margin:0">Indirizzo: <code>${esc(origine)}/mcp</code></p></section>
<form method="post" action="/esci" style="margin-top:18px"><button class="lieve">Esci</button></form>`);
}

export function consenso(d, gettone, intestazioni) {
  return pagina('Autorizza', `<h1>Aprire il registro?</h1><section><p><b>${esc(d.clientName)}</b> chiede di leggere i movimenti delle banche collegate.</p>
<p class="muto">${d.clientDomain ? `Pubblicato da ${esc(d.clientDomain)}.` : "Si è presentato da solo: il nome non è verificato."} L'accesso andrà a <b>${esc(d.redirectHost)}</b>.</p>
${d.redirectIsLoopback ? "<p class=\"sangue\">L'accesso va a un programma su questo computer: continua solo se l'hai appena avviato tu.</p>" : ''}
<form method="post" action="/authorize"><input type="hidden" name="handle" value="${esc(gettone)}"><button name="decisione" value="si">Autorizza</button> <button class="lieve" name="decisione" value="no">Rifiuta</button></form></section>`, { intestazioni });
}
