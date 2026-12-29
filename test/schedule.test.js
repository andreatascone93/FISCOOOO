import test from 'node:test';
import assert from 'node:assert/strict';
import { accontiImposta, scadenze, totaleDaPagare, daAccantonare, primoFeriale } from '../src/engine/index.js';

const profili = { 2024: { cassa: 'enpap', coefficiente: 'professionali', aliquota: 0.05 } };
const conLordo = (anno, importo) => ({ importo, incassata: `${anno}-06-15` });

test('le scadenze di sabato e domenica slittano al lunedì', () => {
  assert.equal(primoFeriale('2025-11-30'), '2025-12-01');
  assert.equal(primoFeriale('2026-11-30'), '2026-11-30');
  assert.equal(primoFeriale('2026-02-28'), '2026-03-02');
});

test('acconti imposta: nessuno, rata unica o due rate secondo le soglie', () => {
  // imposta 2026 = lordo x 0,78 x 5%
  const nessuno = { profili, fatture: [conLordo(2026, 1000)] }; // 39,00
  assert.deepEqual(accontiImposta(2027, nessuno), []);
  const unica = { profili, fatture: [conLordo(2026, 5000)] }; // 195,00
  assert.deepEqual(accontiImposta(2027, unica).map((r) => [r.data, r.importo, r.rata]), [['2027-11-30', 195, 'unica']]);
  const due = { profili, fatture: [conLordo(2026, 20001)] }; // 780,04
  assert.deepEqual(accontiImposta(2027, due).map((r) => [r.data, r.importo]), [['2027-06-30', 390.02], ['2027-11-30', 390.02]]);
});

test('metodo previsionale: gli acconti seguono la previsione inserita', () => {
  const dati = { profili: { ...profili, 2027: { cassa: 'enpap', metodoAcconti: 'previsionale', previsionale: { imposta: 100 } } }, fatture: [conLordo(2026, 20000)] };
  assert.deepEqual(accontiImposta(2027, dati).map((r) => r.importo), [100]);
});

test('scadenze di un anno: cosa, quando, per quale anno', () => {
  const dati = {
    profili,
    fatture: [conLordo(2025, 10000), conLordo(2026, 20000)],
    versamenti: [
      { data: '2026-03-02', tipo: 'previdenza-acconto', cassa: 'enpap', annoRif: 2025, importo: 1052 },
      { data: '2026-11-30', tipo: 'imposta-acconto', annoRif: 2026, importo: 390 },
    ],
  };
  // imposta 2026 = (20.000 x 0,78 - 1.052 di contributi versati nel 2026) x 5% = 727,40; saldo = 727,40 - 390
  const voci = scadenze(2027, dati, '2026-12-22');
  assert.deepEqual(voci.map((v) => [v.data, v.etichetta, v.annoRif, v.importo, v.stato]), [
    ['2027-03-01', 'Acconto ENPAP', 2026, 1052, 'prossima'],
    ['2027-06-30', 'Saldo imposta sostitutiva', 2026, 337.4, 'futura'],
    ['2027-06-30', 'I acconto imposta sostitutiva', 2027, 363.7, 'futura'],
    ['2027-10-01', 'Saldo ENPAP', 2026, 1038, 'futura'],
    ['2027-11-30', 'II acconto imposta sostitutiva', 2027, 363.7, 'futura'],
  ]);
  assert.equal(voci[0].giorniMancanti, 69);
  assert.equal(totaleDaPagare(voci), 3154.8);
  assert.equal(daAccantonare(dati, '2026-12-22').totale, 3154.8);
});

test('un versamento registrato chiude la scadenza e la proroga di luglio 2026 è applicata', () => {
  const dati = {
    profili,
    fatture: [conLordo(2025, 20000), conLordo(2026, 20000)],
    versamenti: [{ data: '2026-07-18', tipo: 'imposta-saldo', annoRif: 2025, importo: 780 }],
  };
  const voci = scadenze(2026, dati, '2026-08-01');
  const saldo = voci.find((v) => v.tipo === 'imposta-saldo');
  assert.equal(saldo.data, '2026-07-20');
  assert.equal(saldo.stato, 'pagata');
  assert.equal(saldo.pagataIl, '2026-07-18');
  const primo = voci.find((v) => v.tipo === 'imposta-acconto' && v.rata === 1);
  assert.equal(primo.stato, 'scaduta');
});

test('un saldo che copre tutto il dovuto assorbe l\'acconto ENPAP mai registrato', () => {
  const dati = {
    profili,
    fatture: [conLordo(2025, 1000)],
    versamenti: [{ data: '2026-10-01', tipo: 'previdenza-saldo', cassa: 'enpap', annoRif: 2025, importo: 1052 }],
  };
  const voci = scadenze(2026, dati, '2026-12-22').filter((v) => v.cassa === 'enpap');
  assert.deepEqual(voci.map((v) => [v.etichetta, v.stato]), [['Saldo ENPAP', 'pagata']]);
});

test('acconti versati in eccesso diventano un credito', () => {
  const dati = {
    profili,
    fatture: [conLordo(2026, 5000)],
    versamenti: [{ data: '2026-11-30', tipo: 'imposta-acconto', annoRif: 2026, importo: 300 }],
  };
  const credito = scadenze(2027, dati, '2026-12-22').find((v) => v.tipo === 'imposta-saldo');
  assert.equal(credito.importo, -105);
  assert.equal(credito.stato, 'credito');
});

test('Gestione Separata: saldo e due acconti dell\'80%', () => {
  const gs = { 2024: { cassa: 'gestione-separata', coefficiente: 'professionali', aliquota: 0.05 } };
  const voci = scadenze(2027, { profili: gs, fatture: [conLordo(2026, 20000)] }, '2026-12-22').filter((v) => v.cassa === 'gestione-separata');
  assert.deepEqual(voci.map((v) => [v.data, v.etichetta, v.annoRif, v.importo]), [
    ['2027-06-30', 'Saldo Gestione Separata', 2026, 4066.92],
    ['2027-06-30', 'I acconto Gestione Separata', 2027, 1626.77],
    ['2027-11-30', 'II acconto Gestione Separata', 2027, 1626.77],
  ]);
});

test('nessun saldo ENPAP a zero quando l\'acconto copre già il dovuto, e niente debiti fantasma per l\'anno prima dell\'inizio', () => {
  const dati = {
    profili: { 2026: { cassa: 'enpap', coefficiente: 'professionali', aliquota: 0.05 } },
    fatture: [conLordo(2026, 1000)],
    versamenti: [{ data: '2027-03-01', tipo: 'previdenza-acconto', cassa: 'enpap', annoRif: 2026, importo: 1052 }],
  };
  assert.deepEqual(scadenze(2026, dati, '2026-12-22'), []);
  const voci = scadenze(2027, dati, '2027-03-10');
  assert.deepEqual(voci.filter((v) => v.cassa === 'enpap').map((v) => [v.etichetta, v.stato]), [['Acconto ENPAP', 'pagata']]);
});

test("ENPAP: per l'anno di iscrizione niente acconto, tutto a saldo; il primo acconto arriva l'anno dopo", () => {
  const dati = {
    profili: { 2025: { cassa: 'enpap', coefficiente: 'professionali', aliquota: 0.05 } },
    impostazioni: { inizioAttivita: 2025, inizioEnpap: 2025 },
    fatture: [conLordo(2025, 10000), conLordo(2026, 20000)],
  };
  // contributi 2025 = 856 di soggettivo minimo (il 10% sarebbe 780) + 200 di integrativo + 130 = 1.186
  const nel2026 = scadenze(2026, dati, '2026-01-10').filter((v) => v.cassa === 'enpap');
  assert.deepEqual(nel2026.map((v) => [v.data, v.etichetta, v.annoRif, v.importo]), [['2026-10-01', 'Saldo ENPAP', 2025, 1186]]);
  assert.match(nel2026[0].nota, /niente acconto/);
  // nel 2027: acconto per il 2026 (i minimi, 1.052, più alti del 70% dell'anno prima) e poi il saldo di 2.090
  const nel2027 = scadenze(2027, dati, '2026-12-29').filter((v) => v.cassa === 'enpap');
  assert.deepEqual(nel2027.map((v) => [v.data, v.etichetta, v.annoRif, v.importo]), [
    ['2027-03-01', 'Acconto ENPAP', 2026, 1052],
    ['2027-10-01', 'Saldo ENPAP', 2026, 1038],
  ]);
  assert.match(nel2027[0].nota, /primo acconto/);
  // senza l'anno di iscrizione l'acconto resta, come prima
  const senza = scadenze(2026, { ...dati, impostazioni: {} }, '2026-01-10').filter((v) => v.cassa === 'enpap');
  assert.deepEqual(senza.map((v) => v.etichetta), ['Acconto ENPAP', 'Saldo ENPAP']);
});

test('un acconto in ritardo non si conta due volte: prima resta dovuto, poi confluisce nel saldo', () => {
  const dati = { profili, fatture: [conLordo(2025, 10000), conLordo(2026, 20000)] };
  // contributi 2026 = 1.560 + 400 + 130 = 2.090; acconto del 1° marzo 2027 = 1.052, mai registrato
  const inRitardo = scadenze(2027, dati, '2027-05-01').filter((v) => v.cassa === 'enpap');
  assert.deepEqual(inRitardo.map((v) => [v.etichetta, v.importo, v.stato]), [['Acconto ENPAP', 1052, 'scaduta'], ['Saldo ENPAP', 1038, 'futura']]);
  const dopoIlSaldo = scadenze(2027, dati, '2027-10-05').filter((v) => v.cassa === 'enpap');
  assert.deepEqual(dopoIlSaldo.map((v) => [v.etichetta, v.importo, v.stato]), [['Saldo ENPAP', 2090, 'scaduta']]);
});

test('i versamenti chiudono la scadenza più vicina, e quelli fuori piano restano scritti', () => {
  const dati = {
    profili: { 2024: { cassa: 'nessuna', coefficiente: 'professionali', aliquota: 0.05 } },
    fatture: [conLordo(2024, 20000), conLordo(2025, 20000)],
    versamenti: [
      { id: 'a', data: '2025-12-01', tipo: 'imposta-acconto', annoRif: 2025, importo: 400 },
      { id: 'b', data: '2025-09-10', tipo: 'previdenza-acconto', cassa: 'gestione-separata', annoRif: 2025, importo: 600 },
    ],
  };
  // imposta 2024 = 780: due acconti da 390 nel 2025; ne è stato versato uno solo, a dicembre
  const voci = scadenze(2025, dati, '2026-12-29');
  assert.deepEqual(voci.map((v) => [v.data, v.etichetta, v.importo, v.stato]), [
    ['2025-06-30', 'Saldo imposta sostitutiva', 780, 'scaduta'],
    ['2025-09-10', 'Acconto Gestione Separata', 600, 'pagata'],
    ['2025-12-01', 'II acconto imposta sostitutiva', 400, 'pagata'],
  ]);
  assert.equal(voci[1].fuoriPiano, true);
  assert.equal(voci[2].versamento, 'a');
  // il primo acconto, mai versato, non è più un debito a sé: il saldo 2025 lo ha già dentro
  const saldo = scadenze(2026, dati, '2026-12-29').find((v) => v.tipo === 'imposta-saldo');
  assert.equal(saldo.importo, 350); // (15.600 - 600 di contributi versati nel 2025) x 5% = 750; meno i 400 versati
  // un solo versamento che copre entrambe le rate le chiude tutte e due
  const insieme = { ...dati, versamenti: [{ id: 'c', data: '2025-11-28', tipo: 'imposta-acconto', annoRif: 2025, importo: 780 }] };
  const acconti = scadenze(2025, insieme, '2025-12-10').filter((v) => v.tipo === 'imposta-acconto');
  assert.deepEqual(acconti.map((v) => [v.etichetta, v.importo, v.stato]), [['II acconto imposta sostitutiva', 780, 'pagata']]);
});
