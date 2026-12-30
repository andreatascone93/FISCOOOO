import test from 'node:test';
import assert from 'node:assert/strict';
import { aggiornaConto, inEuro, testoArrivi, traduci } from '../src/movimenti.js';

const riga = (verso, importo, resto = {}) => ({ transaction_amount: { amount: importo, currency: 'EUR' }, credit_debit_indicator: verso, status: 'BOOK', booking_date: '2026-11-10', ...resto });
const quadro = { chiave: 'c1', titolare: 'Ada Prova', oggi: '2026-11-12' };

test('di chi paga non resta il nome; di chi incassa sì', async () => {
  const { contabili } = await traduci([
    riga('CRDT', '60.00', { debtor: { name: 'Bruno Finto' }, remittance_information: ['Bonifico da Bruno Finto fattura 12'] }),
    riga('DBIT', '9.99', { creditor: { name: 'Melodify AB' }, remittance_information: ['Abbonamento IT60X0542811101000000123456'] }),
    riga('CRDT', '20', { debtor: { name: 'PROVA ADA' } }),
    riga('CRDT', '5', { debtor: { name: 'PayPal Europe' } }),
  ], quadro);
  assert.deepEqual(contabili.map((m) => [m.importo, m.descrizione, Boolean(m.giroconto)]), [
    [60, 'Bonifico ricevuto', false], [-9.99, 'Melodify AB Abbonamento', false], [20, 'Giroconto tra i miei conti', true], [5, 'Accredito PayPal', false],
  ]);
  assert.ok(!JSON.stringify(contabili).includes('Bruno'));
});

test('le righe uguali restano distinte e gli identificativi non cambiano da una lettura all’altra', async () => {
  const righe = [riga('DBIT', '1.20', { remittance_information: ['Bar'] }), riga('DBIT', '1.20', { remittance_information: ['Bar'] }), riga('DBIT', '3', { entry_reference: 'X' }), riga('DBIT', '4', { entry_reference: 'X' })];
  const a = await traduci(righe, quadro);
  const b = await traduci([...righe].reverse(), quadro);
  assert.equal(new Set(a.contabili.map((m) => m.id)).size, 4);
  assert.deepEqual(new Set(a.contabili.map((m) => m.id)), new Set(b.contabili.map((m) => m.id)));
});

test('annullati e importi illeggibili non passano; i non contabilizzati stanno a parte', async () => {
  const r = await traduci([riga('CRDT', '10', { status: 'RJCT' }), riga('CRDT', 'x'), riga('CRDT', '70', { status: 'PDNG' })], quadro);
  assert.deepEqual([r.contabili.length, r.attesa.length], [0, 1]);
});

const m = (id, importo, data = '2026-11-10') => ({ id, importo, data, descrizione: 'x' });

test('la prima lettura non annuncia niente, le successive solo gli arrivi nuovi', () => {
  const uno = aggiornaConto({}, { contabili: [m('a', 60)], attesa: [] }, '2026-11-10T06:00:00Z');
  assert.equal(uno.arrivi.length, 0);
  const due = aggiornaConto(uno.conto, { contabili: [m('a', 60), m('b', 60), m('c', -5)], attesa: [] }, '2026-11-10T10:00:00Z');
  assert.deepEqual(due.arrivi, [{ importo: 60, attesa: false }]);
  assert.equal(due.conto.movimenti.length, 3);
});

test('un bonifico annunciato in attesa non si annuncia due volte', () => {
  let conto = aggiornaConto({}, { contabili: [], attesa: [] }, '2026-11-10T06:00:00Z').conto;
  const passo = (contabili, attesa, quando) => { const e = aggiornaConto(conto, { contabili, attesa }, quando); conto = e.conto; return e.arrivi; };
  assert.deepEqual(passo([], [m('p', 60)], '2026-11-10T10:00:00Z'), [{ importo: 60, attesa: true }]);
  assert.deepEqual(passo([], [m('p', 60)], '2026-11-10T14:00:00Z'), []);
  assert.deepEqual(passo([m('q', 60)], [], '2026-11-11T06:00:00Z'), []);
  assert.deepEqual(passo([m('q', 60), m('r', 60)], [], '2026-11-11T10:00:00Z'), [{ importo: 60, attesa: false }]);
});

test('i testi degli avvisi', () => {
  assert.equal(inEuro(1234.5), '1.234,50 €');
  assert.equal(testoArrivi([{ importo: 60, attesa: true }], 'Banca').testo, '60,00 € su Banca, non ancora contabilizzato.');
});
