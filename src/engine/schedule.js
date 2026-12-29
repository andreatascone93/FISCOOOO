// Scadenze: che cosa si paga, quando, e a quale anno di reddito si riferisce.

import { ENPAP, FORFETTARIO, GESTIONE_SEPARATA, PROROGHE } from './rules.js';
import { calcolaAnno, profiloAnno, storiaAnno } from './calc.js';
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
  const profilo = profiloAnno(dati.profili, anno, dati.impostazioni);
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
  const profilo = profiloAnno(dati.profili, anno, dati.impostazioni);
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

/**
 * Acconto ENPAP sui contributi dell'anno indicato: si versa il 1° marzo dell'anno dopo.
 * Per l'anno di iscrizione non è dovuto: quei contributi si versano tutti a saldo.
 */
export function accontoEnpap(anno, dati) {
  const c = contributi(calcolaAnno(anno, dati), 'enpap');
  if (!c) return null;
  const { inizioEnpap } = storiaAnno(dati.impostazioni, anno);
  if (inizioEnpap !== null && anno <= inizioEnpap) return null;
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
    .filter((v) => v.tipo === tipo && v.annoRif === annoRif && (cassa === undefined || (v.cassa || profiloAnno(dati.profili, annoRif, dati.impostazioni).cassa) === cassa))
    .sort((a, b) => a.data.localeCompare(b.data));
}

/** Abbina i versamenti registrati alle scadenze dello stesso tipo: ognuno a quella più vicina alla sua data. */
function abbinaPerData(righe, registrati) {
  const libere = [...righe];
  const coppie = new Map();
  for (const p of registrati) {
    if (!libere.length) break;
    let vicina = 0;
    for (let i = 1; i < libere.length; i += 1) {
      if (Math.abs(giorniTra(p.data, libere[i].data)) < Math.abs(giorniTra(p.data, libere[vicina].data))) vicina = i;
    }
    coppie.set(libere[vicina], p);
    libere.splice(vicina, 1);
  }
  return { coppie, libere };
}

/**
 * Gli acconti di un anno, visti da oggi: quali restano da versare e quanto contano in tutto nel saldo.
 * Un acconto in ritardo resta dovuto per conto suo finché non arriva il saldo; da quel giorno è il
 * saldo a chiederlo, e l'acconto non versato non conta più: così nessuna cifra si paga due volte.
 * Se i versamenti registrati coprono già tutti gli acconti previsti, non ne resta nessuno da versare.
 */
function contoAcconti(teorici, registrati, oggi, dataSaldo) {
  const versato = somma(registrati, (v) => v.importo);
  const coperti = versato >= somma(teorici, (r) => r.importo) - 0.005;
  const dovuti = dataSaldo > oggi && !coperti ? abbinaPerData(teorici, registrati).libere : [];
  return { dovuti, coperti, considerati: euro(versato + somma(dovuti, (r) => r.importo)) };
}

/** Giorno in cui si salda l'anno a cui una voce si riferisce. */
function dataDelSaldo(voce) {
  if (voce.cassa === 'enpap') return primoFeriale(data(voce.annoRif + 1, ENPAP.saldo.mese, ENPAP.saldo.giorno));
  return scadenzaGiugno(voce.annoRif + 1).data;
}

const NOMI_CASSA = { enpap: 'ENPAP', 'gestione-separata': 'Gestione Separata' };

/** Nome di un versamento registrato che non corrisponde a nessuna scadenza prevista. */
function etichettaVersamento(v, cassa) {
  if (v.tipo === 'imposta-saldo') return 'Saldo imposta sostitutiva';
  if (v.tipo === 'imposta-acconto') return 'Acconto imposta sostitutiva';
  const che = v.tipo === 'previdenza-acconto' ? 'Acconto' : 'Saldo';
  return NOMI_CASSA[cassa] ? `${che} ${NOMI_CASSA[cassa]}` : `${che} contributi`;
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
  const accontiPrec = contoAcconti(accontiImposta(P - 1, dati), versati(dati, 'imposta-acconto', P - 1), oggi, giugno.data);
  const saldoImposta = euro(precedente.imposta - accontiPrec.considerati);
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
    const acc = contoAcconti(accontiGestioneSeparata(P - 1, dati), versati(dati, 'previdenza-acconto', P - 1, 'gestione-separata'), oggi, giugno.data);
    const saldo = euro(gs.totale - acc.considerati);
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
    if (acconto && !assorbito) {
      // Il primo acconto della vita da iscritti arriva il secondo anno: meglio dirlo, perché l'anno prima non c'era.
      const primo = storiaAnno(dati.impostazioni, P - 1).annoEnpap === 2;
      voci.push(primo ? { ...acconto, nota: "Il primo acconto: per l'anno di iscrizione non era dovuto" } : acconto);
    }
    const ottobre = primoFeriale(data(P, ENPAP.saldo.mese, ENPAP.saldo.giorno));
    const acc = contoAcconti(acconto ? [acconto] : [], accontiRegistrati, oggi, ottobre);
    const saldo = euro(enpap.totale - acc.considerati);
    // Se l'acconto copre già tutto (capita con i minimi) non resta nessun saldo da mostrare.
    if (saldo !== 0 || saldiRegistrati.length) {
      voci.push({
        tipo: 'previdenza-saldo', cassa: 'enpap', annoRif: P - 1, etichetta: saldo < 0 ? 'Credito ENPAP' : 'Saldo ENPAP',
        data: ottobre, importo: saldo, credito: saldo < 0 && !saldiRegistrati.length,
        nota: acconto ? undefined : 'Anno di iscrizione: niente acconto, tutto a saldo',
      });
    }
  }

  // Cassa personalizzata: un solo versamento a saldo, alla scadenza di giugno.
  const altra = contributi(precedente, 'personalizzata');
  if (altra && altra.totale > 0) {
    voci.push({ tipo: 'previdenza-saldo', cassa: 'personalizzata', annoRif: P - 1, data: giugno.data, importo: altra.totale, etichetta: 'Contributi alla cassa' });
  }

  // Ogni versamento registrato chiude la scadenza dello stesso tipo più vicina alla sua data.
  const ordinate = voci.sort((a, b) => a.data.localeCompare(b.data));
  const chiaveDi = (v) => `${v.tipo}|${v.cassa || ''}|${v.annoRif}`;
  const gruppi = new Map();
  for (const v of ordinate) gruppi.set(chiaveDi(v), [...(gruppi.get(chiaveDi(v)) || []), v]);
  const pagamenti = new Map();
  const abbinati = new Set();
  const superati = new Set();
  for (const righe of gruppi.values()) {
    const registrati = versati(dati, righe[0].tipo, righe[0].annoRif, righe[0].cassa);
    const { coppie, libere } = abbinaPerData(righe, registrati);
    for (const [riga, p] of coppie) { pagamenti.set(riga, p); abbinati.add(p); }
    // Un acconto mai versato non è più una scadenza se gli altri versamenti lo coprono già,
    // o se è arrivato il saldo del suo anno: da lì in poi quella cifra la chiede il saldo.
    if (righe[0].tipo.endsWith('-acconto')) {
      const { coperti } = contoAcconti(righe, registrati, oggi, dataDelSaldo(righe[0]));
      for (const riga of libere) if (coperti || dataDelSaldo(riga) <= oggi) superati.add(riga);
    }
  }

  let prossimaTrovata = false;
  const previste = ordinate.filter((v) => !superati.has(v)).map((v) => {
    const pagamento = pagamenti.get(v);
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

  // Ciò che è stato versato senza una scadenza prevista a cui legarlo resta comunque scritto,
  // nell'anno in cui quella scadenza sarebbe caduta: così ogni versamento compare una volta sola.
  const cassaDi = (p) => (p.tipo.startsWith('previdenza') ? p.cassa || profiloAnno(dati.profili, p.annoRif, dati.impostazioni).cassa : undefined);
  const annoDiScadenza = (p) => (p.tipo === 'imposta-acconto' || (p.tipo === 'previdenza-acconto' && cassaDi(p) !== 'enpap') ? p.annoRif : p.annoRif + 1);
  const fuoriPiano = (dati.versamenti || [])
    .filter((p) => !abbinati.has(p) && annoDiScadenza(p) === P)
    .map((p) => {
      const cassa = cassaDi(p);
      return {
        tipo: p.tipo, cassa, annoRif: p.annoRif, etichetta: etichettaVersamento(p, cassa), data: p.data,
        annoVersamento: P, stato: 'pagata', importoPrevisto: null, importo: p.importo, pagataIl: p.data, versamento: p.id,
        giorniMancanti: giorniTra(oggi, p.data), fuoriPiano: true,
      };
    });
  return [...previste, ...fuoriPiano].sort((a, b) => a.data.localeCompare(b.data));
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
