// Regole fiscali e previdenziali, per anno.
// Ogni valore che cambia di anno in anno vive qui, così aggiornarlo non tocca i calcoli.
// Fonti controllate a dicembre 2026; i valori segnati "daConfermare" vanno riletti
// sulle circolari dell'ente prima di fidarsi al centesimo.

/** Coefficienti di redditività del regime forfettario (L. 190/2014, allegato 4). */
export const COEFFICIENTI = [
  { id: 'professionali', coeff: 0.78, ateco: '64-66, 69-75, 85, 86-88', label: 'Attività professionali, scientifiche, tecniche, sanitarie, di istruzione, servizi finanziari e assicurativi' },
  { id: 'altre', coeff: 0.67, ateco: 'tutti gli altri codici', label: 'Altre attività economiche' },
  { id: 'costruzioni', coeff: 0.86, ateco: '41-43, 68', label: 'Costruzioni e attività immobiliari' },
  { id: 'intermediari', coeff: 0.62, ateco: '46.1', label: 'Intermediari del commercio' },
  { id: 'ambulanti-altri', coeff: 0.54, ateco: '47.82-47.89', label: 'Commercio ambulante di altri prodotti' },
  { id: 'commercio', coeff: 0.40, ateco: '45, 46.2-46.9, 47.1-47.7, 47.9', label: "Commercio all'ingrosso e al dettaglio" },
  { id: 'ambulanti-alimentari', coeff: 0.40, ateco: '47.81', label: 'Commercio ambulante di alimentari e bevande' },
  { id: 'alimentari', coeff: 0.40, ateco: '10-11', label: 'Industrie alimentari e delle bevande' },
  { id: 'alloggio-ristorazione', coeff: 0.40, ateco: '55-56', label: 'Servizi di alloggio e ristorazione' },
];

export function coefficiente(id) {
  const c = COEFFICIENTI.find((x) => x.id === id);
  if (!c) throw new Error(`Coefficiente sconosciuto: ${id}`);
  return c.coeff;
}

/** Imposta sostitutiva del forfettario. */
export const FORFETTARIO = {
  aliquote: [
    { id: 'startup', aliquota: 0.05, label: '5%, nuove attività nei primi cinque anni' },
    { id: 'ordinaria', aliquota: 0.15, label: '15%, aliquota ordinaria' },
  ],
  // Il 5% vale per cinque anni solari: quello di apertura della partita IVA conta come primo, anche se è solo un pezzo.
  anniStartup: 5,
  // Acconto con metodo storico: 100% dell'imposta dell'anno prima.
  accontoNonDovutoSotto: 51.65,
  accontoUnicaRataFinoA: 257.52,
  quoteAcconto: [0.5, 0.5],
  // giorno/mese ordinari; le proroghe annuali si registrano in PROROGHE.
  saldo: { giorno: 30, mese: 6 },
  primoAcconto: { giorno: 30, mese: 6 },
  secondoAcconto: { giorno: 30, mese: 11 },
  codiciTributo: { primoAcconto: '1790', secondoAcconto: '1791', saldo: '1792' },
};

/** Proroghe note del termine di giugno (saldo e primo acconto), per anno di versamento. */
export const PROROGHE = {
  2026: { giorno: 20, mese: 7, nota: 'Proroga per ISA e forfettari' },
};

/** Gestione Separata INPS, professionisti senza altra cassa. */
export const GESTIONE_SEPARATA = {
  label: 'Gestione Separata INPS',
  perAnno: {
    2024: { aliquota: 0.2607, aliquotaAltraCassa: 0.24, massimale: 119650 },
    2025: { aliquota: 0.2607, aliquotaAltraCassa: 0.24, massimale: 120607 },
    2026: { aliquota: 0.2607, aliquotaAltraCassa: 0.24, massimale: 122295 }, // circ. INPS 8/2026
  },
  // Acconto: 80% del contributo dell'anno prima, in due rate uguali.
  accontoQuota: 0.8,
  quoteAcconto: [0.5, 0.5],
};

/** ENPAP, cassa degli psicologi. I contributi dell'anno N si versano nell'anno N+1. */
export const ENPAP = {
  label: 'ENPAP',
  perAnno: {
    2025: { integrativo: 0.02, maternita: 130, minSoggettivo: 856, minIntegrativo: 66 },
    2026: { integrativo: 0.02, maternita: 130, minSoggettivo: 856, minIntegrativo: 66, daConfermare: ['maternita'] },
  },
  // Il soggettivo è il 10% del reddito netto; si può scegliere di più, a scatti di 2 punti.
  aliquoteSoggettivo: [0.10, 0.12, 0.14, 0.16, 0.18, 0.20, 0.22, 0.24, 0.26, 0.28, 0.30],
  // Riduzioni del minimo soggettivo.
  riduzioni: [
    { id: 'nessuna', minSoggettivo: null, label: 'Minimo pieno' },
    { id: 'ridotto50', minSoggettivo: 428, label: 'Minimo ridotto del 50%' },
    { id: 'nuovi-iscritti', minSoggettivo: 286, label: 'Ridotto a un terzo: primi tre anni di iscrizione' },
    { id: 'reddito-basso', minSoggettivo: 172, label: 'Reddito netto sotto 1.712 €' },
  ],
  // Il minimo ridotto a un terzo si può chiedere per l'anno di iscrizione e per i due successivi.
  anniMinimoRidotto: 3,
  acconto: { giorno: 1, mese: 3 },
  saldo: { giorno: 1, mese: 10 },
  // Acconto: 70% di soggettivo e integrativo dell'anno prima, più la maternità, mai sotto i minimi.
  // Per l'anno di iscrizione l'acconto non è dovuto: si versa tutto a saldo, il 1° ottobre dell'anno dopo.
  accontoQuota: 0.7,
};

export const CASSE = [
  { id: 'enpap', label: 'ENPAP (psicologi)' },
  { id: 'gestione-separata', label: 'Gestione Separata INPS' },
  { id: 'personalizzata', label: 'Altra cassa, con aliquote inserite a mano' },
  { id: 'nessuna', label: 'Nessun contributo da calcolare' },
];

/** Prende i parametri dell'anno, o quelli dell'ultimo anno noto se l'anno non è ancora in tabella. */
export function parametriAnno(tabella, anno) {
  if (tabella[anno]) return { ...tabella[anno], annoParametri: anno, stimato: false };
  const anni = Object.keys(tabella).map(Number).sort((a, b) => a - b);
  const precedenti = anni.filter((a) => a <= anno);
  const scelto = precedenti.length ? precedenti[precedenti.length - 1] : anni[0];
  return { ...tabella[scelto], annoParametri: scelto, stimato: true };
}
