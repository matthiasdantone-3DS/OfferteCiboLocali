# OfferteCibo Locali

App web per trovare le offerte di cibo nei locali vicini a Trento: locali, sconto e orario dell'offerta.

Progetto per Matthias Dantone, Istituto Tecnico Buonarroti di Trento.

Sito online: https://matthiasdantone-3ds.github.io/OfferteCiboLocali/

## Funzioni

- **Elenco offerte**: ogni scheda mostra locale, categoria, distanza, sconto, prezzo prima e dopo, orario, giorni e stato dell'offerta.
- **Offerte attive ora**: l'app controlla l'ora italiana (fuso `Europe/Rome`) e mostra solo le offerte in corso. Si può disattivare il filtro per vedere tutto il programma.
- **Ricerca e filtri**: ricerca testuale su locale, piatto, descrizione e categoria; filtro per categoria; ordinamento per distanza, sconto o prezzo.
- **Preferiti**: si salvano nel browser (`localStorage`), senza account e senza inviare dati a nessun server.
- **Posizione reale**: il pulsante «Usa la mia posizione» chiede il permesso al browser e ricalcola le distanze con la formula dell'emisenoverso (haversine). Se la posizione non è disponibile, usa Piazza Duomo a Trento come punto di partenza.
- **Dettagli**: finestra con prezzo, risparmio, orario, giorni, stato e link per aprire il locale in Google Maps.
- **Responsive**: funziona su telefono e computer con lo stesso codice.

## Struttura

```
index.html   pagina unica dell'app
styles.css   stile responsive
data.js      dati dimostrativi di locali e offerte
app.js       logica: filtri, orari, distanze, preferiti, dettagli
```

Nessuna libreria esterna, nessun processo di build.

## Avvio in locale

Apri `index.html` nel browser, oppure avvia un server statico:

```bash
python3 -m http.server 3000
```

Poi apri `http://localhost:3000`.

## Dati

Le offerte in `data.js` sono **dimostrative**: servono a mostrare come funziona l'app. I nomi dei locali e le offerte sono di esempio. Per usare dati reali basta modificare `data.js` mantenendo gli stessi campi (`venue`, `category`, `emoji`, `address`, `lat`, `lng`, `title`, `description`, `discount`, `priceOld`, `days`, `start`, `end`).

- `days`: giorni della settimana, `0` = domenica, `1` = lunedì, …, `6` = sabato.
- `start` / `end`: orari in formato `HH:MM`; `end: "24:00"` indica fino a fine giornata.
- `priceNew` viene calcolato da `priceOld` e `discount`.

## Sicurezza e privacy

- Non ci sono account né password, quindi non esistono password da salvare.
- Nessuna chiave, token o segreto è presente nel codice del browser.
- Non c'è backend: l'app non invia dati a nessun server.
- I preferiti restano solo nel `localStorage` del dispositivo.
- I testi inseriti nel DOM vengono codificati per evitare iniezioni HTML.

## Pubblicazione

Il sito è pubblicato con GitHub Pages dal branch `main`, cartella principale della repository.
