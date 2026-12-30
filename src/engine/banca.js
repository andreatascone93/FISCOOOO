// Dai movimenti letti dal servizio della banca a quelli del registro: a quale carta vanno,
// quali ci sono già, quali sono davvero nuovi.

import { abbina } from './abbina.js';

const GIORNO = 86400000;

function pulisci(s) {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Mette d'accordo lo stesso movimento arrivato per due strade: stesso conto, stesso importo, al più tre giorni di distanza. */
export function accoppia(nuovi, esistenti) {
  const liberi = [...esistenti];
  const soli = [];
  const coppie = [];
  for (const n of nuovi) {
    let scelto = -1;
    let vicino = 3.5;
    liberi.forEach((e, i) => {
      if (e.conto !== n.conto || Math.abs(e.importo - n.importo) > 0.005) return;
      const giorni = Math.abs(Date.parse(e.data) - Date.parse(n.data)) / GIORNO;
      if (giorni < vicino) { vicino = giorni; scelto = i; }
    });
    if (scelto >= 0) coppie.push({ nuovo: n, esistente: liberi.splice(scelto, 1)[0] });
    else soli.push(n);
  }
  return { soli, coppie };
}

/**
 * A quale carta o conto del registro corrisponde ogni conto della banca.
 * Vale la scelta fatta a mano ('' = lascialo fuori); se manca, il nome della banca, purché non ci siano dubbi.
 */
export function destinazioni(contiBanca, conti, scelte = {}) {
  const esito = {};
  const quanti = (b) => contiBanca.filter((c) => c.valuta === 'EUR' && c.banca === b.banca).length;
  const presi = new Set(Object.values(scelte).filter(Boolean));
  for (const b of contiBanca) {
    if (scelte[b.id] !== undefined) {
      esito[b.id] = conti.some((c) => c.id === scelte[b.id]) ? scelte[b.id] : null;
      continue;
    }
    esito[b.id] = null;
    if (b.valuta !== 'EUR' || quanti(b) > 1) continue;
    const banca = ` ${pulisci(b.banca)} `.replace(' american express ', ' american express amex ');
    const omonimi = conti.filter((c) => { const n = pulisci(c.nome); return n.length >= 4 && (banca.includes(` ${n} `) || ` ${n} `.includes(banca.trim())); });
    const correnti = conti.filter((c) => c.tipo === 'conto');
    // Il conto corrente di solito non porta il nome della banca: se ce n'è uno solo, è lui.
    const candidati = omonimi.length ? omonimi : /revolut|american express|amex|paypal/.test(banca) ? [] : correnti;
    if (candidati.length === 1 && !presi.has(candidati[0].id)) { esito[b.id] = candidati[0].id; presi.add(candidati[0].id); }
  }
  return esito;
}

/**
 * Che cosa scrivere nel registro dopo una lettura.
 * @param {{conti: object[]}} rapporto la risposta del servizio
 * @param {object} registro
 * @param {string} oggi data ISO
 * @returns {{nuovi: object[], riconosciuti: object[], verso: object, nonPiuAddebito: object[], impostazioni: object|null}}
 *   nuovi = righe da aggiungere, già abbinate; riconosciuti = righe che c'erano già e ora sanno di venire dalla banca
 */
export function daBanca(rapporto, registro, oggi) {
  const memoria = (registro.impostazioni && registro.impostazioni.banca) || {};
  const verso = destinazioni(rapporto.conti, registro.conti, memoria.verso);
  // Una carta collegata direttamente si segue spesa per spesa: il suo addebito sul conto torna un giroconto.
  const dirette = new Set(rapporto.conti.filter((b) => b.aggiornato).map((b) => verso[b.id]));
  const nonPiuAddebito = registro.conti.filter((c) => c.addebito && dirette.has(c.id)).map(({ addebito, ...c }) => c);
  const conti = registro.conti.map((c) => nonPiuAddebito.find((x) => x.id === c.id) || c);
  const inizio = { ...memoria.dal };
  const note = new Set(registro.movimenti.map((m) => m.banca).filter(Boolean));
  const scartati = new Set(memoria.scartati || []);
  const letti = [];
  for (const b of rapporto.conti) {
    const conto = verso[b.id];
    if (!conto || !b.aggiornato) continue;
    // Si parte dal mese in cui il conto viene collegato: i mesi già chiusi a mano non si toccano.
    if (!inizio[b.id]) inizio[b.id] = `${oggi.slice(0, 7)}-01`;
    for (const m of b.movimenti) {
      if (m.data < inizio[b.id] || note.has(m.id) || scartati.has(m.id)) continue;
      letti.push({ id: `b-${m.id}`, banca: m.id, data: m.data, importo: m.importo, descrizione: m.descrizione, conto, origine: 'banca', ...(m.giroconto ? { giroconto: true } : {}) });
    }
  }
  const { soli, coppie } = accoppia(letti, registro.movimenti.filter((m) => !m.banca && !m.perCarta));
  const riconosciuti = coppie.map(({ nuovo, esistente }) => ({ ...esistente, banca: nuovo.banca }));
  const nuovi = abbina(soli, { ricorrenti: registro.ricorrenti, fatture: registro.fatture, conti, esistenti: registro.movimenti });
  const cambiato = JSON.stringify(inizio) !== JSON.stringify(memoria.dal || {});
  return { nuovi, riconosciuti, verso, nonPiuAddebito, impostazioni: cambiato ? { ...registro.impostazioni, banca: { ...memoria, dal: inizio } } : null };
}
