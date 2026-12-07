/* ==========================================================================
   Impostazioni della pagina Mappa: classi e tipi usati da mappa, legende e
   grafici della colonna di destra.
   I casi studio arrivano dal Google Sheet (foglio Export_Casi, via
   js/dati-casi.js): js/mappa.js tiene quelli che rispettano la frase
   composta in "Genera" (js/genera.js) e ne ricava il flow.
   Dal foglio:
   - coordinate: lon, lat
   - potenziale: potenziale_valorizzazione (0–100; più alto = più margine
     di valorizzazione rispetto al caso migliore)
   - tipo: dalla forma di accesso (colonna dimensione_patrimonio):
     "Patrimonio digitale" → digitale, "Patrimonio digitalizzato" →
     digitalizzato, "Patrimonio fisico" (prima "Non accessibile in digitale") o vuoto → fisico
   ========================================================================== */

window.HF_MAPPA = {
  /* Classi di potenziale (Legenda 2): soglia minima inclusa, sul
     potenziale_valorizzazione del foglio (oggi va da 2 a 48 circa).
     breve: etichetta della legenda in XS e S (senza "potenziale") */
  classiPotenziale: [
    { id: "molto",    etichetta: "Molto potenziale",    breve: "Molto",    min: 30, colore: "--color-5"  },
    { id: "discreto", etichetta: "Discreto potenziale", breve: "Discreto", min: 15, colore: "--color-4"  },
    { id: "poco",     etichetta: "Poco potenziale",     breve: "Poco",     min: 0,  colore: "--color-13" }
  ],

  /* Tipologie di patrimonio (Legenda 3).
     breve: etichetta della legenda in XS e S (senza "patrimoni") */
  tipi: [
    { id: "fisico",        etichetta: "Patrimoni fisici",        breve: "Fisici",        colore: "--color-5"    },
    { id: "digitale",      etichetta: "Patrimoni digitali",      breve: "Digitali",      colore: "--color-2"    },
    { id: "digitalizzato", etichetta: "Patrimoni digitalizzati", breve: "Digitalizzati", colore: "--color-main" }
  ],

  /* Relazioni con il territorio (Legenda 4): classi del livello
     "confini-comuni-numero-aziende" dello stile Mapbox (gruppo "Numero
     aziende"); motivo: nome dell'immagine dello sprite usata come trama */
  aziende: [
    { id: "zero",  etichetta: "Nessuna azienda", breve: "0",     motivo: "zero" },
    { id: "uno",   etichetta: "Da 1 a 10",       breve: "1–10",  motivo: "uno_o_piu" },
    { id: "dieci", etichetta: "Da 11 a 20",      breve: "11–20", motivo: "dieci_o_piu" },
    { id: "venti", etichetta: "Più di 20",       breve: "20+",   motivo: "venti_o_piu" }
  ],
  // nome del gruppo di livelli nello stile Mapbox, acceso nel passo
  gruppoAziende: "Numero aziende",

  /* Reti attive del grafico "Relazioni con il territorio" (righe di testo
     del foglio) */
  reti: [
    { id: "connessioni_siti",        etichetta: "Luoghi e istituzioni", colore: "--color-2" },
    { id: "connessioni_stakeholder", etichetta: "Stakeholder", colore: "--color-8" },
    { id: "eventi_collaterali",      etichetta: "Eventi",      colore: "--color-3" }
  ],

  /* Fasce di età del fruitore attuale (Legenda 5): una voce per fascia,
     dalla più giovane; id = parola prima dei due punti nel foglio
     ("Giovani adulti: 18-34" → "giovani adulti") */
  eta: [
    { id: "bambini",        etichetta: "Bambini (0–10)",        breve: "0–10",  colore: "--color-6" },
    { id: "adolescenti",    etichetta: "Adolescenti (11–17)",   breve: "11–17", colore: "--color-2" },
    { id: "giovani adulti", etichetta: "Giovani adulti (18–34)", breve: "18–34", colore: "--color-8" },
    { id: "adulti",         etichetta: "Adulti (35–64)",        breve: "35–64", colore: "--color-10" },
    { id: "senior",         etichetta: "Senior (65+)",          breve: "65+",   colore: "--color-11" }
  ],

  /* Profilo degli indici (Legenda 6). Colori (Figma, Frame 210) uguali a
     quelli della pagina Info e della scheda (.indice--*, .barra--* in
     css/style.css): se cambiano, vanno cambiati in entrambi i posti */
  indici: [
    { id: "digitale",      campo: "indice_digitale",      etichetta: "Digitale",           breve: "Digitale",    colore: "--color-indice-digitale" },
    { id: "esperienza",    campo: "indice_esperienza",    etichetta: "Esperienza",         breve: "Esperienza",  colore: "--color-2" },
    { id: "accessibilita", campo: "indice_accessibilita", etichetta: "Accessibilità", breve: "Accessib.",   colore: "--color-5" },
    { id: "ecosistema",    campo: "indice_ecosistema",    etichetta: "Rete territoriale",  breve: "Rete terr.",  colore: "--color-13" },
    { id: "utenti",        campo: "indice_utenti",        etichetta: "Pubblico",      breve: "Pubblico",    colore: "--color-4" }
  ]
};
