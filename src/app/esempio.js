// Un registro inventato, per provare il gestionale senza scrivere niente di vero.
// Nessuna di queste cifre appartiene a una persona reale.

/** @param {number} anno l'anno in corso: l'esempio copre quello e il precedente */
export function registroEsempio(anno) {
  const prima = anno - 1;
  const fatture = [];
  const importi = [320, 180, 450, 260, 90, 610, 240, 380, 150, 520, 275, 430, 198, 340, 85, 560, 310, 225];
  importi.forEach((importo, i) => {
    const a = i < 8 ? prima : anno;
    const n = i < 8 ? i + 1 : i - 7;
    const mese = i < 8 ? 2 + i : 1 + Math.floor(((i - 8) * 11) / 10);
    const giorno = 3 + ((i * 7) % 23);
    const emessa = `${a}-${String(Math.min(12, mese)).padStart(2, '0')}-${String(giorno).padStart(2, '0')}`;
    fatture.push({ id: `es-f${i + 1}`, numero: `${n}/${a}`, emessa, incassata: emessa, importo });
  });
  fatture.push({ id: 'es-f97', numero: `11/${anno}`, emessa: `${anno}-12-02`, incassata: `${anno}-12-02`, importo: 640 });
  fatture.push({ id: 'es-f98', numero: `12/${anno}`, emessa: `${anno}-12-09`, incassata: `${anno}-12-11`, importo: 480, conto: 'es-tasca' });
  fatture.push({ id: 'es-f99', numero: `13/${anno}`, emessa: `${anno}-12-10`, incassata: null, importo: 300 });

  return {
    profili: { [prima]: { regime: 'forfettario', aliquota: 0.05, coefficiente: 'professionali', cassa: 'enpap', metodoAcconti: 'storico', enpap: { aliquotaSoggettivo: 0.1, riduzione: 'nuovi-iscritti' } } },
    fatture,
    versamenti: [
      // L'anno prima è quello di iscrizione all'ENPAP: niente acconto, tutto a saldo il 1° ottobre.
      { id: 'es-v1', data: `${anno}-10-01`, tipo: 'previdenza-saldo', cassa: 'enpap', annoRif: prima, importo: 482 },
      { id: 'es-v2', data: `${anno}-06-30`, tipo: 'imposta-saldo', annoRif: prima, importo: 91.26 },
      { id: 'es-v3', data: `${anno}-11-30`, tipo: 'imposta-acconto', annoRif: anno, importo: 98.67 },
    ],
    conti: [
      { id: 'es-cc', nome: 'Conto corrente', descrizione: 'Affitti, rate e finanziamenti', arcano: 'torre', tipo: 'conto' },
      { id: 'es-carta', nome: 'Carta di tutti i giorni', descrizione: 'Le spese quotidiane', arcano: 'ruota', tipo: 'carta', budget: 300 },
      { id: 'es-credito', nome: 'Carta di credito', descrizione: 'Abbonamenti e patti ricorrenti', arcano: 'diavolo', tipo: 'carta', budget: 120 },
      { id: 'es-tasca', nome: 'Contante', descrizione: 'Le spese spicciole', arcano: 'denari', tipo: 'contante', saldoIniziale: 60 },
    ],
    ricorrenti: [
      { id: 'es-r1', etichetta: 'Affitto dello studio', importo: 420, giorno: 5, dal: `${prima}-01`, conto: 'es-cc' },
      { id: 'es-r2', tipo: 'finanziamento', etichetta: 'Stampante nuova', finanziato: 240, importo: 20.9, giorno: 15, dal: `${anno}-06`, rate: 12, conto: 'es-cc' },
      { id: 'es-r6', tipo: 'finanziamento', etichetta: 'Arredi dello studio', finanziato: 900, importo: 27.4, giorno: 10, dal: `${prima}-04`, rate: 36, conto: 'es-cc' },
      { id: 'es-r3', etichetta: 'Palestra', importo: 39, giorno: 1, dal: `${prima}-09`, conto: 'es-credito' },
      { id: 'es-r4', etichetta: 'Musica e film', importo: 24.98, giorno: 12, dal: `${prima}-01`, conto: 'es-credito' },
      { id: 'es-r5', etichetta: 'Telefono', importo: 9.99, giorno: 20, dal: `${prima}-01`, conto: 'es-carta' },
      // Una rata rimasta tra gli eventi ricorrenti, senza piano: conta nella pressione, ma non si sa quando finisce.
      { id: 'es-r7', etichetta: 'Divano, rate del negozio', importo: 12.9, giorno: 18, dal: `${anno}-09`, conto: 'es-cc' },
    ],
    movimenti: [
      { id: 'es-m1', data: `${anno}-12-03`, importo: -23.4, descrizione: 'Supermercato', conto: 'es-carta', origine: 'esempio' },
      { id: 'es-m2', data: `${anno}-12-09`, importo: -61, descrizione: 'Libreria', conto: 'es-carta', origine: 'esempio' },
      { id: 'es-m3', data: `${anno}-12-12`, importo: -24.98, descrizione: 'Musica e film', conto: 'es-credito', origine: 'esempio', ricorrente: 'es-r4', competenza: `${anno}-12` },
      { id: 'es-m4', data: `${anno}-12-14`, importo: -37.5, descrizione: 'Trattoria', conto: 'es-carta', origine: 'esempio' },
      // Il contante: un regalo (non è reddito), un prelievo dal conto e una spesa al mercato.
      { id: 'es-m5', data: `${anno}-12-06`, importo: 150, descrizione: 'Regalo di compleanno', conto: 'es-tasca', origine: 'esempio', regalo: true },
      { id: 'es-m6', data: `${anno}-12-08`, importo: -100, descrizione: 'Prelievo allo sportello', conto: 'es-cc', origine: 'esempio', giroconto: true, verso: 'es-tasca' },
      { id: 'es-m7', data: `${anno}-12-10`, importo: -18.5, descrizione: 'Mercato', conto: 'es-tasca', origine: 'esempio' },
    ],
    impostazioni: { inizioAttivita: prima, inizioEnpap: prima },
  };
}
