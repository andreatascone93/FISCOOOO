import test from 'node:test';
import assert from 'node:assert/strict';
import { cadeNelMese, rateRimaste, cassaMese, proiezione } from '../src/engine/index.js';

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

test('cassa del mese: entrate, ricorrenti, tributi e saldo', () => {
  const dati = {
    fatture: [{ numero: '1/2026', importo: 1500, incassata: '2026-06-12' }, { numero: '2/2026', importo: 400, incassata: '2026-07-02' }],
    ricorrenti: [
      { etichetta: 'Affitto', importo: 500, giorno: 5, dal: '2026-01' },
      { etichetta: 'Telefono', importo: 20, giorno: 31, dal: '2026-01' },
    ],
    movimenti: [{ data: '2026-06-20', etichetta: 'Dentista', importo: -80 }],
    scadenze: [{ data: '2026-06-30', etichetta: 'Saldo imposta sostitutiva', annoRif: 2025, importo: 300, stato: 'futura' }],
  };
  const m = cassaMese(2026, 6, dati);
  assert.equal(m.totaleEntrate, 1500);
  assert.equal(m.totaleRicorrenti, -520);
  assert.equal(m.totaleTributi, -300);
  assert.equal(m.totaleAltreUscite, -80);
  assert.equal(m.saldo, 600);
  assert.equal(m.ricorrenti[1].data, '2026-06-30');
  const righe = proiezione(2026, 6, 2, dati, 1000);
  assert.deepEqual(righe.map((r) => r.saldoProgressivo), [1600, 1480]);
});
