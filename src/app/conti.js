// Dal registro alle cifre che le pagine mostrano. Qui non si disegna niente: si chiede al motore.

import {
  calcolaAnno, cassaMese, coefficiente, eDebito, guadagniMedi, guadagniPropri, inCorso, margineMese, pesoMensile, pianoFinanziamento, pressioneDebiti, previsioneDelMese, profiloAnno,
  quotaDaRendere, quotaTeoricaPer100, regaliAnno, saldoConto, scadenze, spesePerConto, storiaAnno, totaleDaPagare, euro, somma,
} from '../engine/index.js';

/** Quota da accantonare per una fattura, con le regole dell'anno in cui è (o sarà) incassata. */
export function quotaFattura(registro, fattura) {
  const quando = fattura.incassata || fattura.emessa;
  if (!quando) return 0;
  const profilo = profiloAnno(registro.profili, Number(quando.slice(0, 4)), registro.impostazioni);
  if (profilo.regime !== 'forfettario') return 0;
  const proprio = { ...profilo, cassa: fattura.cassa || profilo.cassa, coefficiente: fattura.coefficiente || profilo.coefficiente };
  return euro((fattura.importo * quotaTeoricaPer100(proprio)) / 100);
}

/**
 * Quanto ci si aspetta di incassare dal lavoro in un mese intero, lordo: { importo, origine }, o null se non si sa.
 * importo comprende ciò che è già entrato (fotografia.totaleLavoro) e ciò che deve ancora arrivare.
 * È l'unico punto in cui il margine di spesa legge un'entrata attesa. Se il gestionale ha mandato i conteggi
 * valgono quelli (origine 'conteggi', con daRendere: la parte che va restituita allo studio); altrimenti la media
 * dei guadagni degli ultimi mesi (origine 'media'). Per un mese ancora senza incassi anche la media porta la sua
 * parte da rendere, stimata con la quota che i conteggi noti mostrano.
 * @param {object} registro
 * @param {{anno: number, mese: number, totaleLavoro: number}} fotografia il mese, da cassaMese
 * @param {{lordo: number} | null} media da guadagniMedi
 */
export function incassoAtteso(registro, fotografia, media) {
  const chiave = `${fotografia.anno}-${String(fotografia.mese).padStart(2, '0')}`;
  const p = previsioneDelMese(registro, chiave);
  if (p && p.conteggio > 0) {
    // Oltre a ciò che è da fatturare, le fatture recenti già emesse e non ancora incassate: si aspettano nel mese in corso.
    const emesse = (registro.fatture || []).filter((f) => !f.incassata && f.emessa && f.emessa.slice(0, 7) >= p.di && f.emessa.slice(0, 7) <= chiave);
    const importo = euro((fotografia.totaleLavoro || 0) + p.manca + somma(emesse, (f) => f.importo));
    // Se una spesa del mese ha proprio quella cifra, allo studio è già stata resa.
    const reso = (fotografia.altreUscite || []).some((u) => Math.abs(Math.abs(u.importo) - p.daRendere) < 0.005);
    return { importo, origine: 'conteggi', daRendere: p.daRendere > 0 && !reso ? p.daRendere : 0 };
  }
  if (!media || !(media.lordo > 0)) return null;
  const quota = (fotografia.totaleLavoro || 0) > 0 ? 0 : quotaDaRendere(registro) || 0;
  return { importo: media.lordo, origine: 'media', ...(quota > 0 ? { daRendere: euro(media.lordo * quota) } : {}) };
}

/** Euro da accantonare ogni 100 incassati con le regole di un anno; 0 se quell'anno non si sa calcolare. */
function quotaDellAnno(registro, anno) {
  try { return quotaTeoricaPer100(profiloAnno(registro.profili, anno, registro.impostazioni)); } catch (errore) { return 0; }
}

function annoDelMese(indice) {
  return [Math.floor(indice / 12), (indice % 12) + 1];
}

/**
 * Tutto ciò che serve alle pagine.
 * @param {object} registro profili, fatture, versamenti, ricorrenti, movimenti, conti
 * @param {{anno: number, mese: {anno: number, mese: number}}} vista che cosa si sta guardando
 * @param {string} oggi data ISO
 */
export function leggi(registro, vista, oggi) {
  const { anno } = vista;
  const profilo = profiloAnno(registro.profili, anno, registro.impostazioni);
  const esito = { anno, oggi, profilo, errore: null, storia: storiaAnno(registro.impostazioni, anno) };
  try {
    const calcolo = calcolaAnno(anno, registro);
    const delAnno = scadenze(anno, registro, oggi);
    // Una sola scadenza "incombe": se l'anno guardato ne ha già una, quella dell'anno dopo attende come le altre.
    const giaIncombe = delAnno.some((v) => v.stato === 'prossima');
    const delProssimo = scadenze(anno + 1, registro, oggi).map((v) => (giaIncombe && v.stato === 'prossima' ? { ...v, stato: 'futura' } : v));
    const versato = euro(calcolo.accontiImpostaVersati + calcolo.previdenzaVersata);
    const coefficienti = new Set(registro.fatture.filter((f) => f.incassata && Number(f.incassata.slice(0, 4)) === anno).map((f) => f.coefficiente || profilo.coefficiente));
    Object.assign(esito, {
      calcolo,
      versato,
      frazioneVersata: calcolo.totaleDovuto > 0 ? Math.min(1, versato / calcolo.totaleDovuto) : 0,
      quota: quotaTeoricaPer100(profilo),
      coefficiente: coefficienti.size > 1 ? null : coefficiente([...coefficienti][0] || profilo.coefficiente),
      scadenze: [...delAnno, ...delProssimo],
      daPagareAnno: totaleDaPagare(delAnno.filter((v) => v.stato !== 'credito')),
      daPagareProssimo: totaleDaPagare(delProssimo),
    });
  } catch (errore) {
    esito.errore = errore.message;
  }

  const scadenzeDi = (() => {
    const fatte = new Map();
    return (a) => {
      if (!fatte.has(a)) {
        try { fatte.set(a, scadenze(a, registro, oggi)); } catch (errore) { fatte.set(a, []); }
      }
      return fatte.get(a);
    };
  })();
  const fotografia = (a, m) => cassaMese(a, m, { ...registro, scadenze: scadenzeDi(a), quota: (f) => quotaFattura(registro, f) });

  const { anno: am, mese: mm } = vista.mese;
  esito.cassa = fotografia(am, mm);
  esito.spese = spesePerConto(esito.cassa);
  esito.prossimiMesi = [1, 2, 3, 4, 5, 6].map((k) => fotografia(...annoDelMese(am * 12 + (mm - 1) + k)));
  esito.movimentiDelMese = registro.movimenti
    .filter((m) => m.data.slice(0, 7) === `${am}-${String(mm).padStart(2, '0')}`)
    .sort((a, b) => b.data.localeCompare(a.data));

  // I guadagni medi, e ciò che ne discende: il margine di spesa del mese e la pressione delle rate.
  esito.media = guadagniMedi(registro.fatture, oggi, { quota: (f) => quotaFattura(registro, f) });
  const atteso = incassoAtteso(registro, esito.cassa, esito.media);
  esito.margine = margineMese(esito.cassa, { oggi, atteso: atteso ? atteso.importo : null, origine: atteso ? atteso.origine : null, daRendere: (atteso && atteso.daRendere) || 0, quotaPer100: quotaDellAnno(registro, am) });
  // Per i mesi che devono ancora venire il margine si stima: con gli incassi già registrati o, dove mancano, con quelli attesi.
  esito.prossimiMesi = esito.prossimiMesi.map((f) => {
    const previsto = incassoAtteso(registro, f, esito.media);
    return { ...f, margine: margineMese(f, { oggi, atteso: previsto ? previsto.importo : null, origine: previsto ? previsto.origine : null, daRendere: (previsto && previsto.daRendere) || 0, quotaPer100: quotaDellAnno(registro, f.anno) }) };
  });
  esito.previsione = previsioneDelMese(registro, `${am}-${String(mm).padStart(2, '0')}`);
  // La pressione si misura su ciò che resta davvero: tolta la parte che, secondo i conteggi, torna allo studio.
  esito.guadagni = guadagniPropri(esito.media, quotaDaRendere(registro));
  esito.catene = catene(registro, oggi, esito.guadagni);

  // Il contante: quanto c'è in tasca. I regali dell'anno del mese che si guarda: fuori dal conto del fisco.
  esito.saldi = Object.fromEntries(registro.conti.filter((c) => c.tipo === 'contante').map((c) => [c.id, saldoConto(c, registro)]));
  esito.regali = regaliAnno(registro.movimenti, am);

  esito.fatture = registro.fatture
    .filter((f) => [f.emessa, f.incassata].some((d) => d && Number(d.slice(0, 4)) === anno))
    .map((f) => ({ ...f, quota: quotaFattura(registro, f) }))
    .sort((a, b) => String(b.emessa || b.incassata).localeCompare(String(a.emessa || a.incassata)) || String(b.numero).localeCompare(String(a.numero), 'it', { numeric: true }));
  esito.totaleFatture = euro(somma(esito.fatture, (f) => f.importo));
  esito.inAttesa = esito.fatture.filter((f) => !f.incassata).length;
  return esito;
}

/**
 * I finanziamenti, con il punto a cui sono oggi: prima quelli in corso (dal più vicino alla fine), poi quelli estinti.
 * In cima il peso complessivo: quanto resta da restituire, quanto esce ogni mese, quando finisce l'ultimo.
 * Contano anche le rate rimaste tra gli eventi ricorrenti semplici, senza un piano: non si sa quando finiscono,
 * ma ogni mese escono lo stesso, e la pressione sui guadagni medi le deve vedere.
 */
export function catene(registro, oggi, media = null) {
  const voci = registro.ricorrenti
    .filter((e) => e.tipo === 'finanziamento' && e.rate)
    .map((e) => ({ id: e.id, etichetta: e.etichetta, conto: e.conto, giorno: e.giorno || 1, ...pianoFinanziamento(e, oggi) }))
    .sort((a, b) => Number(a.concluso) - Number(b.concluso) || String(a.ultimaRata).localeCompare(String(b.ultimaRata)));
  const aperte = voci.filter((f) => !f.concluso);
  const avviate = aperte.filter((f) => f.iniziato || f.primaRata <= oggi.slice(0, 7));
  const anno = Number(oggi.slice(0, 4));
  const mese = Number(oggi.slice(5, 7));
  const senzaPiano = registro.ricorrenti
    .filter((e) => !(e.tipo === 'finanziamento' && e.rate) && eDebito(e) && inCorso(e, anno, mese))
    .map((e) => ({ id: e.id, etichetta: e.etichetta, conto: e.conto, giorno: e.giorno || 1, rata: pesoMensile(e), ogniMesi: e.ogniMesi || 1 }));
  const alMese = euro(somma(avviate, (f) => f.rata));
  const alMeseTutto = euro(alMese + somma(senzaPiano, (e) => e.rata));
  return {
    voci,
    senzaPiano,
    aperte: aperte.length,
    residuo: euro(somma(aperte, (f) => f.residuo)),
    alMese,
    alMeseTutto,
    costo: euro(somma(voci.filter((f) => f.costo !== null), (f) => f.costo)),
    liberoDal: aperte.length ? aperte.map((f) => f.ultimaRata).sort().pop() : null,
    pressione: pressioneDebiti(alMeseTutto, media),
  };
}

/** Com'è il polso della cassa: una parola e una classe per il tracciato. */
export function polso(fotografia) {
  const { sopravvive, totaleEntrate } = fotografia;
  if (totaleEntrate === 0 && sopravvive === 0) return { parola: 'in attesa del primo battito', classe: 'fermo' };
  if (sopravvive < 0) return { parola: 'assente: il mese è in rosso', classe: 'fermo' };
  if (sopravvive < totaleEntrate * 0.15) return { parola: "debole, ma c'è", classe: '' };
  if (sopravvive < totaleEntrate * 0.4) return { parola: 'regolare', classe: '' };
  return { parola: 'forte', classe: 'forte' };
}
