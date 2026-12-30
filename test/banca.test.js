import test from 'node:test';
import assert from 'node:assert/strict';
import { abbina, accoppia, cassaMese, daBanca, destinazioni, spesePerConto } from '../src/engine/index.js';
import { nonDallaBanca, porta, rapportoValido } from '../src/app/banca.js';
import { archivioEffimero } from '../src/app/archivio.js';

const conti = [{ id: 'cc', nome: 'Conto corrente', tipo: 'conto' }, { id: 'rev', nome: 'Revolut', tipo: 'carta' }, { id: 'amex', nome: 'Amex', tipo: 'carta', addebito: true }];
const ricorrenti = [
  { id: 'affitto', etichetta: 'Affitto', importo: 500, giorno: 1, dal: '2026-01', conto: 'cc' },
  { id: 'musica', etichetta: 'Spotify', importo: 12, giorno: 1, dal: '2026-01', conto: 'amex' },
];
const riga = (id, importo, descrizione, data = '2026-11-10', resto = {}) => ({ id, importo, descrizione, data, ...resto });
const conto = (id, banca, movimenti = [], resto = {}) => ({ id, banca, nome: '', valuta: 'EUR', aggiornato: '2026-11-12T10:00:00Z', movimenti, attesa: [], ...resto });
const registro = (resto = {}) => ({ profili: {}, fatture: [], versamenti: [], ricorrenti, conti, movimenti: [], impostazioni: {}, ...resto });

test('ogni conto della banca trova il suo posto, e nel dubbio resta fuori', () => {
  assert.deepEqual(destinazioni([conto('m', 'Banca Mediolanum'), conto('r', 'Revolut'), conto('a', 'American Express')], conti), { m: 'cc', r: 'rev', a: 'amex' });
  assert.deepEqual(destinazioni([conto('m', 'Banca Mediolanum'), conto('m2', 'Banca Mediolanum'), conto('d', 'Revolut', [], { valuta: 'USD' })], conti), { m: null, m2: null, d: null });
  assert.deepEqual(destinazioni([conto('m', 'Banca Mediolanum')], conti, { m: '' }), { m: null });
  assert.deepEqual(destinazioni([conto('r', 'Revolut')], conti.filter((c) => c.id !== 'rev')), { r: null });
});

test('i movimenti entrano una volta sola, dal mese del collegamento, già riconosciuti', () => {
  const rapporto = { conti: [conto('m', 'Banca Mediolanum', [riga('v', -9, 'Vecchio', '2026-10-30'), riga('1', -500, 'Bonifico affitto'), riga('2', 60, 'Bonifico ricevuto')])] };
  const r = registro({ fatture: [{ id: 'f', numero: '9', emessa: '2026-11-02', incassata: null, importo: 60 }] });
  const primo = daBanca(rapporto, r, '2026-11-12');
  assert.deepEqual(primo.nuovi.map((m) => [m.id, m.conto, m.ricorrente || m.fattura]), [['b-1', 'cc', 'affitto'], ['b-2', 'cc', 'f']]);
  assert.equal(primo.nuovi[1].incassaFattura, true);
  assert.equal(primo.impostazioni.banca.dal.m, '2026-11-01');
  const dopo = daBanca(rapporto, { ...r, movimenti: primo.nuovi, impostazioni: primo.impostazioni }, '2026-12-03');
  assert.deepEqual([dopo.nuovi.length, dopo.riconosciuti.length, dopo.impostazioni], [0, 0, null]);
});

test('ciò che era già scritto a mano o da file si riconosce, ciò che è stato tolto non torna', () => {
  const rapporto = { conti: [conto('r', 'Revolut', [riga('1', -12.5, 'Forno'), riga('2', -12.5, 'Forno'), riga('3', -7, 'Bar')])] };
  const r = registro({ movimenti: [{ id: 'x', conto: 'rev', data: '2026-11-08', importo: -12.5, descrizione: 'Pane' }], impostazioni: { inizioAttivita: 2024, banca: { scartati: ['3'] } } });
  const e = daBanca(rapporto, r, '2026-11-12');
  assert.deepEqual(e.riconosciuti.map((m) => [m.id, m.banca, m.descrizione]), [['x', '1', 'Pane']]);
  assert.deepEqual(e.nuovi.map((m) => m.banca), ['2']);
  assert.equal(e.impostazioni.inizioAttivita, 2024);
  assert.equal(nonDallaBanca([{ conto: 'rev', data: '2026-11-11', importo: -12.5 }], [{ conto: 'rev', data: '2026-11-10', importo: -12.5, banca: '2' }]).length, 0);
  assert.equal(accoppia([{ conto: 'rev', data: '2026-11-20', importo: -1 }], [{ conto: 'rev', data: '2026-11-10', importo: -1 }]).soli.length, 1);
});

test('Amex seguita dal conto: conta l’addebito, una volta sola', () => {
  const [m] = abbina([{ id: 'a', conto: 'cc', data: '2026-11-15', importo: -150, descrizione: 'SDD AMERICAN EXPRESS' }], { conti, ricorrenti });
  assert.deepEqual([m.perCarta, m.giroconto], ['amex', undefined]);
  const novembre = cassaMese(2026, 11, registro({ movimenti: [m, { id: 'z', conto: 'amex', data: '2026-11-03', importo: -40, descrizione: 'Cena' }] }));
  assert.equal(novembre.totaleAltreUscite, -150);
  assert.equal(novembre.totaleRicorrenti, -500);
  assert.equal(novembre.ricorrenti.find((r) => r.evento === 'musica').stato, 'compreso');
  assert.equal(spesePerConto(novembre).amex.totale, 150);
  // Finché l'addebito non arriva, gli abbonamenti restano previsti.
  assert.equal(cassaMese(2026, 12, registro({ movimenti: [m] })).totaleRicorrenti, -512);
});

test('Amex collegata direttamente: contano le singole spese, l’addebito diventa un giroconto', () => {
  const rapporto = { conti: [conto('a', 'American Express', [riga('1', -12, 'Spotify'), riga('2', -40, 'Cena')]), conto('m', 'Banca Mediolanum', [riga('3', -150, 'SDD AMERICAN EXPRESS')])] };
  const e = daBanca(rapporto, registro(), '2026-11-12');
  assert.deepEqual(e.nonPiuAddebito, [{ id: 'amex', nome: 'Amex', tipo: 'carta' }]);
  const novembre = cassaMese(2026, 11, registro({ conti: conti.map(({ addebito, ...c }) => c), movimenti: e.nuovi }));
  assert.equal(novembre.totaleAltreUscite, -40);
  assert.equal(novembre.totaleRicorrenti, -512);
});

test('dal servizio passa solo ciò che ha la forma giusta', () => {
  assert.equal(rapportoValido({ conti: 'x' }), null);
  const r = rapportoValido({ indirizzo: 'javascript:alert(1)', conti: [{ id: 'm', banca: 'B', movimenti: [riga('1', -1, 'ok'), riga('../2', -1, 'no'), riga('3', '5', 'no'), riga('4', -1, 'no', 'ieri')] }] });
  assert.equal(r.indirizzo, null);
  assert.deepEqual(r.conti[0].movimenti.map((m) => m.id), ['1']);
});

test('una lettura intera scrive movimenti, fatture e memoria, senza lasciare appunti', async () => {
  const archivio = archivioEffimero(registro({ fatture: [{ id: 'f', numero: '9', emessa: '2026-11-02', incassata: null, importo: 60 }] }), () => {});
  const rapporto = rapportoValido({ conti: [conto('m', 'Banca Mediolanum', [riga('2', 60, 'Bonifico ricevuto')])] });
  assert.deepEqual(await porta(archivio, rapporto, '2026-11-12'), { movimenti: 1, incassate: 1 });
  assert.equal(archivio.registro.fatture[0].incassata, '2026-11-10');
  assert.deepEqual(Object.keys(archivio.registro.movimenti[0]).sort(), ['banca', 'conto', 'data', 'descrizione', 'fattura', 'id', 'importo', 'origine']);
  assert.deepEqual(await porta(archivio, rapporto, '2026-11-13'), { movimenti: 0, incassate: 0 });
});
