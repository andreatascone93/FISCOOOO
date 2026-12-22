import test from 'node:test';
import assert from 'node:assert/strict';
import { leggiCsv, leggiData, leggiImporto, movimentiDaCsv, conImpronta, soloNuovi } from '../src/engine/index.js';

// File inventati, scritti nei formati noti degli estratti conto.

test('date e importi nei formati più comuni', () => {
  assert.equal(leggiData('2026-12-03 10:22:11'), '2026-12-03');
  assert.equal(leggiData('03/12/2026'), '2026-12-03');
  assert.equal(leggiData('3.12.26'), '2026-12-03');
  assert.equal(leggiData('12/03/2026', 'mga'), '2026-12-03');
  assert.equal(leggiData('3 dic 2026'), '2026-12-03');
  assert.equal(leggiData('boh'), null);
  assert.equal(leggiImporto('1.234,56'), 1234.56);
  assert.equal(leggiImporto('1,234.56'), 1234.56);
  assert.equal(leggiImporto('-12,5'), -12.5);
  assert.equal(leggiImporto('€ 1.000'), 1000);
  assert.equal(leggiImporto('(15,00)'), -15);
  assert.equal(leggiImporto('12.34'), 12.34);
  assert.equal(leggiImporto(''), null);
});

test('il separatore e le virgolette si capiscono da soli', () => {
  const { separatore, righe } = leggiCsv('\uFEFFData;Descrizione;Importo\n01/02/2026;"Bar; con ""virgolette""";-1,20\n');
  assert.equal(separatore, ';');
  assert.deepEqual(righe[1], ['01/02/2026', 'Bar; con "virgolette"', '-1,20']);
});

test('estratto Revolut: commissioni, righe annullate, ricariche come giroconto', () => {
  const csv = [
    'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance',
    'CARD_PAYMENT,Current,2026-11-02 08:10:00,2026-11-03 09:00:00,Supermercato Verdi,-23.40,0.00,EUR,COMPLETED,176.60',
    'TOPUP,Current,2026-11-05 10:00:00,2026-11-05 10:00:02,Top-Up by *1234,200.00,0.00,EUR,COMPLETED,376.60',
    'CARD_PAYMENT,Current,2026-11-06 12:00:00,,Negozio Rossi,-50.00,0.00,EUR,REVERTED,',
    'ATM,Current,2026-11-07 12:00:00,2026-11-07 12:00:05,Cash withdrawal,-40.00,1.50,EUR,COMPLETED,335.10',
  ].join('\n');
  const r = movimentiDaCsv(csv, { carta: true });
  assert.equal(r.formato, 'revolut');
  assert.equal(r.scartate, 1);
  assert.deepEqual(r.movimenti, [
    { data: '2026-11-03', descrizione: 'Supermercato Verdi', importo: -23.4 },
    { data: '2026-11-05', descrizione: 'Top-Up by *1234', importo: 200, giroconto: true },
    { data: '2026-11-07', descrizione: 'Cash withdrawal', importo: -41.5 },
  ]);
});

test('carta di credito: le spese scritte in positivo diventano uscite', () => {
  const csv = 'Data,Descrizione,Importo\n03/11/2026,STREAMING SRL,"12,99"\n05/11/2026,LIBRERIA BLU,"30,00"\n10/11/2026,PAGAMENTO RICEVUTO - GRAZIE,"-150,00"\n12/11/2026,PALESTRA,"45,00"\n';
  const carta = movimentiDaCsv(csv, { carta: true });
  assert.equal(carta.usciteInPositivo, true);
  assert.deepEqual(carta.movimenti.map((m) => m.importo), [-12.99, -30, 150, -45]);
  const conto = movimentiDaCsv(csv, {});
  assert.deepEqual(conto.movimenti.map((m) => m.importo), [12.99, 30, -150, 45]);
});

test('estratto di banca con righe di testa e colonne dare e avere', () => {
  const csv = 'Conto;IT00 X000\nPeriodo;novembre 2026\n\nData contabile;Data valuta;Causale;Dare;Avere\n02/11/2026;02/11/2026;Affitto;500,00;\n15/11/2026;15/11/2026;Bonifico a vostro favore;;"1.480,00"\nSaldo finale;;;;\n';
  const r = movimentiDaCsv(csv);
  assert.equal(r.formato, 'generico');
  assert.deepEqual(r.movimenti, [
    { data: '2026-11-02', descrizione: 'Affitto', importo: -500 },
    { data: '2026-11-15', descrizione: 'Bonifico a vostro favore', importo: 1480 },
  ]);
  assert.equal(movimentiDaCsv('a,b\n1,2').formato, 'sconosciuto');
});

test('lo stesso file importato due volte non raddoppia i movimenti', () => {
  const righe = [
    { data: '2026-11-03', descrizione: 'Caffè', importo: -1.2 },
    { data: '2026-11-03', descrizione: 'Caffè', importo: -1.2 },
    { data: '2026-11-04', descrizione: 'Pranzo', importo: -9 },
  ];
  const prima = conImpronta(righe, 'revolut');
  assert.equal(new Set(prima.map((m) => m.impronta)).size, 3);
  assert.deepEqual(soloNuovi(conImpronta(righe, 'revolut'), prima), []);
  const dopo = conImpronta([...righe, { data: '2026-11-05', descrizione: 'Cena', importo: -20 }], 'revolut');
  assert.deepEqual(soloNuovi(dopo, prima).map((m) => m.descrizione), ['Cena']);
});
