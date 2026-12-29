// Dal registro alle cifre che le pagine mostrano. Qui non si disegna niente: si chiede al motore.

import {
  calcolaAnno, cassaMese, coefficiente, pianoFinanziamento, profiloAnno, quotaTeoricaPer100, scadenze, spesePerConto, storiaAnno, totaleDaPagare, euro, somma,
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

  esito.catene = catene(registro, oggi);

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
 */
export function catene(registro, oggi) {
  const voci = registro.ricorrenti
    .filter((e) => e.tipo === 'finanziamento' && e.rate)
    .map((e) => ({ id: e.id, etichetta: e.etichetta, conto: e.conto, giorno: e.giorno || 1, ...pianoFinanziamento(e, oggi) }))
    .sort((a, b) => Number(a.concluso) - Number(b.concluso) || String(a.ultimaRata).localeCompare(String(b.ultimaRata)));
  const aperte = voci.filter((f) => !f.concluso);
  const inCorso = aperte.filter((f) => f.iniziato || f.primaRata <= oggi.slice(0, 7));
  return {
    voci,
    aperte: aperte.length,
    residuo: euro(somma(aperte, (f) => f.residuo)),
    alMese: euro(somma(inCorso, (f) => f.rata)),
    costo: euro(somma(voci.filter((f) => f.costo !== null), (f) => f.costo)),
    liberoDal: aperte.length ? aperte.map((f) => f.ultimaRata).sort().pop() : null,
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
