// Scrivere cifre e date all'italiana, e leggere ciò che viene digitato nei campi.

import { leggiImporto } from '../engine/index.js';

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

const SOSTITUZIONI = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Rende innocuo un testo prima di metterlo nell'HTML. */
export function esc(testo) {
  return String(testo ?? '').replace(/[&<>"']/g, (c) => SOSTITUZIONI[c]);
}

/** 1234.5 diventa "1.234,50". */
export function soldi(n) {
  const [interi, decimali] = Math.abs(Number(n) || 0).toFixed(2).split('.');
  return `${n < 0 ? '−' : ''}${interi.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decimali}`;
}

/** Percentuale senza decimali inutili: 0.78 diventa "78", 0.2607 "26,07". */
export function percento(frazione) {
  return String(Math.round(frazione * 10000) / 100).replace('.', ',');
}

/** "2026-08-05" diventa "5 ago 2026". */
export function dataBreve(iso) {
  if (!iso) return '';
  const [a, m, g] = iso.split('-').map(Number);
  return `${g} ${MESI_BREVI[m - 1]} ${a}`;
}

export function nomeMese(anno, mese) {
  return `${MESI[mese - 1]} ${anno}`;
}

/** La data di oggi secondo l'orologio di chi guarda, non quello di Greenwich. */
export function oggiIso(adesso = new Date()) {
  return `${adesso.getFullYear()}-${String(adesso.getMonth() + 1).padStart(2, '0')}-${String(adesso.getDate()).padStart(2, '0')}`;
}

/** Numero digitato in un campo: accetta sia "1.234,56" sia "1234.56". null se non è un numero. */
export function numeroDaCampo(testo) {
  return leggiImporto(testo);
}

/** Identificativo nuovo, fatto solo di caratteri ammessi nei percorsi dell'archivio. */
export function idNuovo() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function plurale(n, uno, molti) {
  return `${n} ${n === 1 ? uno : molti}`;
}
