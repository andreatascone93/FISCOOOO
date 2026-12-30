# FISCOOOO banca

Il servizio privato che legge i movimenti di conto e carte e li passa a FISCOOOO. Appartiene a una persona sola:
gira nel suo account Cloudflare, con la sua chiave. Legge soltanto, non può muovere denaro.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/andreatascone93/FISCOOOO/tree/main/servizio-banca)

## Accenderlo

1. **Metti il servizio su Cloudflare.** Premi il bottone qui sopra, entra (o registrati: basta il piano gratuito) e collega GitHub.
   Alla voce `PAROLA` inventa una parola d'ordine di almeno 14 caratteri e conservala. Alla fine apri l'indirizzo
   che finisce con `workers.dev`.
2. **Crea la chiave su Enable Banking.** La pagina del servizio dice che cosa scrivere e dove caricare il file `.pem`.
   Su Enable Banking va premuto anche "Activate by linking accounts": senza, l'applicazione non vede nessun conto.
3. **Collega le banche** dalla pagina del servizio. Lì si vede subito quali tra Mediolanum, Revolut e American Express ci sono.
4. **Accendi gli avvisi** e aggiungi il canale nell'app gratuita [ntfy](https://ntfy.sh) del telefono.
5. **In Claude**, Impostazioni, Connettori, aggiungi un connettore personalizzato: nome `FISCOOOO banca`,
   indirizzo quello del servizio con `/mcp` in fondo.

## Che cosa fa

- Quattro volte al giorno (7, 11, 15 e 19 d'inverno, un'ora dopo d'estate) legge i movimenti. È il massimo che molte
  banche concedono senza una persona davanti. Con **Controlla ora**, premuto da chi è davanti allo schermo, legge subito.
- Se c'è un'entrata nuova manda un avviso, anche quando la banca la dà ancora per non contabilizzata.
  Quanto presto una banca mostra un bonifico lo decide la banca.
- Avvisa una settimana prima che l'autorizzazione della banca scada (di solito dura 180 giorni).

## Che cosa custodisce

- La chiave di Enable Banking, cifrata con la parola d'ordine. Se la parola cambia, la chiave va caricata di nuovo.
- Gli ultimi 120 giorni di movimenti: data, importo, descrizione. **Il nome di chi manda un bonifico non viene conservato**,
  né passa negli avvisi o nel registro.
- Gli avvisi passano da ntfy.sh: contengono importo e banca. Chi conosce il nome del canale può leggerli.

## Per chi ci mette le mani

```
npm install
npm test          # i calcoli
npm run prova     # il servizio intero, con una banca finta
```

`src/index.js` le pagine e le porte, `src/banca.js` il dialogo con Enable Banking, `src/movimenti.js` i calcoli,
`src/mcp.js` il connettore, `src/sicurezza.js` parola d'ordine e cifratura.
