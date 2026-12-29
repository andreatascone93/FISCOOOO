import test from 'node:test';
import assert from 'node:assert/strict';
import { calcolaAnno, quotaPer100, quotaTeoricaPer100, profiloAnno, primoAnnoAttivo, storiaAnno } from '../src/engine/index.js';

// Tutti i dati dei test sono inventati.
const enpap2026 = { 2026: { cassa: 'enpap', coefficiente: 'professionali', aliquota: 0.05 } };

test('forfettario con ENPAP: imposta, contributi e netto', () => {
  const c = calcolaAnno(2026, { profili: enpap2026, fatture: [{ importo: 20000, incassata: '2026-05-10' }] });
  assert.equal(c.lordo, 20000);
  assert.equal(c.redditoNetto, 15600);
  assert.deepEqual(c.previdenza[0], { cassa: 'enpap', soggettivo: 1560, integrativo: 400, maternita: 130, totale: 2090, minimo: 1052, stimato: false });
  assert.equal(c.imposta, 780);
  assert.equal(c.totaleDovuto, 2870);
  assert.equal(c.netto, 17130);
});

test('conta solo ciò che è incassato nell\'anno', () => {
  const fatture = [
    { importo: 1000, incassata: '2026-01-05' },
    { importo: 500, emessa: '2026-12-20', incassata: '2027-01-03' },
    { importo: 300, emessa: '2026-12-28', incassata: null },
  ];
  assert.equal(calcolaAnno(2026, { profili: enpap2026, fatture }).lordo, 1000);
  assert.equal(calcolaAnno(2027, { profili: enpap2026, fatture }).lordo, 500);
});

test('ENPAP applica i minimi, pieni o ridotti', () => {
  const fatture = [{ importo: 1000, incassata: '2026-03-01' }];
  assert.equal(calcolaAnno(2026, { profili: enpap2026, fatture }).previdenzaDovuta, 856 + 66 + 130);
  const ridotto = { 2026: { ...enpap2026[2026], enpap: { riduzione: 'nuovi-iscritti' } } };
  assert.equal(calcolaAnno(2026, { profili: ridotto, fatture }).previdenzaDovuta, 286 + 66 + 130);
});

test('la previdenza versata nell\'anno riduce l\'imponibile', () => {
  const dati = {
    profili: enpap2026,
    fatture: [{ importo: 20000, incassata: '2026-05-10' }],
    versamenti: [
      { data: '2026-10-01', tipo: 'previdenza-saldo', cassa: 'enpap', annoRif: 2025, importo: 1000 },
      { data: '2026-11-30', tipo: 'imposta-acconto', annoRif: 2026, importo: 300 },
    ],
  };
  const c = calcolaAnno(2026, dati);
  assert.equal(c.previdenzaDedotta, 1000);
  assert.equal(c.imponibile, 14600);
  assert.equal(c.imposta, 730);
  assert.equal(c.saldoImposta, 430);
  assert.equal(c.cassa, 20000 - 1300);
});

test('un versamento compensato con un credito pesa sulla cassa solo per la parte pagata', () => {
  const dati = {
    profili: enpap2026,
    fatture: [{ importo: 5000, incassata: '2026-05-10' }],
    versamenti: [{ data: '2026-11-30', tipo: 'imposta-acconto', annoRif: 2026, importo: 200, compensato: 80 }],
  };
  const c = calcolaAnno(2026, dati);
  assert.equal(c.accontiImpostaVersati, 200);
  assert.equal(c.versatoNellAnno, 120);
});

test('Gestione Separata: aliquota sul reddito, con massimale', () => {
  const profili = { 2026: { cassa: 'gestione-separata', coefficiente: 'professionali', aliquota: 0.15 } };
  const c = calcolaAnno(2026, { profili, fatture: [{ importo: 20000, incassata: '2026-02-02' }] });
  assert.equal(c.previdenzaDovuta, 4066.92);
  assert.equal(c.imposta, 2340);
  const ricco = calcolaAnno(2026, { profili, fatture: [{ importo: 200000, incassata: '2026-02-02' }] });
  assert.equal(ricco.previdenza[0].base, 122295);
});

test('anno misto: ogni fattura può avere cassa e coefficiente propri', () => {
  const fatture = [
    { importo: 8000, incassata: '2026-03-01', cassa: 'gestione-separata', coefficiente: 'altre' },
    { importo: 12000, incassata: '2026-09-01' },
  ];
  const c = calcolaAnno(2026, { profili: enpap2026, fatture });
  assert.equal(c.redditoNetto, 8000 * 0.67 + 12000 * 0.78);
  assert.deepEqual(c.previdenza.map((p) => p.cassa).sort(), ['enpap', 'gestione-separata']);
  assert.equal(c.previdenza.find((p) => p.cassa === 'gestione-separata').totale, 1397.35);
});

test('il profilo di un anno eredita dall\'ultimo anno definito', () => {
  const p = profiloAnno({ 2024: { cassa: 'gestione-separata' }, 2026: { cassa: 'enpap', aliquota: 0.15 } }, 2025);
  assert.equal(p.cassa, 'gestione-separata');
  assert.equal(profiloAnno({ 2024: { cassa: 'gestione-separata' }, 2026: { cassa: 'enpap', aliquota: 0.15 } }, 2027).aliquota, 0.15);
});

test('quota da accantonare su 100 € in più', () => {
  const dati = { profili: enpap2026, fatture: [{ importo: 20000, incassata: '2026-05-10' }] };
  assert.equal(quotaPer100(2026, dati), 13.7);
  assert.equal(quotaTeoricaPer100(profiloAnno(enpap2026, 2026)), 13.7);
  // Sotto i minimi ENPAP cento euro in più costano solo l'imposta.
  assert.equal(quotaPer100(2026, { profili: enpap2026, fatture: [{ importo: 500, incassata: '2026-05-10' }] }), 3.9);
});

test('il regime ordinario è dichiarato come non ancora calcolato', () => {
  assert.throws(() => calcolaAnno(2026, { profili: { 2026: { regime: 'ordinario' } }, fatture: [] }), /non ancora calcolato/);
});

test('prima dell\'inizio dell\'attività non si deve niente, nemmeno i minimi', () => {
  const dati = { profili: enpap2026, fatture: [{ importo: 1000, incassata: '2026-03-01' }] };
  assert.equal(primoAnnoAttivo(dati), 2026);
  assert.equal(calcolaAnno(2025, dati).totaleDovuto, 0);
  assert.equal(calcolaAnno(2027, dati).previdenzaDovuta, 856 + 66 + 130);
  assert.equal(calcolaAnno(2026, { profili: {}, fatture: [] }).totaleDovuto, 0);
  // una fattura più vecchia del primo profilo anticipa l'inizio e usa le regole del primo profilo
  const prima = { profili: { 2026: { cassa: 'gestione-separata', coefficiente: 'altre' } }, fatture: [{ importo: 1000, incassata: '2025-05-01' }] };
  assert.equal(primoAnnoAttivo(prima), 2025);
  assert.equal(profiloAnno(prima.profili, 2025).cassa, 'gestione-separata');
  assert.equal(calcolaAnno(2025, prima).previdenzaDovuta, 174.67);
});

test('la storia: in che anno di attività e di iscrizione ci si trova', () => {
  const s = storiaAnno({ inizioAttivita: 2024, inizioEnpap: 2025 }, 2026);
  assert.equal(s.annoAttivita, 3);
  assert.equal(s.annoEnpap, 2);
  assert.equal(s.startupFinoAl, 2028);
  assert.equal(s.ridottoFinoAl, 2027);
  assert.equal(storiaAnno({ inizioAttivita: 2024 }, 2023).annoAttivita, null);
  assert.equal(storiaAnno({}, 2026).annoAttivita, null);
  assert.equal(storiaAnno({ inizioAttivita: 'boh' }, 2026).inizioAttivita, null);
});

test('le agevolazioni a tempo finiscono da sole, ma una scelta fatta apposta resta', () => {
  const storia = { inizioAttivita: 2024, inizioEnpap: 2025 };
  const scelte = { 2025: { aliquota: 0.05, cassa: 'enpap', enpap: { riduzione: 'nuovi-iscritti' } } };
  // 5% fino al quinto anno (2028), minimo ridotto fino al terzo anno di iscrizione (2027)
  assert.equal(profiloAnno(scelte, 2027, storia).enpap.riduzione, 'nuovi-iscritti');
  assert.equal(profiloAnno(scelte, 2028, storia).enpap.riduzione, 'nessuna');
  assert.equal(profiloAnno(scelte, 2028, storia).aliquota, 0.05);
  assert.equal(profiloAnno(scelte, 2029, storia).aliquota, 0.15);
  assert.deepEqual(profiloAnno(scelte, 2029, storia).automatico, { aliquota: true, riduzione: true });
  // senza storia non cambia niente
  assert.equal(profiloAnno(scelte, 2029).aliquota, 0.05);
  // una scelta fatta dopo la scadenza è voluta: non si tocca
  const voluta = { ...scelte, 2029: { aliquota: 0.05, cassa: 'enpap', enpap: { riduzione: 'nuovi-iscritti' } } };
  assert.equal(profiloAnno(voluta, 2030, storia).aliquota, 0.05);
  assert.equal(profiloAnno(voluta, 2030, storia).automatico, undefined);
  // senza nessuna scelta valgono i predefiniti, e anche quelli seguono la storia
  assert.equal(profiloAnno({}, 2028, storia).aliquota, 0.05);
  assert.equal(profiloAnno({}, 2029, storia).aliquota, 0.15);
  // il calcolo dell'anno usa la stessa regola
  const dati = { profili: scelte, impostazioni: storia, fatture: [{ importo: 10000, incassata: '2029-05-10' }] };
  assert.equal(calcolaAnno(2029, dati).imposta, 1170); // 10.000 x 0,78 x 15%
});
