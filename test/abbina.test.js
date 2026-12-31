import test from 'node:test';
import assert from 'node:assert/strict';
import { abbina, parolaChiave } from '../src/engine/index.js';

const contesto = {
  conti: [{ id: 'cc', nome: 'Conto corrente' }, { id: 'rev', nome: 'Revolut' }, { id: 'amex', nome: 'Amex' }],
  ricorrenti: [
    { id: 'affitto', etichetta: 'Affitto casa', importo: 500, giorno: 5, dal: '2026-01', conto: 'cc' },
    { id: 'musica', etichetta: 'Musica in streaming', importo: 10.99, giorno: 28, dal: '2026-01', conto: 'amex', parole: ['melodify'] },
    { id: 'rata', etichetta: 'Finanziamento', importo: 118.4, giorno: 1, dal: '2026-09', rate: 3, conto: 'cc' },
  ],
  fatture: [
    { id: 'f1', numero: '7/2026', emessa: '2026-11-02', incassata: null, importo: 262 },
    { id: 'f2', numero: '8/2026', emessa: '2026-11-10', incassata: '2026-11-12', importo: 80 },
  ],
};

test('riconosce ricorrenti, incassi, tributi e giroconti', () => {
  const r = abbina([
    { id: 'a', data: '2026-11-04', importo: -500, descrizione: 'BONIFICO SEPA', conto: 'cc' },
    { id: 'b', data: '2026-11-28', importo: -11.99, descrizione: 'MELODIFY AB STOCKHOLM', conto: 'amex' },
    { id: 'c', data: '2026-11-06', importo: 262, descrizione: 'Bonifico a vostro favore', conto: 'cc' },
    { id: 'd', data: '2026-11-13', importo: 80, descrizione: 'Bonifico a vostro favore', conto: 'cc' },
    { id: 'e', data: '2026-11-30', importo: -187, descrizione: 'DELEGA UNIFICATA F24', conto: 'cc' },
    { id: 'f', data: '2026-11-15', importo: -150, descrizione: 'ADDEBITO AMERICAN EXPRESS', conto: 'cc' },
    { id: 'g', data: '2026-11-20', importo: -37.5, descrizione: 'Trattoria', conto: 'rev' },
  ], contesto);
  const per = Object.fromEntries(r.map((m) => [m.id, m]));
  assert.equal(per.a.ricorrente, 'affitto');
  assert.equal(per.a.competenza, '2026-11');
  assert.equal(per.b.ricorrente, 'musica');
  assert.deepEqual([per.c.fattura, per.c.incassaFattura], ['f1', true]);
  assert.deepEqual([per.d.fattura, per.d.incassaFattura], ['f2', undefined]);
  assert.equal(per.e.tributo, true);
  assert.equal(per.f.giroconto, true);
  assert.deepEqual([per.g.ricorrente, per.g.fattura, per.g.tributo, per.g.giroconto], [undefined, undefined, undefined, undefined]);
});

test('una ricorrenza si abbina una volta sola e rispetta la fine delle rate', () => {
  const r = abbina([
    { id: 'a', data: '2026-11-01', importo: -118.4, descrizione: 'SDD', conto: 'cc' },
    { id: 'b', data: '2026-11-02', importo: -118.4, descrizione: 'SDD', conto: 'cc' },
    { id: 'c', data: '2026-12-01', importo: -118.4, descrizione: 'SDD', conto: 'cc' },
  ], contesto);
  assert.deepEqual(r.map((m) => m.ricorrente), ['rata', undefined, undefined]);
  const gia = abbina([{ id: 'x', data: '2026-11-05', importo: -500, descrizione: 'BONIFICO', conto: 'cc' }], {
    ...contesto, esistenti: [{ id: 'y', data: '2026-11-04', importo: -500, ricorrente: 'affitto', competenza: '2026-11' }],
  });
  assert.equal(gia[0].ricorrente, undefined);
});

test('un addebito a cavallo del mese va alla ricorrenza giusta', () => {
  const r = abbina([{ id: 'a', data: '2026-12-01', importo: -10.99, descrizione: 'MELODIFY', conto: 'amex' }], {
    ...contesto, esistenti: [{ id: 'y', data: '2026-12-28', importo: -10.99, ricorrente: 'musica', competenza: '2026-12' }],
  });
  assert.equal(r[0].competenza, '2026-11');
});

test('la parola chiave salta le parole generiche', () => {
  assert.equal(parolaChiave('PAGAMENTO POS 1234 PALESTRA FORTE SRL'), 'palestra');
  assert.equal(parolaChiave('SDD 99'), null);
});

test('un prelievo finisce nel contante, se nel registro c\'è', () => {
  const conTasca = { conti: [{ id: 'cc', nome: 'Conto corrente', tipo: 'conto' }, { id: 'tasca', nome: 'Contante', tipo: 'contante' }] };
  const [prelievo, spesa] = abbina([
    { id: 'p', data: '2026-11-04', importo: -100, descrizione: 'PRELIEVO SPORTELLO 1234', conto: 'cc' },
    { id: 's', data: '2026-11-05', importo: -12, descrizione: 'PAGAMENTO POS BAR', conto: 'cc' },
  ], conTasca);
  assert.equal(prelievo.giroconto, true);
  assert.equal(prelievo.verso, 'tasca');
  assert.equal(spesa.giroconto, undefined);
  // senza contante nel registro resta una spesa qualunque
  const [solo] = abbina([{ id: 'p', data: '2026-11-04', importo: -100, descrizione: 'PRELIEVO SPORTELLO 1234', conto: 'cc' }], { conti: [{ id: 'cc', nome: 'Conto corrente' }] });
  assert.equal(solo.giroconto, undefined);
});
