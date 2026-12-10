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
   - tipo: dalla forma del patrimonio (colonna forma_patrimonio, anche più
     voci): "Patrimonio digitalizzato" → digitalizzato, altrimenti
     "Patrimonio digitale" → digitale, "Patrimonio fisico" o vuoto → fisico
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

  /* Realtà del settore automotive (passo "aziende"; foglio "Mappatura" del
     Google Sheet "Mappatura contesto", js/dati-casi.js). Colore per
     tipologia di realtà: con più tipologie conta la prima. id = voce del
     foglio in minuscolo */
  realta: [
    { id: "azienda",                   etichetta: "Aziende",                     breve: "Aziende",     colore: "--color-4"  },
    { id: "collezione privata",        etichetta: "Collezioni private",          breve: "Collezioni",  colore: "--color-6"  },
    { id: "ente pubblico/istituzione", etichetta: "Enti pubblici e istituzioni", breve: "Enti pubbl.", colore: "--color-11" },
    { id: "ente no-profit",            etichetta: "Enti no-profit",              breve: "No-profit",   colore: "--color-9"  },
    { id: "servizio",                  etichetta: "Servizi",                     breve: "Servizi",     colore: "--color-14" },
    { id: "evento",                    etichetta: "Eventi",                      breve: "Eventi",      colore: "--color-3"  }
  ],

  /* Province per numero di realtà (passo "aziende", Legenda): soglia
     minima inclusa; motivo = immagine dello sprite dello stile Mapbox usata
     come trama (le stesse del vecchio livello "confini-comuni-numero-
     aziende"). Oggi le province vanno da 0 (Piacenza) a 13 (Bologna) */
  provinceRealta: [
    { id: "zero",  min: 0, etichetta: "Nessuna",  breve: "0",   motivo: "zero" },
    { id: "poche", min: 1, etichetta: "Da 1 a 3", breve: "1–3", motivo: "uno_o_piu" },
    { id: "medie", min: 4, etichetta: "Da 4 a 8", breve: "4–8", motivo: "dieci_o_piu" },
    { id: "molte", min: 9, etichetta: "9 o più",  breve: "9+",  motivo: "venti_o_piu" }
  ],
  // gruppo di livelli dello stile Mapbox con i confini dei comuni (tileset
  // con i campi "comune" e "numero aziende"): se ne usano la sorgente e il
  // fondo bianco; il conteggio viene dal foglio, non dal tileset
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
