import test from 'node:test';
import assert from 'node:assert/strict';
import { attesoDelMese, daGestionale, leggiNumero, margineMese, previsioneDelMese, quotaDaRendere, rapportoFatture } from '../src/engine/index.js';
import { archivioEffimero } from '../src/app/archivio.js';
import { incassoAtteso } from '../src/app/conti.js';
import { portaFatture, togliFattura } from '../src/app/gestionale.js';

const f = (id, numero, extra = {}) => ({ id, numero, serie: '', anno: 2026, emessa: '2026-12-10', incassata: '2026-12-10', mese: '2026-11', totale: 102, conteggio: 100, nota: false, storna: null, ...extra });
const mese = (m, famiglie, compenso = 0) => ({ mese: m, famiglie, compenso, spese: 0, incompleto: false, confermato: false });
const rapporto = (fatture, mesi = []) => rapportoFatture({ versione: 1, stimaIl: null, fatture, mesi });
const mano = (id, numero, importo = 102, emessa = '2026-12-10') => ({ id, numero, importo, emessa, incassata: emessa });
const registro = (fatture, impostazioni = {}) => ({ fatture, impostazioni, movimenti: [] });

test('il numero si legge comunque sia scritto', () => {
  assert.deepEqual(leggiNumero('07/2026', '2026-04-03'), { numero: 7, serie: '', anno: 2026 });
  assert.deepEqual(leggiNumero('7', '2026-04-03'), { numero: 7, serie: '', anno: 2026 });
  assert.deepEqual(leggiNumero('1/PA_2026', '2026-01-08'), { numero: 1, serie: 'PA', anno: 2026 });
  assert.deepEqual(leggiNumero('1PA/2025', '2025-12-07'), { numero: 1, serie: 'PA', anno: 2025 });
  assert.deepEqual(leggiNumero('4/2025', '2026-01-02'), { numero: 4, serie: '', anno: 2025 });
  assert.equal(leggiNumero('', '2026-01-02'), null);
});

test('una fattura già inserita a mano non entra due volte; una nuova sì', () => {
  const e = daGestionale(rapporto([f('a', 7), f('b', 38), f('c', 40)]), registro([mano('m7', '07/2026'), mano('m38', '38/2026'), mano('pa', '40/PA_2026', 102, '2026-03-01')]), 'x');
  assert.deepEqual(e.nuove, [{ id: 'g-c', numero: '40/2026', importo: 102, emessa: '2026-12-10', incassata: '2026-12-10', gestionale: 'c' }]);
  assert.equal(e.riconosciute, 2);
  assert.deepEqual(e.note, []);
});

test('la stessa fattura con la serie scritta diversamente si riconosce da numero, data e importo', () => {
  assert.equal(daGestionale(rapporto([f('a', 7, { serie: 'E' })]), registro([mano('m', '7/2026')]), 'x').nuove.length, 0);
});

test('stesso numero e importo diverso: si avvisa, non si tocca e non si raddoppia', () => {
  const e = daGestionale(rapporto([f('a', 7)]), registro([mano('m', '7/2026', 100)]), 'x');
  assert.equal(e.nuove.length, 0);
  assert.deepEqual(e.note, [{ tipo: 'diversa', id: 'm', numero: '7/2026', qui: 100, la: 102 }]);
});

test('stornata nello stesso anno sparisce con la sua nota; a cavallo d’anno la nota toglie dal nuovo', () => {
  const nota = f('n', 8, { nota: true, storna: 'a', emessa: '2026-12-20', incassata: '2026-12-20' });
  assert.equal(daGestionale(rapporto([f('a', 7), nota]), registro([]), 'x').nuove.length, 0);
  assert.equal(daGestionale(rapporto([f('a', 7), nota]), registro([mano('m', '7/2026')]), 'x').note[0].tipo, 'stornata');
  const dopo = { ...nota, numero: 1, anno: 2027, emessa: '2027-01-05', incassata: '2027-01-05' };
  assert.deepEqual(daGestionale(rapporto([f('a', 7), dopo]), registro([]), 'x').nuove.map((x) => x.importo), [102, -102]);
});

test('letto due volte non cambia niente; ciò che sparisce di là si toglie, ma non per un elenco vuoto', async () => {
  const archivio = archivioEffimero(registro([]), () => {});
  const r = rapporto([f('a', 7), f('b', 8)], [mese('2026-12', 500)]);
  assert.equal((await portaFatture(archivio, r, 't1')).nuove, 2);
  assert.deepEqual(await portaFatture(archivio, r, 't2'), { nuove: 0, tolte: 0, riconosciute: 2 });
  assert.equal(archivio.registro.impostazioni.gestionale.lettoIl, 't1');
  await portaFatture(archivio, rapporto([]), 't3');
  assert.equal(archivio.registro.fatture.length, 2);
  assert.equal((await portaFatture(archivio, rapporto([f('b', 8)]), 't4')).tolte, 1);
  assert.deepEqual(archivio.registro.fatture.map((x) => x.gestionale), ['b']);
});

test('una fattura arrivata da sola e tolta da una persona non torna', async () => {
  const archivio = archivioEffimero(registro([]), () => {});
  await portaFatture(archivio, rapporto([f('a', 7)]), 't');
  await togliFattura(archivio, archivio.registro.fatture[0], { perSempre: true });
  assert.equal((await portaFatture(archivio, rapporto([f('a', 7)]), 't')).nuove, 0);
});

test('in gennaio deve entrare il conteggio di dicembre, meno ciò che è già fatturato', async () => {
  const archivio = archivioEffimero(registro([]), () => {});
  assert.equal(attesoDelMese(archivio.registro, '2027-01'), null);
  await portaFatture(archivio, rapporto([f('a', 7, { mese: '2026-12' })], [mese('2026-12', 1500, 1200)]), 't');
  assert.equal(attesoDelMese(archivio.registro, '2027-01'), 1400);
  assert.equal(previsioneDelMese(archivio.registro, '2027-01').daRendere, 300);
  assert.equal(attesoDelMese(archivio.registro, '2027-05'), null);
});

test('un rapporto con una fattura illeggibile non vale niente, e i campi in più non entrano', () => {
  assert.equal(rapporto([f('a', 7), f('b', 8, { totale: '102' })]), null);
  assert.equal(JSON.stringify(rapporto([f('a', 7, { nome: 'Segreto' })], [{ ...mese('2026-12', 1), nome: 'Segreto' }])).includes('Segreto'), false);
});

test('una fattura arrivata senza incasso si completa quando di là risulta pagata', async () => {
  const archivio = archivioEffimero(registro([]), () => {});
  await portaFatture(archivio, rapporto([f('a', 7, { incassata: null })]), 't1');
  await portaFatture(archivio, rapporto([f('a', 7)]), 't2');
  assert.equal(archivio.registro.fatture.length, 1);
  assert.equal(archivio.registro.fatture[0].incassata, '2026-12-10');
});

test('il margine del mese legge i conteggi e toglie ciò che va reso allo studio', () => {
  const r = registro([{ id: 'x', numero: '9/2026', importo: 50, emessa: '2026-12-28', incassata: null }], { gestionale: { mesi: [{ ...mese('2026-12', 1500, 1200), fatturato: 100 }] } });
  const gennaio = { anno: 2027, mese: 1, totaleLavoro: 200, altreUscite: [] };
  assert.deepEqual(incassoAtteso(r, gennaio, null), { importo: 1650, origine: 'conteggi', daRendere: 300 });
  assert.equal(incassoAtteso(r, { ...gennaio, altreUscite: [{ importo: -300 }] }, null).daRendere, 0);
  assert.equal(incassoAtteso(r, { ...gennaio, mese: 6 }, { lordo: 900 }).origine, 'media');
  const m = margineMese({ ...gennaio, totaleEntrate: 200, quotaFisco: 0, totaleRicorrenti: 0, totaleAltreUscite: 0, ricorrenti: [] }, { oggi: '2027-01-05', atteso: 1650, origine: 'conteggi', quotaPer100: 20, daRendere: 300 });
  assert.equal(m.previsto.resta, 200 + 1450 * 0.8 - 300);
});

test('la quota da rendere viene dai conteggi completi, e la media dei mesi senza conteggio la porta con sé', () => {
  assert.equal(quotaDaRendere(registro([])), null);
  const conteggi = { gestionale: { mesi: [mese('2026-10', 1000, 800), mese('2026-11', 1000, 700), { ...mese('2026-12', 400, 400), incompleto: true }] } };
  const r = registro([], conteggi);
  assert.equal(quotaDaRendere(r), 0.25); // 500 resi su 2000: dicembre è incompleto e non conta
  // Lo studio deve qualcosa: non si rende niente, e la quota non scende sotto zero.
  assert.equal(quotaDaRendere(registro([], { gestionale: { mesi: [mese('2026-11', 1000, 1200)] } })), 0);
  const giugno = { anno: 2027, mese: 6, totaleLavoro: 0, altreUscite: [] };
  assert.deepEqual(incassoAtteso(r, giugno, { lordo: 900 }), { importo: 900, origine: 'media', daRendere: 225 });
  // Con incassi già registrati la media non indovina quanto è già stato reso.
  assert.deepEqual(incassoAtteso(r, { ...giugno, totaleLavoro: 300 }, { lordo: 900 }), { importo: 900, origine: 'media' });
  assert.deepEqual(incassoAtteso(registro([]), giugno, { lordo: 900 }), { importo: 900, origine: 'media' });
});
