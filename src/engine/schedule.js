// Scadenze: che cosa si paga, quando, e a quale anno di reddito si riferisce.

import { ENPAP, FORFETTARIO, GESTIONE_SEPARATA, PROROGHE } from './rules.js';
import { calcolaAnno, profiloAnno } from './calc.js';
import { data, euro, giorniTra, primoFeriale, somma } from './util.js';

function scadenzaGiugno(anno) {
  const p = PROROGHE[anno];
  const base = p ? data(anno, p.mese, p.giorno) : data(anno, FORFETTARIO.saldo.mese, FORFETTARIO.saldo.giorno);
  return { data: primoFeriale(base), nota: p ? p.nota : undefined };
}

function scadenzaNovembre(anno) {
  return primoFeriale(data(anno, FORFETTARIO.secondoAcconto.mese, FORFETTARIO.secondoAcconto.giorno));
}

function contributi(calcolo, cassa) {
  return calcolo.previdenza.find((c) => c.cassa === cassa);
}

/** Rate di acconto dell'imposta sostitutiva per l'anno indicato (si versano nello stesso anno). */
export function accontiImposta(anno, dati) {
  const profilo = profiloAnno(dati.profili, anno);
  const metodo = profilo.metodoAcconti;
  const base = metodo === 'previsionale'
    ? profilo.previsionale.imposta ?? calcolaAnno(anno, dati).imposta
    : calcolaAnno(anno - 1, dati).imposta;
  const comune = { tipo: 'imposta-acconto', annoRif: anno, metodo, etichetta: 'Acconto imposta sostitutiva' };
  if (base < FORFETTARIO.accontoNonDovutoSotto) return [];
  if (base <= FORFETTARIO.accontoUnicaRataFinoA) {
    return [{ ...comune, data: scadenzaNovembre(anno), importo: euro(base), rata: 'unica', codiceTributo: FORFETTARIO.codiciTributo.secondoAcconto }];
  }
  const giugno = scadenzaGiugno(anno);
  const prima = euro(base * FORFETTARIO.quoteAcconto[0]);
  return [
    { ...comune, etichetta: 'I acconto imposta sostitutiva', data: giugno.data, nota: giugno.nota, importo: prima, rata: 1, codiceTributo: FORFETTARIO.codiciTributo.primoAcconto },
    { ...comune, etichetta: 'II acconto imposta sostitutiva', data: scadenzaNovembre(anno), importo: euro(base - prima), rata: 2, codiceTributo: FORFETTARIO.codiciTributo.secondoAcconto },
  ];
}

/** Rate di acconto della Gestione Separata per l'anno indicato. */
export function accontiGestioneSeparata(anno, dati) {
  const profilo = profiloAnno(dati.profili, anno);
  if (profilo.cassa !== 'gestione-separata') return [];
  const riferimento = profilo.metodoAcconti === 'previsionale' ? calcolaAnno(anno, dati) : calcolaAnno(anno - 1, dati);
  const c = contributi(riferimento, 'gestione-separata');
  const base = profilo.previsionale.gestioneSeparata ?? (c ? c.totale * GESTIONE_SEPARATA.accontoQuota : 0);
  if (base <= 0) return [];
  const giugno = scadenzaGiugno(anno);
  const prima = euro(base * GESTIONE_SEPARATA.quoteAcconto[0]);
  const comune = { tipo: 'previdenza-acconto', cassa: 'gestione-separata', annoRif: anno, metodo: profilo.metodoAcconti };
  return [
    { ...comune, etichetta: 'I acconto Gestione Separata', data: giugno.data, nota: giugno.nota, importo: prima, rata: 1 },
    { ...comune, etichetta: 'II acconto Gestione Separata', data: scadenzaNovembre(anno), importo: euro(base - prima), rata: 2 },
  ];
}

/** Acconto ENPAP sui contributi dell'anno indicato: si versa il 1° marzo dell'anno dopo. */
export function accontoEnpap(anno, dati) {
  const c = contributi(calcolaAnno(anno, dati), 'enpap');
  if (!c) return null;
  const prima = contributi(calcolaAnno(anno - 1, dati), 'enpap');
  const storico = prima ? (prima.soggettivo + prima.integrativo) * ENPAP.accontoQuota + c.maternita : 0;
  const importo = euro(Math.min(c.totale, Math.max(c.minimo, storico)));
  return {
    tipo: 'previdenza-acconto', cassa: 'enpap', annoRif: anno, etichetta: 'Acconto ENPAP',
    data: primoFeriale(data(anno + 1, ENPAP.acconto.mese, ENPAP.acconto.giorno)), importo,
  };
}

function versati(dati, tipo, annoRif, cassa) {
  return (dati.versamenti || [])
    .filter((v) => v.tipo === tipo && v.annoRif === annoRif && (cassa === undefined || (v.cassa || profiloAnno(dati.profili, annoRif).cassa) === cassa))
    .sort((a, b) => a.data.localeCompare(b.data));
}

/** Acconti da considerare nel saldo: quelli registrati, più quelli teorici non ancora scaduti. */
function accontiConsiderati(teorici, registrati, oggi) {
  const ancoraDaVersare = teorici.slice(registrati.length).filter((r) => r.data > oggi);
  return euro(somma(registrati, (v) => v.importo) + somma(ancoraDaVersare, (r) => r.importo));
}

/**
 * Tutte le scadenze che cadono in un anno solare.
 * @param {number} annoVersamento anno in cui si paga
 * @param {object} dati profili, fatture, versamenti
 * @param {string} oggi data ISO, per distinguere il passato dal futuro
 */
export function scadenze(annoVersamento, dati, oggi) {
  const P = annoVersamento;
  const voci = [];
  const precedente = calcolaAnno(P - 1, dati);
  const giugno = scadenzaGiugno(P);

  // Imposta sostitutiva: saldo dell'anno prima, acconti dell'anno in corso.
  const accontiPrec = accontiConsiderati(accontiImposta(P - 1, dati), versati(dati, 'imposta-acconto', P - 1), oggi);
  const saldoImposta = euro(precedente.imposta - accontiPrec);
  if (saldoImposta !== 0) {
    voci.push({
      tipo: 'imposta-saldo', annoRif: P - 1, data: giugno.data, nota: giugno.nota, importo: saldoImposta,
      etichetta: saldoImposta > 0 ? 'Saldo imposta sostitutiva' : 'Credito imposta sostitutiva',
      credito: saldoImposta < 0, codiceTributo: FORFETTARIO.codiciTributo.saldo,
    });
  }
  voci.push(...accontiImposta(P, dati));

  // Gestione Separata: saldo dell'anno prima, acconti dell'anno in corso.
  const gs = contributi(precedente, 'gestione-separata');
  if (gs && gs.totale > 0) {
    const acc = accontiConsiderati(accontiGestioneSeparata(P - 1, dati), versati(dati, 'previdenza-acconto', P - 1, 'gestione-separata'), oggi);
    const saldo = euro(gs.totale - acc);
    if (saldo !== 0) {
      voci.push({
        tipo: 'previdenza-saldo', cassa: 'gestione-separata', annoRif: P - 1, data: giugno.data, nota: giugno.nota, importo: saldo,
        etichetta: saldo > 0 ? 'Saldo Gestione Separata' : 'Credito Gestione Separata', credito: saldo < 0,
      });
    }
  }
  voci.push(...accontiGestioneSeparata(P, dati));

  // ENPAP: acconto e saldo dei contributi dell'anno prima.
  const enpap = contributi(precedente, 'enpap');
  if (enpap) {
    const acconto = accontoEnpap(P - 1, dati);
    const accontiRegistrati = versati(dati, 'previdenza-acconto', P - 1, 'enpap');
    const saldiRegistrati = versati(dati, 'previdenza-saldo', P - 1, 'enpap');
    const giaVersato = somma([...accontiRegistrati, ...saldiRegistrati], (v) => v.importo);
    // Se il dovuto dell'anno risulta già tutto versato, un acconto mai registrato non è più un debito.
    const assorbito = !accontiRegistrati.length && giaVersato >= enpap.totale - 0.005;
    if (!assorbito) voci.push(acconto);
    const acc = accontiConsiderati([acconto], accontiRegistrati, oggi);
    const saldo = euro(enpap.totale - acc);
    // Se l'acconto copre già tutto (capita con i minimi) non resta nessun saldo da mostrare.
    if (saldo !== 0 || saldiRegistrati.length) {
      voci.push({
        tipo: 'previdenza-saldo', cassa: 'enpap', annoRif: P - 1, etichetta: saldo < 0 ? 'Credito ENPAP' : 'Saldo ENPAP',
        data: primoFeriale(data(P, ENPAP.saldo.mese, ENPAP.saldo.giorno)), importo: saldo, credito: saldo < 0 && !saldiRegistrati.length,
      });
    }
  }

  // Cassa personalizzata: un solo versamento a saldo, alla scadenza di giugno.
  const altra = contributi(precedente, 'personalizzata');
  if (altra && altra.totale > 0) {
    voci.push({ tipo: 'previdenza-saldo', cassa: 'personalizzata', annoRif: P - 1, data: giugno.data, importo: altra.totale, etichetta: 'Contributi alla cassa' });
  }

  // Stato: un versamento registrato chiude la scadenza corrispondente, nell'ordine.
  const usati = new Map();
  const ordinate = voci.sort((a, b) => a.data.localeCompare(b.data));
  let prossimaTrovata = false;
  return ordinate.map((v) => {
    const chiave = `${v.tipo}|${v.cassa || ''}|${v.annoRif}`;
    const registrati = versati(dati, v.tipo, v.annoRif, v.cassa);
    const n = usati.get(chiave) || 0;
    usati.set(chiave, n + 1);
    const pagamento = registrati[n];
    let stato;
    if (pagamento) stato = 'pagata';
    else if (v.credito) stato = 'credito';
    else if (v.data < oggi) stato = 'scaduta';
    else if (!prossimaTrovata) { stato = 'prossima'; prossimaTrovata = true; }
    else stato = 'futura';
    return {
      ...v,
      annoVersamento: P,
      stato,
      importoPrevisto: v.importo,
      importo: pagamento ? pagamento.importo : v.importo,
      pagataIl: pagamento ? pagamento.data : undefined,
      versamento: pagamento ? pagamento.id : undefined,
      giorniMancanti: giorniTra(oggi, v.data),
    };
  });
}

/** Totale ancora da pagare tra le scadenze date (i crediti lo riducono). */
export function totaleDaPagare(voci) {
  return euro(somma(voci.filter((v) => v.stato !== 'pagata'), (v) => v.importo));
}

/**
 * Quanto bisogna avere da parte oggi: tutto ciò che resta da versare sui redditi
 * già incassati fino all'anno in corso, più gli acconti in arrivo entro l'orizzonte.
 */
export function daAccantonare(dati, oggi) {
  const anno = Number(oggi.slice(0, 4));
  const corrente = calcolaAnno(anno, dati);
  const quest = scadenze(anno, dati, oggi).filter((v) => v.stato !== 'pagata' && v.data >= oggi);
  const prossimo = scadenze(anno + 1, dati, oggi).filter((v) => v.stato !== 'pagata');
  return {
    suRedditiAnno: corrente.restaDaVersare,
    scadenzeAnnoInCorso: euro(somma(quest, (v) => v.importo)),
    scadenzeAnnoProssimo: euro(somma(prossimo, (v) => v.importo)),
    totale: euro(somma(quest, (v) => v.importo) + somma(prossimo, (v) => v.importo)),
  };
}
