import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cadeNelMese, rateRimaste, cassaMese, spesePerConto, proiezione, pianoFinanziamento, rataDelMese, tassoEffettivo,
  eDebito, sembraDebito, inCorso, pesoMensile, guadagniMedi, guadagniPropri, pressioneDebiti, margineMese, saldoConto, regaliAnno,
} from '../src/engine/index.js';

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

test('rate senza piano: si riconoscono dal nome, ma decide chi scrive', () => {
  assert.equal(sembraDebito('Telefono, rate del negozio'), true);
  assert.equal(sembraDebito('Prestito auto'), true);
  assert.equal(sembraDebito('Affitto studio'), false);
  assert.equal(sembraDebito('Pirateria in streaming'), false); // "rate" dentro un'altra parola non conta
  assert.equal(eDebito({ etichetta: 'Affitto', tipo: 'finanziamento' }), true);
  assert.equal(eDebito({ etichetta: 'Rata del divano', debito: false }), false);
  assert.equal(eDebito({ etichetta: 'Zio Paperone', debito: true }), true);
  const trimestrale = { importo: 90, dal: '2026-02', ogniMesi: 3, rate: 4 };
  assert.equal(pesoMensile(trimestrale), 30);
  // in corso anche nei mesi in cui non addebita, fino all'ultima rata (novembre)
  assert.deepEqual([[2026, 1], [2026, 3], [2026, 11], [2026, 12]].map(([a, m]) => inCorso(trimestrale, a, m)), [false, true, true, false]);
  assert.equal(inCorso({ importo: 10, dal: '2026-01', al: '2026-06' }, 2026, 7), false);
});

test('guadagni medi: solo mesi interi, a partire dal primo incasso', () => {
  const fatture = [
    { id: 'a', importo: 1200, incassata: '2026-03-10' },
    { id: 'b', importo: 600, incassata: '2026-05-02' },
    { id: 'c', importo: 900, incassata: '2026-06-20' }, // mese in corso: non entra
    { id: 'd', importo: 400, incassata: null },
  ];
  const media = guadagniMedi(fatture, '2026-06-25', { quota: (f) => f.importo * 0.25 });
  // marzo, aprile (vuoto) e maggio: 1800 in tre mesi
  assert.deepEqual(media, { mesi: 3, dal: '2026-03', al: '2026-05', lordo: 600, netto: 450 });
  assert.equal(guadagniMedi(fatture, '2026-03-25'), null); // nessun mese intero alle spalle
  assert.equal(guadagniMedi([], '2026-06-25'), null);
  // non più di dodici mesi indietro
  const vecchie = [{ importo: 5000, incassata: '2024-01-15' }, { importo: 2400, incassata: '2026-01-15' }];
  assert.deepEqual(guadagniMedi(vecchie, '2026-06-25'), { mesi: 12, dal: '2025-06', al: '2026-05', lordo: 200, netto: 200 });
});

test('pressione delle rate sui guadagni medi', () => {
  const media = { lordo: 2000, netto: 1500 };
  const p = pressioneDebiti(300, media);
  assert.equal(p.suLordo, 0.15);
  assert.equal(p.suNetto, 0.2);
  assert.equal(p.livello, 'seria');
  assert.equal(p.finoAllaSoglia, 200); // un terzo di 1500 è 500
  assert.equal(pressioneDebiti(150, media).livello, 'lieve');
  const grave = pressioneDebiti(650, media);
  assert.equal(grave.livello, 'grave');
  assert.equal(grave.finoAllaSoglia, -150);
  assert.equal(pressioneDebiti(0, media).livello, 'libero');
  assert.deepEqual(pressioneDebiti(300, null), { alMese: 300, suLordo: null, suNetto: null, livello: 'ignota', finoAllaSoglia: null });
});

test('margine di spesa del mese', () => {
  const dati = {
    fatture: [{ id: 'f1', importo: 2000, incassata: '2026-06-03' }],
    ricorrenti: [
      { id: 'affitto', etichetta: 'Affitto', importo: 500, giorno: 5, dal: '2026-01' },
      { id: 'rata', etichetta: 'Rata', importo: 100, giorno: 28, dal: '2026-01' },
    ],
    movimenti: [
      { id: 'm1', data: '2026-06-08', importo: -150, descrizione: 'Spesa' },
      { id: 'm2', data: '2026-06-09', importo: 200, descrizione: 'Regalo della nonna', regalo: true },
      { id: 'm3', data: '2026-06-10', importo: -300, descrizione: 'Prelievo', giroconto: true },
    ],
    quota: (f) => f.importo * 0.25,
  };
  const giugno = cassaMese(2026, 6, dati);
  assert.equal(giugno.totaleEntrate, 2200);
  assert.equal(giugno.totaleLavoro, 2000);
  assert.equal(giugno.totaleRegali, 200);
  assert.equal(giugno.quotaFisco, 500); // sul regalo niente quota per il fisco
  const m = margineMese(giugno, { oggi: '2026-06-21' });
  assert.equal(m.tempo, 'corrente');
  assert.equal(m.fisse, 600);
  assert.equal(m.margine, 1100); // 2200 entrati, 500 al fisco, 600 di uscite fisse
  assert.equal(m.speso, 150); // il prelievo non è una spesa
  assert.equal(m.resta, 950);
  assert.equal(m.giorniRimasti, 10);
  assert.equal(m.alGiorno, 95);
  assert.equal(m.fisseInArrivo, 100); // l'affitto è già passato, la rata del 28 no
  assert.equal(m.previsto, null);
  // con un'entrata attesa di 3000 nel mese: ne mancano 1000, 750 al netto del fisco
  const atteso = margineMese(giugno, { oggi: '2026-06-21', atteso: 3000, origine: 'media', quotaPer100: 25 });
  assert.deepEqual(atteso.previsto, { origine: 'media', atteso: 3000, ancora: 1000, netto: 750, margine: 1850, resta: 1700, alGiorno: 170 });
  assert.equal(margineMese(giugno, { oggi: '2026-06-21', atteso: 1500 }).previsto, null); // già incassato di più
  // un mese passato non ha giorni davanti, uno futuro li ha tutti
  assert.equal(margineMese(giugno, { oggi: '2026-07-02' }).giorniRimasti, 0);
  const luglio = margineMese(cassaMese(2026, 7, dati), { oggi: '2026-06-21' });
  assert.equal(luglio.tempo, 'futuro');
  assert.equal(luglio.margine, -600);
  assert.equal(luglio.usato, 1);
  assert.equal(luglio.alGiorno, 0);
});

test('contante: saldo con regali, spese, prelievi e fatture incassate in contanti', () => {
  const tasca = { id: 'tasca', tipo: 'contante', saldoIniziale: 50 };
  const registro = {
    fatture: [
      { id: 'f1', importo: 70, incassata: '2026-06-03', conto: 'tasca' },
      { id: 'f2', importo: 90, incassata: null, conto: 'tasca' }, // non ancora incassata
      { id: 'f3', importo: 500, incassata: '2026-06-04' }, // sul conto
    ],
    movimenti: [
      { id: 'm1', data: '2026-06-05', importo: 100, descrizione: 'Regalo', conto: 'tasca', regalo: true },
      { id: 'm2', data: '2026-06-06', importo: -30, descrizione: 'Pizza', conto: 'tasca' },
      { id: 'm3', data: '2026-06-07', importo: -200, descrizione: 'Prelievo', conto: 'cc', giroconto: true, verso: 'tasca' },
      { id: 'm4', data: '2026-06-08', importo: -40, descrizione: 'Versamento in banca', conto: 'tasca', giroconto: true },
      { id: 'm5', data: '2026-06-09', importo: -15, descrizione: 'Caffè', conto: 'cc' },
    ],
  };
  assert.equal(saldoConto(tasca, registro), 350); // 50 + 70 + 100 - 30 + 200 - 40
  assert.equal(saldoConto({ id: 'vuoto' }, {}), 0);
  assert.deepEqual(regaliAnno(registro.movimenti, 2026), { voci: [registro.movimenti[0]], totale: 100 });
  assert.equal(regaliAnno(registro.movimenti, 2025).totale, 0);
});

test('guadagni propri: la parte resa esce dal lordo e dal netto, il fisco resta sull\'intero incassato', () => {
  const media = { mesi: 12, dal: '2025-06', al: '2026-05', lordo: 2000, netto: 1500 };
  assert.equal(guadagniPropri(media, 0), media);
  assert.equal(guadagniPropri(media, null), media);
  assert.equal(guadagniPropri(null, 0.2), null);
  const propri = guadagniPropri(media, 0.2);
  assert.deepEqual(propri, { mesi: 12, dal: '2025-06', al: '2026-05', incassato: 2000, resa: 400, lordo: 1600, netto: 1100 });
  // Le stesse rate stringono di più su ciò che resta davvero.
  assert.equal(pressioneDebiti(330, media).livello, 'seria');
  assert.equal(pressioneDebiti(330, propri).suNetto, 0.3);
  assert.equal(pressioneDebiti(400, propri).livello, 'grave');
});

test('margine di spesa: ciò che va reso pesa man mano che il mese incassa', () => {
  const mese = (lavoro) => ({ anno: 2027, mese: 1, totaleEntrate: lavoro, totaleLavoro: lavoro, quotaFisco: 0, totaleRicorrenti: 0, totaleAltreUscite: 0, ricorrenti: [] });
  const con = (lavoro, oggi = '2027-01-10') => margineMese(mese(lavoro), { oggi, atteso: 1000, origine: 'conteggi', quotaPer100: 20, daRendere: 300 });
  // Niente ancora entrato: tutto il reso sta nella stima.
  assert.equal(con(0).margine, 0);
  assert.equal(con(0).daRendere, undefined);
  assert.equal(con(0).previsto.daRendere, 300);
  assert.equal(con(0).previsto.resta, 500); // 1000 attesi, 200 al fisco, 300 resi
  // Metà entrata: metà del reso è già tolta, l'altra metà sta nella stima.
  assert.equal(con(500).daRendere, 150);
  assert.equal(con(500).margine, 350);
  assert.equal(con(500).previsto.daRendere, 150);
  assert.equal(con(500).previsto.resta, 600); // 350 + 400 netti - 150
  // Tutto entrato: la stima non c'è più e il reso è tolto per intero.
  assert.equal(con(1000).previsto, null);
  assert.equal(con(1000).daRendere, 300);
  assert.equal(con(1000).resta, 700);
  // Un mese chiuso racconta ciò che è successo: niente stime.
  assert.equal(con(1000, '2027-02-03').resta, 1000);
});
