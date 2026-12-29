// Calcolo di un anno fiscale in regime forfettario, secondo il principio di cassa:
// conta ciò che è stato incassato nell'anno e ciò che è stato versato nell'anno.

import { COEFFICIENTI, ENPAP, FORFETTARIO, GESTIONE_SEPARATA, coefficiente, parametriAnno } from './rules.js';
import { annoDi, euro, somma } from './util.js';

export const PROFILO_PREDEFINITO = {
  regime: 'forfettario',
  aliquota: 0.05,
  coefficiente: 'professionali',
  cassa: 'enpap',
  metodoAcconti: 'storico',
  enpap: { aliquotaSoggettivo: 0.10, riduzione: 'nessuna' },
  gestioneSeparata: { altraCassa: false },
  personalizzata: { aliquotaReddito: 0, aliquotaLordo: 0, fisso: 0, minimo: 0 },
  previsionale: {},
};

function annoValido(valore) {
  const n = Number(valore);
  return Number.isInteger(n) && n >= 1900 && n <= 2200 ? n : null;
}

/**
 * La storia di chi tiene il registro, vista da un anno: da quanto è aperta la partita IVA,
 * da quanto dura l'iscrizione all'ENPAP, e fino a quando valgono le agevolazioni che dipendono dal tempo.
 * @param {{inizioAttivita?: number, inizioEnpap?: number}} impostazioni
 */
export function storiaAnno(impostazioni, anno) {
  const inizioAttivita = annoValido(impostazioni && impostazioni.inizioAttivita);
  const inizioEnpap = annoValido(impostazioni && impostazioni.inizioEnpap);
  return {
    inizioAttivita,
    inizioEnpap,
    // Primo, secondo, terzo anno...; null se l'anno viene prima dell'inizio o l'inizio non è noto.
    annoAttivita: inizioAttivita !== null && anno >= inizioAttivita ? anno - inizioAttivita + 1 : null,
    annoEnpap: inizioEnpap !== null && anno >= inizioEnpap ? anno - inizioEnpap + 1 : null,
    startupFinoAl: inizioAttivita !== null ? inizioAttivita + FORFETTARIO.anniStartup - 1 : null,
    ridottoFinoAl: inizioEnpap !== null ? inizioEnpap + ENPAP.anniMinimoRidotto - 1 : null,
  };
}

/**
 * Profilo valido per un anno: quello dell'anno, o l'ultimo definito prima; per gli anni che vengono
 * prima di ogni scelta vale il primo profilo definito. Sotto a tutto stanno i valori predefiniti.
 *
 * Con la storia (anno di apertura, anno di iscrizione) le agevolazioni a tempo finiscono da sole:
 * una scelta fatta quando spettavano non si trascina negli anni in cui non spettano più.
 * Una scelta fatta apposta per un anno successivo, invece, resta com'è.
 */
export function profiloAnno(profili, anno, impostazioni) {
  const tutti = Object.keys(profili || {}).map(Number).sort((a, b) => a - b);
  const anni = tutti.filter((a) => a <= anno);
  const scelto = anni.length ? anni[anni.length - 1] : tutti[0];
  const base = scelto === undefined ? {} : profili[scelto];
  const profilo = {
    ...PROFILO_PREDEFINITO,
    ...base,
    enpap: { ...PROFILO_PREDEFINITO.enpap, ...base.enpap },
    gestioneSeparata: { ...PROFILO_PREDEFINITO.gestioneSeparata, ...base.gestioneSeparata },
    personalizzata: { ...PROFILO_PREDEFINITO.personalizzata, ...base.personalizzata },
    previsionale: { ...base.previsionale },
  };
  const storia = storiaAnno(impostazioni, anno);
  // Anno in cui la scelta è stata fatta: se non c'è nessuna scelta, vale come fatta all'inizio.
  const decisoNel = anni.length ? scelto : -Infinity;
  const scaduta = (finoAl) => finoAl !== null && anno > finoAl && decisoNel <= finoAl;
  const automatico = {};
  if (profilo.aliquota === 0.05 && scaduta(storia.startupFinoAl)) {
    profilo.aliquota = 0.15;
    automatico.aliquota = true;
  }
  if (profilo.enpap.riduzione === 'nuovi-iscritti' && scaduta(storia.ridottoFinoAl)) {
    profilo.enpap.riduzione = 'nessuna';
    automatico.riduzione = true;
  }
  if (automatico.aliquota || automatico.riduzione) profilo.automatico = automatico;
  return profilo;
}

function controllaRegime(profilo) {
  if (profilo.regime !== 'forfettario') {
    throw new Error(`Regime "${profilo.regime}" non ancora calcolato: per ora c'è solo il forfettario.`);
  }
}

/**
 * Primo anno di attività: il più vecchio tra l'anno di apertura dichiarato, i profili scelti, le fatture e i versamenti.
 * Prima di quell'anno non c'è niente da calcolare, nemmeno i contributi minimi.
 */
export function primoAnnoAttivo(dati) {
  const anni = [
    storiaAnno(dati.impostazioni, 0).inizioAttivita,
    ...Object.keys(dati.profili || {}).map(Number),
    ...(dati.fatture || []).map((f) => f.incassata || f.emessa).filter(Boolean).map(annoDi),
    ...(dati.versamenti || []).map((v) => v.annoRif),
  ].filter((a) => Number.isFinite(a));
  return anni.length ? Math.min(...anni) : Infinity;
}

/** Fatture incassate nell'anno. Una fattura senza data di incasso non è ancora reddito. */
export function incassiAnno(fatture, anno) {
  return fatture.filter((f) => f.incassata && annoDi(f.incassata) === anno);
}

function contributiEnpap(anno, profilo, lordo, redditoNetto) {
  const p = parametriAnno(ENPAP.perAnno, anno);
  const riduzione = ENPAP.riduzioni.find((r) => r.id === profilo.enpap.riduzione) || ENPAP.riduzioni[0];
  const minSoggettivo = riduzione.minSoggettivo ?? p.minSoggettivo;
  const soggettivo = Math.max(redditoNetto * profilo.enpap.aliquotaSoggettivo, minSoggettivo);
  const integrativo = Math.max(lordo * p.integrativo, p.minIntegrativo);
  return {
    cassa: 'enpap',
    soggettivo: euro(soggettivo),
    integrativo: euro(integrativo),
    maternita: p.maternita,
    totale: euro(soggettivo + integrativo + p.maternita),
    minimo: euro(minSoggettivo + p.minIntegrativo + p.maternita),
    stimato: p.stimato,
  };
}

function contributiGestioneSeparata(anno, profilo, redditoNetto) {
  const p = parametriAnno(GESTIONE_SEPARATA.perAnno, anno);
  const aliquota = profilo.gestioneSeparata.altraCassa ? p.aliquotaAltraCassa : p.aliquota;
  const base = Math.min(redditoNetto, p.massimale);
  return { cassa: 'gestione-separata', aliquota, base: euro(base), totale: euro(base * aliquota), stimato: p.stimato };
}

function contributiPersonalizzata(profilo, lordo, redditoNetto) {
  const c = profilo.personalizzata;
  const calcolato = redditoNetto * c.aliquotaReddito + lordo * c.aliquotaLordo + c.fisso;
  return { cassa: 'personalizzata', totale: euro(Math.max(calcolato, c.minimo)), stimato: false };
}

/**
 * Calcola un anno fiscale.
 * @param {number} anno
 * @param {{profili: object, fatture: object[], versamenti: object[]}} dati
 */
export function calcolaAnno(anno, dati) {
  const profilo = profiloAnno(dati.profili, anno, dati.impostazioni);
  controllaRegime(profilo);
  const incassi = incassiAnno(dati.fatture || [], anno);
  const versamenti = dati.versamenti || [];

  // Ogni fattura può avere coefficiente e cassa propri: serve negli anni in cui cambiano a metà.
  const gruppi = new Map();
  for (const f of incassi) {
    const cassa = f.cassa || profilo.cassa;
    const coeffId = f.coefficiente || profilo.coefficiente;
    const g = gruppi.get(cassa) || { lordo: 0, redditoNetto: 0 };
    g.lordo += f.importo;
    g.redditoNetto += f.importo * coefficiente(coeffId);
    gruppi.set(cassa, g);
  }
  // Un anno di attività senza incassi deve comunque i contributi minimi; un anno prima dell'inizio no.
  if (!gruppi.size && anno >= primoAnnoAttivo(dati)) gruppi.set(profilo.cassa, { lordo: 0, redditoNetto: 0 });

  const lordo = somma(incassi, (f) => f.importo);
  const redditoNetto = somma([...gruppi.values()], (g) => g.redditoNetto);

  const previdenza = [];
  for (const [cassa, g] of gruppi) {
    if (cassa === 'enpap') previdenza.push(contributiEnpap(anno, profilo, g.lordo, g.redditoNetto));
    else if (cassa === 'gestione-separata') previdenza.push(contributiGestioneSeparata(anno, profilo, g.redditoNetto));
    else if (cassa === 'personalizzata') previdenza.push(contributiPersonalizzata(profilo, g.lordo, g.redditoNetto));
    else if (cassa !== 'nessuna') throw new Error(`Cassa sconosciuta: ${cassa}`);
  }
  const previdenzaDovuta = euro(somma(previdenza, (c) => c.totale));

  const versatiNellAnno = versamenti.filter((v) => annoDi(v.data) === anno);
  const eDeducibile = (v) => v.deducibile ?? v.tipo.startsWith('previdenza');
  const previdenzaDedotta = euro(somma(versatiNellAnno.filter(eDeducibile), (v) => v.importo));
  const imponibile = Math.max(0, redditoNetto - previdenzaDedotta);
  const imposta = euro(imponibile * profilo.aliquota);

  const perQuestAnno = versamenti.filter((v) => v.annoRif === anno);
  const accontiImpostaVersati = euro(somma(perQuestAnno.filter((v) => v.tipo === 'imposta-acconto'), (v) => v.importo));
  const previdenzaVersata = euro(somma(perQuestAnno.filter((v) => v.tipo.startsWith('previdenza')), (v) => v.importo));
  // Un versamento può essere coperto in parte da un credito: "compensato" è la parte che non esce dal conto.
  const versatoNellAnno = euro(somma(versatiNellAnno, (v) => v.importo - (v.compensato || 0)));
  const totaleDovuto = euro(imposta + previdenzaDovuta);

  return {
    anno,
    profilo,
    numeroFatture: incassi.length,
    lordo: euro(lordo),
    redditoNetto: euro(redditoNetto),
    previdenzaDedotta,
    imponibile: euro(imponibile),
    aliquota: profilo.aliquota,
    imposta,
    accontiImpostaVersati,
    saldoImposta: euro(imposta - accontiImpostaVersati),
    previdenza,
    previdenzaDovuta,
    previdenzaVersata,
    totaleDovuto,
    restaDaVersare: euro(totaleDovuto - accontiImpostaVersati - previdenzaVersata),
    netto: euro(lordo - totaleDovuto),
    // "Cassa": l'incassato dell'anno meno tutto ciò che nell'anno è uscito verso fisco e previdenza.
    cassa: euro(lordo - versatoNellAnno),
    versatoNellAnno,
  };
}

/**
 * Quanto mettere da parte su 100 € in più incassati oggi, con il profilo dell'anno.
 * È la differenza tra il dovuto con e senza quei 100 €, quindi tiene conto di minimi e massimali.
 */
export function quotaPer100(anno, dati, opzioni = {}) {
  const profilo = profiloAnno(dati.profili, anno, dati.impostazioni);
  const prima = calcolaAnno(anno, dati).totaleDovuto;
  const finta = { importo: 100, incassata: `${anno}-12-31`, cassa: opzioni.cassa || profilo.cassa, coefficiente: opzioni.coefficiente || profilo.coefficiente };
  const dopo = calcolaAnno(anno, { ...dati, fatture: [...(dati.fatture || []), finta] }).totaleDovuto;
  return euro(dopo - prima);
}

/** Quota teorica, senza minimi: utile quando l'anno è appena cominciato e i minimi falsano il conto. */
export function quotaTeoricaPer100(profilo) {
  const coeff = coefficiente(profilo.coefficiente);
  let previdenza = 0;
  if (profilo.cassa === 'enpap') previdenza = coeff * profilo.enpap.aliquotaSoggettivo + 0.02;
  if (profilo.cassa === 'gestione-separata') previdenza = coeff * (profilo.gestioneSeparata.altraCassa ? 0.24 : 0.2607);
  if (profilo.cassa === 'personalizzata') previdenza = coeff * profilo.personalizzata.aliquotaReddito + profilo.personalizzata.aliquotaLordo;
  return euro(100 * (coeff * profilo.aliquota + previdenza));
}

export { COEFFICIENTI };
