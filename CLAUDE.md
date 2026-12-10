# Heritage Flow: contesto del progetto

Prototipo (Figma + HTML/CSS/JS) su casi studio di patrimonio automotive della Motor Valley. I dati e le visualizzazioni vengono generati da un Google Sheet.

## Fonte dati
- Google Sheet **"Test Heritage Flow - Automotive"**, ID `1Nul0e76MrRNghI9y_7r1OIIyzUTKpj37xI4KlhpF6Dk` (locale it_IT).
- Formule con separatore `;`, virgola decimale, punto come separatore delle migliaia.
- Casi di studio: uno per colonna in `Template_Scheda_analitica` (colonne C.., campi nelle righe 2-52, `riga_template` = riga del foglio).

## Fogli principali
| Foglio | Ruolo |
|---|---|
| Template_Scheda_analitica | Inserimento dati (un caso per colonna). Campi a scelta multipla con chip e selezione multipla. |
| Anagrafica, Flussi narrativi, Dati esperienza di fruizione, Dati descrizione ecosistema | Vocabolari controllati per i menu a tendina |
| Dizionario_campi | Un campo per riga: tipo, vocabolario, indice e peso, regola di calcolo |
| Controlli_qualita | Controlli di coerenza (C3 = somma errori, deve essere 0) |
| Indici_Definizioni | Voci di ogni indice: tipo di calcolo, peso, soglia, opzioni incluse o escluse, vocabolario |
| Indici_Scale | Punteggi per i campi a scelta singola (accessibilita_digitale, area, apertura, monitoraggio, periodi) |
| Punteggi_voci | Punteggio di ogni voce per ogni caso (calcolato) |
| indice complessivo | Indici, media, potenziale e classifica (calcolato) |
| Export_Casi | Foglio piatto per VS Code: una riga per caso, colonne A..BP |
| Tabella per CMS | Vecchia tabella, mantenuta, non eliminata |

## Export_Casi (fonte per lo script)
- Una riga per caso, intestazioni in riga 1. Colonne da `id` a `monitoraggio_visitatori` (A..BC), poi gli indici (BD..BK) e i potenziali (BL..BP).
- Campi a scelta multipla uniti con `|`; le liste di testo hanno le righe unite con `|`.
- `lon` e `lat` numerici, ricavati dal campo coordinate.
- `visitatori_annui` è vuoto per tutti i casi (nessun dato affidabile); il testo sta in `visitatori_note`.
- Colonne indice: `indice_digitale`, `indice_esperienza`, `indice_accessibilita`, `indice_ecosistema`, `indice_utenti`, `indice_media`, `potenziale_valorizzazione`, `classifica_potenziale`, `potenziale_<indice>`.

## Collegamento con il sito
- App web di Apps Script (`apps-script/script_dataset.gs`, copia del codice nel foglio): legge `Export_Casi` e restituisce in JSON solo le colonne in `CAMPI_PUBBLICI` (liste già divise su `|`). Il foglio è privato (condivisione "Con limitazioni").
- Dopo ogni modifica allo script: Gestisci deployment → modifica → Nuova versione (l'URL resta lo stesso).
- Lo script calcola anche i punteggi delle singole voci degli indici (campo `punteggi_voci` di ogni caso, 0-100 per etichetta) con le regole di Indici_Definizioni e Indici_Scale (scala con più valori = somma fino a 1); non usa Punteggi_voci. La funzione `provaVociIndici` (da eseguire nell'editor) ricalcola i 5 indici dalle voci e segnala quelli che non coincidono con Export_Casi: utile se si spostano righe del Template (le formule del foglio usano `riga_template` e si rompono).
- Righe degli elenchi (archivio, titoli dei gruppi espandibili della scheda, elenco enti, grafico delle reti, profilo degli indici e sezioni della scheda del comune nella mappa) e cerchi delle frecce (indietro della scheda, freccia della scheda nell'elenco enti, frecce delle colonne dell'archivio, che si riempiono di color-9): al passaggio del mouse il colore arriva subito e, lasciata la riga, svanisce in `--riga-uscita` (500ms, `css/style.css`). La transizione sta sullo stato normale, `transition: none` su quello colorato.
- `js/dati-casi.js`: `HFDati.osserva(fn)` consegna subito la copia salvata nel browser (localStorage) o, alla prima visita, la copia di riserva `dati/casi.json`, poi i dati dell'App web se sono cambiati. `HFDati.carica()` aspetta l'App web (riserva se non risponde entro 8 s). La copia di riserva va aggiornata ogni tanto, sempre su più righe (rientro di 2 spazi, così i diff mostrano solo i valori cambiati): `curl -sfL "<URL>" | python3 -c 'import json,sys; print(json.dumps(json.load(sys.stdin), ensure_ascii=False, indent=2))' > dati/casi.json`.
- Pagine collegate: archivio (`js/archivio.js`, con pannello filtri: ordine, periodo, colonne visibili, vista elenco/griglia; i campi disponibili sono in `CAMPI` e `GRUPPI`; in vista elenco da 992px la tabella scorre in orizzontale con sfumature ai bordi fatte da una maschera su `.archivio__scorre`, quindi il fondo color-9 della riga sotto il mouse non sta sulla riga ma in `.archivio__fondo-riga`, dietro la tabella e fuori dalla maschera dentro `.archivio__corpo`: `js/archivio.js` li porta all'altezza della riga e ne usa uno nuovo per ogni riga, riusando solo quelli che hanno finito di svanire (altrimenti, passando veloce, nome e pillole restano verdi senza fondo), così la riga nuova si colora subito e quella lasciata torna Light in 500ms (`--archivio-uscita`, uguale a `--riga-uscita`), con nome e pillole; nei selettori niente `:has()` dentro `:has()`, che rende la regola non valida). Mappa (`js/mappa.js`): prende i casi da `HFDati`, tiene quelli che rispettano la frase di "Genera" (`js/genera.js` → `HFMappa.filtra`: per ogni gruppo di voci almeno una, più il periodo) e li ordina come flow (dal caso più a ovest, ogni volta il più vicino). Potenziale da `potenziale_valorizzazione`; tipo fisico/digitale/digitalizzato da `forma_patrimonio` (più voci: vince digitalizzato, poi digitale; vuoto = fisico). Nel foglio `dimensione_patrimonio` = materiale/immateriale, `forma_patrimonio` = fisico/digitalizzato/digitale (non c'è più `natura_patrimonio`). Soglie delle classi di potenziale ed etichette in `js/mappa-dati.js`. Passi della mappa, in quest'ordine: flow, potenziale, indici, tipologia, eta, territorio, aziende. Territorio (relazioni con il territorio: ogni caso è una bolla divisa in spicchi per tipo di rete (raggio tra minimo e massimo del flow), i gruppi non più piccoli della bolla più grande; grafico delle reti attive: luoghi e istituzioni, stakeholder, eventi, righe cliccabili per lo zoom; legenda con i colori delle reti). Aziende (ultimo passo, separato dal territorio: realtà del settore automotive dal Google Sheet "Mappatura contesto" `1A8j5k5lULo7-GL6pSEt-mF81fH2ujDCOsmBRWvLekPg`, foglio `Mappatura`: Denominazione, Tipologia di realtà (più voci separate da virgola), Macrosettore, Settore, Coordinate "lon, lat", Comune, Provincia, Regione; lo script le pubblica con `?dati=contesto` (`esportaContesto_`, `openById`), `HFDati.osservaContesto`, copia di riserva `dati/contesto.json`; colori per tipologia (conta la prima) e classi dei comuni (0, 1, 2–3, 4+) in `DATI.realta` e `DATI.comuniRealta` di `js/mappa-dati.js`. Sulla mappa: un punto per realtà; dello stile Mapbox si accende solo il fondo bianco del gruppo "Numero aziende" (`confini-comuni`), la trama per numero di realtà è il livello `aziende-comuni` aggiunto da `js/mappa.js` sulla stessa sorgente, con il conteggio del foglio (non quello del tileset, che è un altro dato): `match` sul campo `comune` del tileset, scritto in maiuscolo con l'apice inverso al posto di accenti e apostrofi ("FORLI`", "VARANO DE`MELEGARI", `nomiTileset`); i casi studio del flow sono nascosti. Al passaggio del mouse il confine del comune (`comune-confine`); al click il comune va al centro con un piccolo zoom e si apre la scheda del comune (a destra se la mappa è larga almeno 560px) con le realtà per tipologia e i casi studio del flow che vi si trovano (confronto dei nomi senza maiuscole, accenti e apostrofi). Grafico: una riga per comune, barra per tipologia, click = scheda del comune). eta (fasce di età del fruitore attuale, `DATI.eta` in `js/mappa-dati.js`: grafico a bolle per fascia, sulla mappa ogni caso diviso in spicchi uguali per le sue fasce) e indici (profilo dei 5 indici; sulla mappa ogni caso diviso in spicchi in proporzione ai punteggi, i gruppi sulle somme). Mapbox GL JS 3.36.0 (con la 3.9.4 le trame dei comuni erano grandi la metà che in Studio); i colori dei pallini sono sempre espressioni sui dati (`coloreUnico`), perché il passaggio tra colore fisso e colore per ente dà errore nella 3.36. In locale i tasselli Mapbox danno 403 (token limitato al dominio pubblicato): la mappa di base si vede solo online. `HFDati.sigla(provincia)` dà la sigla della provincia. Scheda del caso studio: `caso.html?id=<id>` (`js/caso.js`, `css/caso.css`; prima versione senza Figma; sotto il sottotitolo lo switch Presente / Futuro potenziale: presente = gruppi di dati in fondo, futuro = potenziale di valorizzazione, voci degli indici e testo sul potenziale del patrimonio; le fonti in entrambe; la scelta resta per la sessione), aperta dal nome nell'archivio, dalla freccia nell'elenco enti della mappa e dal popup aperto con un click. Immagini della scheda: in `immagine_1…3` il nome di un file di `assets/caso-studio/` (es. `museo-ferrari-1.jpg`, nome `<id>-1.jpg`…`<id>-3.jpg`) oppure un indirizzo https:// completo; crediti nella colonna `crediti_immagini` (lista unita con `|`, pubblicata dallo script; se la colonna manca viene saltata). Le voci e le opzioni del flow sono in `js/flow-campi.js` (`HF_FLOW_CAMPI`), usate da "Genera" (`js/genera.js`) e dalla pagina Heritage Flow (`heritage-flow.html`, `js/flusso.js`, `css/flusso.css`), che spiega come nasce un flow con lo schema in verticale (Figma: frame "Heritage Flow — Come nasce un flow"; tappe Patrimonio, Periodo temporale, Filiera, Utenti con i colori dei campi di `flow-campi.js`, tutte le opzioni, un esempio con più scelte e gli archi color-7 che si disegnano scorrendo, fino a FLOW). La presentazione del progetto (hero, a chi si rivolge, il progetto) è nella pagina About. Timeline (`timeline.html`, `js/timeline.js`, `css/timeline.css`; Figma: "Dataviz - 1 - Timeline"): ogni caso è un rettangolo nero dall'anno di inizio alla fine (a oggi se in corso o senza fine), impilati dal basso senza sovrapporsi; dentro una linea colorata per valore della categoria scelta nel menu in alto (`CATEGORIE`: tipi di patrimonio all'inizio), con legenda; sotto l'asse color-13 i menu del primo e dell'ultimo anno (`ANNI`); al passaggio del mouse l'etichetta con nome e anni, al click la scheda; i casi senza `anno_inizio` non compaiono (oggi Tecnostoria). Pagina Info (`info.html`): indici con voci e pesi di Indici_Definizioni (scritti a mano: se cambiano pesi o voci nel foglio vanno aggiornati qui), spiegazione del calcolo e della lettura di mappa e scheda; `js/info.js` aggiorna dai dati l'esempio (Collezione Auto Bandini) e il numero dei casi. Il pulsante indietro della scheda (freccia nel cerchio, con la scritta "Torna alla mappa" se si arriva dalla mappa, altrimenti "Torna all’archivio") torna alla pagina di provenienza; la mappa salva l'ultima frase in sessionStorage (`heritage-flow:frase`) e la ritrova solo tornando dalla scheda (indietro del browser o del pulsante), altrimenti si apre "Genera".

## Modello degli indici (scala 0-100)
- **Punteggio di voce** = min(n / soglia, 1). Tipi di calcolo:
  - `opzioni`: numero di opzioni scelte, contate sul vocabolario (con esclusioni o inclusioni a regex);
  - `righe`: numero di righe di testo;
  - `scala`: valore preso da Indici_Scale.
- **Indice** = 100 × Σ(peso × punteggio di voce). **Media** = media dei 5 indici.
- **Potenziale** di un indice = massimo tra i casi meno il valore del caso. **potenziale_valorizzazione** = media dei 5 potenziali. **classifica_potenziale** = rango decrescente.

### I 5 indici e i pesi
- **Digitale**: accessibilità digitale 25%, tecnologie 35% (soglia 5, esclusi "siti web" e "Nessuna"), fruizione digitale 25% (soglia 4), valorizzazione digitale 15% (soglia 4).
- **Esperienza**: valorizzazione, fruizione e design (soglia 6 ciascuna) e impatto (soglia 7), 25% ciascuna.
- **Accessibilità**: forme di accessibilità 25% (soglia 7, "assente" non conta), trasporti 20% (soglia 6), servizi 20% (soglia 7, "altro" non conta), apertura 20% (scala), periodi di apertura 15% (scala).
- **Ecosistema**: siti, stakeholder (righe, soglia 6), patrimoni collegati (opzioni, soglia 4), eventi (righe, soglia 5), area di influenza (scala), 20% ciascuno.
- **Utenti**: fruitori 30% (soglia 7), fasce di età 25% (soglia 5), comunicazione 25% (soglia 8), monitoraggio visitatori 20% (scala).
- La sostenibilità (riga 43) è fuori da tutti gli indici: resta dato descrittivo.
- Scala dei periodi di apertura: tutto l'anno 1, una stagione 0,5, festività e ricorrenze 0,3, date specifiche 0,2 (modificabile in Indici_Scale).

## Note tecniche sul foglio (Google Sheets, it_IT)
- Non usare `NUMBERVALUE` (dà `#NAME?`): usare `VALUE(SUBSTITUTE(x;".";","))`.
- `SPLIT` converte in numeri le stringhe che sembrano numeri.
- Nelle variabili di `LET` non usare nomi che sembrano riferimenti di cella.
- Chip e selezione multipla nei menu a tendina si impostano solo dall'interfaccia, non via API.
- Con `copyPaste` e `PASTE_DATA_VALIDATION` gli intervalli relativi scorrono: usare `setDataValidation` con intervalli assoluti.
- Scrivendo valori via API, un apostrofo iniziale viene consumato; un apostrofo in mezzo al testo va scritto singolo.

## Da fare
1. **Script di fetch e snapshot JSON per VS Code.** Da decidere: CSV pubblicato dal foglio oppure chiave API Google. Lo script legge `Export_Casi` e scrive un JSON (liste divise su `|`, numeri convertiti).
2. Ripristinare il vocabolario di "Valore aggiunto potenziale" (colonna I di 'Dati esperienza di fruizione', con "coinvolgimento esperienziale" come voce unica) e ricollegare le regole di validazione delle righe 46 (C46:M46 e N46:AB46).
3. Completare i dati mancanti (campi di Stanguellini, anno di inizio di Tecnostoria).
4. Aggiornare la dashboard, che usa ancora dati offline vecchi.
5. Decidere se rinominare il campo "Accessibilità" del Template in "Forme di accessibilità" (la voce dell'indice si chiama già così).

## Stato attuale (25/11/2026)
Primo per potenziale: Museo Stanguellini (47,8), poi Collezione Auto Bandini (43,0) e Collezione Maserati Umberto Panini (33,2). In fondo: Museo Ferrari (5,6) e MAICC (2,3). I valori cambiano se si modificano i dati.
