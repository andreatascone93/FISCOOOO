import test from 'node:test';
import assert from 'node:assert/strict';
import { cadeNelMese, rateRimaste, cassaMese, spesePerConto, proiezione, pianoFinanziamento, rataDelMese, tassoEffettivo } from '../src/engine/index.js';

test('eventi ricorrenti: mensili, ogni N mesi, a rate, con fine', () => {
  const affitto = { etichetta: 'Affitto', importo: 500, giorno: 5, dal: '2026-01' };
  assert.equal(cadeNelMese(affitto, 2025, 12), false);
  assert.equal(cadeNelMese(affitto, 2027, 3), true);
  const trimestrale = { etichetta: 'Assicurazione', importo: 90, giorno: 10, dal: '2026-02', ogniMesi: 3 };
  assert.deepEqual([2, 3, 4, 5].map((m) => cadeNelMese(trimestrale, 2026, m)), [true, false, false, true]);
  const rate = { etichetta: 'Finanziamento', importo: 100, giorno: 1, dal: '2026-10', rate: 4 };
  assert.deepEqual([[2026, 12], [2027, 1], [2027, 2]].map(([a, m]) => cadeNelMese(rate, a, m)), [true, true, false]);
  assert.equal(rateRimaste(rate, 2026, 12), 1);
  const finito = { etichetta: 'Abbonamento', importo: 10, giorno: 1, dal: '2026-01', al: '2026-06' };
  assert.equal(cadeNelMese(finito, 2026, 7), false);
});

const base = {
  fatture: [{ id: 'f1', numero: '1/2026', importo: 1500, incassata: '2026-06-12' }, { id: 'f2', numero: '2/2026', importo: 400, incassata: '2026-07-02' }],
  ricorrenti: [
    { id: 'affitto', etichetta: 'Affitto', importo: 500, giorno: 5, dal: '2026-01', conto: 'cc' },
    { id: 'telefono', etichetta: 'Telefono', importo: 20, giorno: 31, dal: '2026-01', conto: 'carta' },
  ],
  movimenti: [{ id: 'm1', data: '2026-06-20', descrizione: 'Dentista', importo: -80, conto: 'carta' }],
  scadenze: [{ data: '2026-06-30', etichetta: 'Saldo imposta sostitutiva', annoRif: 2025, importo: 300, stato: 'futura' }],
};

test('cassa del mese: entrate, ricorrenti, altre uscite, tributi', () => {
  const m = cassaMese(2026, 6, base);
  assert.equal(m.totaleEntrate, 1500);
  assert.equal(m.totaleRicorrenti, -520);
  assert.equal(m.totaleTributi, -300);
  assert.equal(m.totaleAltreUscite, -80);
  assert.equal(m.saldo, 600);
  assert.equal(m.ricorrenti[1].data, '2026-06-30');
  const righe = proiezione(2026, 6, 2, base, 1000);
  assert.deepEqual(righe.map((r) => r.saldoProgressivo), [1600, 1480]);
});

test('la quota per il fisco si toglie da ciò che sopravvive, i tributi no', () => {
  const m = cassaMese(2026, 6, { ...base, quota: (f) => f.importo * 0.137 });
  assert.equal(m.quotaFisco, 205.5);
  assert.equal(m.sopravvive, 1500 - 520 - 80 - 205.5);
});

test('un movimento abbinato sostituisce il previsto e non si conta due volte', () => {
  const movimenti = [
    ...base.movimenti,
    { id: 'm2', data: '2026-06-04', descrizione: 'Bonifico affitto', importo: -510, conto: 'cc', ricorrente: 'affitto' },
    { id: 'm3', data: '2026-07-01', descrizione: 'Telefono', importo: -20, conto: 'carta', ricorrente: 'telefono', competenza: '2026-06' },
    { id: 'm4', data: '2026-06-12', descrizione: 'Bonifico da cliente', importo: 1500, conto: 'cc', fattura: 'f1' },
    { id: 'm5', data: '2026-06-15', descrizione: 'Ricarica carta', importo: -200, conto: 'cc', giroconto: true },
    { id: 'm6', data: '2026-06-30', descrizione: 'F24', importo: -300, conto: 'cc', tributo: true },
    { id: 'm7', data: '2026-06-18', descrizione: 'Rimborso', importo: 30, conto: 'carta' },
  ];
  const m = cassaMese(2026, 6, { ...base, movimenti });
  assert.deepEqual(m.ricorrenti.map((r) => [r.evento, r.stato, r.importo]), [['affitto', 'addebitato', -510], ['telefono', 'addebitato', -20]]);
  assert.equal(m.totaleEntrate, 1530);
  assert.equal(m.totaleAltreUscite, -80);
  // l'addebito del telefono arrivato il 1° luglio appartiene a giugno, non a luglio
  const luglio = cassaMese(2026, 7, { ...base, movimenti });
  assert.deepEqual(luglio.ricorrenti.map((r) => r.stato), ['previsto', 'previsto']);
  assert.equal(luglio.totaleAltreUscite, 0);
  assert.deepEqual(spesePerConto(m), { cc: { fisse: 510, variabili: 0, totale: 510 }, carta: { fisse: 20, variabili: 80, totale: 100 } });
});

test('finanziamento: rate pagate, residuo, costo e fine', () => {
  const prestito = { id: 'p', tipo: 'finanziamento', etichetta: 'Prestito', finanziato: 3000, importo: 95, rate: 36, giorno: 5, dal: '2026-03' };
  const p = pianoFinanziamento(prestito, '2026-12-29');
  assert.equal(p.totale, 3420);
  assert.equal(p.costo, 420);
  assert.equal(p.pagate, 10);
  assert.equal(p.rimaste, 26);
  assert.equal(p.versato, 950);
  assert.equal(p.residuo, 2470);
  assert.equal(p.ultimaRata, '2029-02');
  assert.equal(p.prossimaRata, '2027-01-05');
  // la rata del mese conta dal giorno dell'addebito
  assert.equal(pianoFinanziamento(prestito, '2026-03-04').pagate, 0);
  assert.equal(pianoFinanziamento(prestito, '2026-03-05').pagate, 1);
  assert.equal(pianoFinanziamento(prestito, '2025-11-01').iniziato, false);
  const finito = pianoFinanziamento(prestito, '2029-02-05');
  assert.equal(finito.concluso, true);
  assert.equal(finito.residuo, 0);
  assert.equal(finito.prossimaRata, null);
  // nella cassa del mese la rata porta il suo numero, e dopo l'ultima non torna più
  const dicembre = cassaMese(2026, 12, { ricorrenti: [prestito] }).ricorrenti[0];
  assert.deepEqual(dicembre.rata, { numero: 10, di: 36 });
  assert.equal(dicembre.finanziamento, true);
  assert.equal(cassaMese(2029, 2, { ricorrenti: [prestito] }).ricorrenti.length, 1);
  assert.equal(cassaMese(2029, 3, { ricorrenti: [prestito] }).ricorrenti.length, 0);
  assert.deepEqual(rataDelMese({ dal: '2026-03', rate: 3 }, 2026, 5), { numero: 3, di: 3 });
});

test('tasso effettivo: quello che le rate si portano dietro', () => {
  assert.equal(tassoEffettivo(10000, 304.22, 36), 0.0617); // 6% nominale, 6,17% effettivo
  assert.equal(tassoEffettivo(1000, 100, 10), null); // tasso zero
  assert.equal(tassoEffettivo(1000, 90, 10), null); // rate che restituiscono meno: niente tasso
  assert.equal(pianoFinanziamento({ importo: 100, rate: 10, dal: '2026-01' }, '2026-06-30').costo, null); // importo finanziato non indicato
});
