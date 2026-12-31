// Abbinamento automatico: ogni movimento che arriva da una carta o dal conto viene riconosciuto,
// se possibile, come un evento ricorrente, l'incasso di una fattura, un tributo o un giroconto.

import { annoMese, cadeNelMese } from './cash.js';

function pulisci(s) {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const PAROLE_VUOTE = new Set([
  'pagamento', 'pagamenti', 'pos', 'carta', 'addebito', 'sdd', 'bonifico', 'acquisto', 'presso', 'del', 'della', 'the', 'rata', 'canone',
  'mensile', 'abbonamento', 'finanziamento', 'spese', 'spesa', 'affitto', 'online', 'store', 'com', 'www', 'srl', 'spa', 'italia', 'italy',
  'payment', 'purchase', 'card', 'con', 'per', 'dal', 'alla', 'casa',
]);

const PAROLE_DEBOLI = new Set(['affitto', 'finanziamento', 'abbonamento', 'rata', 'canone']);

function paroleUtili(testo) {
  return pulisci(testo).split(' ').filter((p) => p.length >= 4 && !PAROLE_VUOTE.has(p) && !/^\d+$/.test(p));
}

/** Parola con cui ricordare un esercente quando l'abbinamento viene fatto a mano. */
export function parolaChiave(descrizione) {
  return paroleUtili(descrizione)[0] || null;
}

const TRIBUTO = /\b(f24|delega unificata|agenzia (delle )?entrate|enpap|inps|imposta sostitutiva)\b/;

const PRELIEVO = /\b(prelievo|prelevamento)\b/;

const ALIAS = { amex: ['amex', 'american express'], 'american express': ['amex', 'american express'] };

function nomiDelConto(conto) {
  const nome = pulisci(conto.nome);
  return ALIAS[nome] || (nome.length >= 4 ? [nome] : []);
}

function meseAccanto(anno, mese, passo) {
  const i = anno * 12 + (mese - 1) + passo;
  return [Math.floor(i / 12), (i % 12) + 1];
}

/** Le ricorrenze a cui un movimento può riferirsi: quella del suo mese, o del mese accanto se cade a cavallo. */
function ricorrenzePossibili(evento, movimento) {
  const anno = Number(movimento.data.slice(0, 4));
  const mese = Number(movimento.data.slice(5, 7));
  const giorno = Number(movimento.data.slice(8, 10));
  const g = evento.giorno || 1;
  const lista = [];
  if (cadeNelMese(evento, anno, mese)) lista.push({ competenza: annoMese(anno, mese), scarto: Math.abs(giorno - g) });
  if (giorno <= 6 && g >= 24) {
    const [a, m] = meseAccanto(anno, mese, -1);
    if (cadeNelMese(evento, a, m)) lista.push({ competenza: annoMese(a, m), scarto: giorno + (31 - g) });
  }
  if (giorno >= 25 && g <= 5) {
    const [a, m] = meseAccanto(anno, mese, 1);
    if (cadeNelMese(evento, a, m)) lista.push({ competenza: annoMese(a, m), scarto: (31 - giorno) + g });
  }
  return lista;
}

/**
 * Propone un abbinamento per ogni movimento.
 * @param {object[]} movimenti da abbinare: { data, importo, descrizione, conto }
 * @param {{ricorrenti, fatture, conti, esistenti}} contesto esistenti = movimenti già in archivio
 * @returns {object[]} copie dei movimenti con, quando riconosciuti:
 *   ricorrente + competenza, perCarta (l'addebito di una carta seguita solo dal conto), fattura (+ incassaFattura se va segnata incassata), tributo, giroconto, e il motivo
 */
export function abbina(movimenti, contesto = {}) {
  const ricorrenti = contesto.ricorrenti || [];
  const fatture = contesto.fatture || [];
  const conti = contesto.conti || [];
  const occupate = new Set((contesto.esistenti || []).filter((m) => m.ricorrente).map((m) => `${m.ricorrente}|${m.competenza || m.data.slice(0, 7)}`));
  const fattureUsate = new Set((contesto.esistenti || []).filter((m) => m.fattura).map((m) => m.fattura));

  return [...movimenti].sort((a, b) => a.data.localeCompare(b.data)).map((originale) => {
    const m = { ...originale };
    if (m.ricorrente || m.fattura || m.tributo || m.perCarta || m.manuale) return m;
    const testo = pulisci(m.descrizione);

    // Un prelievo non è una spesa: il denaro passa dal conto alla tasca, se nel registro c'è il contante.
    const tasca = conti.find((c) => c.tipo === 'contante' && c.id !== m.conto);
    if (tasca && m.importo < 0 && !m.verso && PRELIEVO.test(testo)) {
      m.giroconto = true;
      m.verso = tasca.id;
      m.motivo = `prelievo: finisce in ${tasca.nome}`;
      return m;
    }

    // Giroconto: ricariche e saldo di un'altra carta che è già tenuta nel registro.
    if (!m.giroconto) {
      const altro = conti.find((c) => c.id !== m.conto && nomiDelConto(c).some((n) => testo.includes(n)));
      if (altro && altro.addebito && m.importo < 0) {
        // Una carta seguita solo dal conto: le sue spese si contano qui, tutte insieme, quando vengono pagate.
        m.perCarta = altro.id;
        m.motivo = `addebito di ${altro.nome}`;
        return m;
      }
      if (altro) { m.giroconto = true; m.motivo = `movimento verso ${altro.nome}`; }
    }
    if (m.giroconto) return m;

    if (m.importo < 0 && TRIBUTO.test(testo)) {
      m.tributo = true;
      m.motivo = 'pagamento di un tributo';
      return m;
    }

    if (m.importo < 0) {
      let scelto = null;
      for (const e of ricorrenti) {
        if (e.conto && m.conto && e.conto !== m.conto) continue;
        const atteso = Math.abs(e.importo);
        const differenza = Math.abs(Math.abs(m.importo) - atteso);
        const parole = [...(e.parole || []), ...paroleUtili(e.etichetta)];
        const nomina = parole.some((p) => testo.includes(pulisci(p)));
        const comuni = pulisci(e.etichetta).split(' ').filter((p) => PAROLE_DEBOLI.has(p));
        for (const r of ricorrenzePossibili(e, m)) {
          if (occupate.has(`${e.id}|${r.competenza}`)) continue;
          const importoGiusto = differenza <= Math.max(0.01, atteso * 0.01);
          // Il giorno scritto nel registro può essere approssimativo: se l'importo è identico bastano
          // una parola comune ("affitto") o dei centesimi, che raramente coincidono per caso.
          const accenna = importoGiusto && comuni.some((p) => ` ${testo} `.includes(` ${p} `));
          const centesimi = differenza < 0.005 && atteso % 1 !== 0 && Boolean(e.conto) && e.conto === m.conto;
          const valido = nomina ? differenza <= atteso * 0.3 : importoGiusto && (r.scarto <= 6 || accenna || centesimi);
          if (!valido) continue;
          const punteggio = (nomina ? 100 : 0) + (importoGiusto ? 50 : 0) + (accenna ? 20 : 0) - r.scarto - differenza;
          if (!scelto || punteggio > scelto.punteggio) scelto = { evento: e, ...r, punteggio, nomina };
        }
      }
      if (scelto) {
        m.ricorrente = scelto.evento.id;
        m.competenza = scelto.competenza;
        m.motivo = scelto.nomina ? `riconosciuto dal nome: ${scelto.evento.etichetta}` : `stesso importo di ${scelto.evento.etichetta}`;
        occupate.add(`${scelto.evento.id}|${scelto.competenza}`);
      }
      return m;
    }

    // Entrata: l'incasso di una fattura con lo stesso importo.
    const candidate = fatture
      .filter((f) => !fattureUsate.has(f.id) && Math.abs(f.importo - m.importo) <= 0.01)
      .map((f) => {
        if (!f.incassata) return (!f.emessa || f.emessa <= m.data) ? { f, distanza: 0, incassa: true } : null;
        const giorni = Math.abs((new Date(f.incassata) - new Date(m.data)) / 86400000);
        return giorni <= 7 ? { f, distanza: 1 + giorni, incassa: false } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.distanza - b.distanza || String(a.f.emessa || '').localeCompare(String(b.f.emessa || '')));
    if (candidate.length) {
      const { f, incassa } = candidate[0];
      m.fattura = f.id;
      if (incassa) m.incassaFattura = true;
      m.motivo = `incasso della fattura ${f.numero || ''}`.trim();
      fattureUsate.add(f.id);
    }
    return m;
  });
}
