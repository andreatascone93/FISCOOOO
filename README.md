# FISCOOOO

Gestionale fiscale personale per chi lavora con partita IVA in regime forfettario.
Dice quanto mettere da parte su ogni incasso, quando si paga e per quale anno, e
tiene la cassa del mese con le uscite ricorrenti e le carte. La veste è la Cripta:
horror elegante, numeri sempre leggibili.

## Cosa fa

Sette schermate, una alla volta, con l'indice a fianco (in alto sugli schermi stretti).
Il polso della cassa, con il margine che resta nel mese, è in vista su tutte.

- **Il tributo**: imposta sostitutiva (5% o 15%), coefficiente di redditività,
  contributi (ENPAP, Gestione Separata INPS, altra cassa o nessuna), principio di
  cassa, deduzione dei contributi versati nell'anno.
- **Le scadenze**: saldo e acconti con le date di legge (metodo storico o
  previsionale), codici tributo F24, anno di riferimento di ogni versamento.
  Per l'anno di iscrizione all'ENPAP non c'è acconto: tutto a saldo. Un acconto
  mai versato non si conta due volte: quando arriva il saldo, è il saldo a chiederlo.
  Ciò che è stato versato resta scritto anche se non corrisponde a una scadenza prevista.
- **La cassa del mese**: entrate, eventi ricorrenti (affitti, abbonamenti), rate
  dei finanziamenti, altre uscite, quota da tenere per il fisco, ciò che resta.
  Il **margine di spesa** dice quanto si può ancora spendere nel mese, tolte la quota
  per il fisco e le uscite fisse, e quanto fa al giorno; per i mesi che devono ancora
  venire è una stima sulla media degli incassi.
- **La pressione**: quanto pesano le rate sui guadagni medi degli ultimi dodici mesi,
  al netto e al lordo del fisco, con la soglia di un terzo. Contano anche le rate
  rimaste tra gli eventi ricorrenti senza un piano: si riconoscono dal nome, e una spunta decide.
- **Contante e regali**: il contante è un conto di cui si tiene il saldo, tra regali,
  prelievi, spese e compensi pagati a mano. Un regalo entra nella cassa e nel margine
  ma non è reddito: niente imposta, niente contributi.
- **Le catene**: i finanziamenti. Si scrivono importo finanziato, numero di rate e
  rata; l'app conta rate pagate, residuo, costo, tasso effettivo e mese dell'ultima rata.
- **Le carte**: ogni conto o carta ha il suo arcano e il suo budget. Gli estratti
  conto in CSV si importano e i movimenti vengono riconosciuti da soli: giroconti,
  tributi, ricorrenti, incassi di fatture.
- **La banca**: con il [servizio privato](servizio-banca/README.md) i movimenti entrano da soli e il telefono avvisa
  quando arriva un accredito. Una carta di credito si può contare quando il conto la paga, senza contare due volte
  gli abbonamenti che contiene; se la si collega direttamente, contano le singole spese.
- **Il patto**: le regole fiscali anno per anno. Si sceglie, non si spiega.
  Con l'anno di apertura della partita IVA e quello di iscrizione alla cassa l'app
  sa in che anno ci si trova: il 5% finisce da solo dopo il quinto anno, il minimo
  ENPAP ridotto dopo il terzo.
- **L'app**: dall'app di Claude per computer la pagina si installa come applicazione, con
  finestra, icona e menu suoi; sull'icona compaiono i giorni alla prossima scadenza quando
  sono trenta o meno.

## Dove stanno i dati

In questo repository non c'è nessun dato personale, e non deve entrarci.
I dati d'esempio sono inventati.

- Pubblicata come pagina privata, l'app salva il registro nell'archivio privato
  di chi la apre.
- Aperta altrove, salva nel browser (`localStorage`).
- Dal patto si può esportare e importare tutto il registro in un file.

## Com'è fatta

Nessuna dipendenza e nessuna compilazione: HTML, CSS e moduli JavaScript.

```
index.html
src/engine/   calcoli puri: regole, imposta, scadenze, cassa, lettura CSV, abbinamento
src/app/      schermate, finestre, archivio, illustrazioni, app da scrivania
src/styles/   la Cripta
test/         prove del motore
servizio-banca/  il servizio che legge le banche (Cloudflare Workers), indipendente dall'app
```

Le regole dell'anno (aliquote, minimi, scadenze, proroghe) stanno in
`src/engine/rules.js`: è l'unico file da aggiornare quando cambia la legge.

## Provarla

```
python3 -m http.server 8765    # poi http://127.0.0.1:8765
npm test                       # node --test, Node 20 o successivo
```

## Limiti

- Il regime ordinario non è calcolato.
- Il collegamento con la banca passa da un servizio da accendere a parte (`servizio-banca/`); senza, i movimenti entrano da file.
- Le cifre sono calcoli, non una dichiarazione: prima di versare vale sempre il
  controllo del commercialista.
