/* ==========================================================================
   Dati dei casi studio — Heritage Flow
   Fonte: Google Sheet "Test Heritage Flow - Automotive", foglio Export_Casi,
   letto dall'App web di Apps Script (apps-script/script_dataset.gs), che
   pubblica solo le colonne scelte. Il foglio resta privato.

   L'App web impiega 1-3 secondi a rispondere: per non far aspettare la
   pagina, i dati arrivano in due tempi.
   1. Subito: la copia salvata nel browser all'ultima visita (localStorage)
      oppure, alla prima visita, la copia di riserva dati/casi.json.
   2. Appena risponde l'App web: i dati aggiornati, solo se sono cambiati.

   HFDati.osserva(funzione) → chiama funzione(dati) a ogni versione nuova
     dei dati ({ aggiornato, casi: [...] }), quindi una o due volte.
     Restituisce una Promise che fallisce solo se nessuna fonte ha risposto.
   HFDati.carica() → Promise della versione più aggiornata disponibile
     (aspetta l'App web; se non risponde usa la copia di riserva).

   HFDati.osservaContesto(funzione) → come osserva, per le realtà del
     settore automotive ({ aggiornato, realta: [...] }, foglio "Mappatura"
     del Google Sheet "Mappatura contesto"), letto dalla stessa App web con
     ?dati=contesto; copia di riserva dati/contesto.json.

   Aggiornare le copie di riserva (dalla cartella del sito), su più righe
   così i diff mostrano solo i valori cambiati:
     curl -sfL "<URL_API>" | python3 -c 'import json,sys; print(json.dumps(json.load(sys.stdin), ensure_ascii=False, indent=2))' > dati/casi.json
     curl -sfL "<URL_API>?dati=contesto" | python3 -c 'import json,sys; print(json.dumps(json.load(sys.stdin), ensure_ascii=False, indent=2))' > dati/contesto.json
   ========================================================================== */

(function () {
  "use strict";

  var URL_API =
    "https://script.google.com/macros/s/AKfycbzGt9HU0Bo62t5JgGEQwGZ7LA3LUXNV6SleRf7mNInLhXDigcH2uVAVKWiEqsW7UnoK/exec";
  // La prima chiamata all'App web può richiedere qualche secondo
  var ATTESA_MS = 8000;

  /* Una fonte di dati: App web, copia di riserva, copia nel browser.
     campo: l'elenco che la risposta deve contenere ("casi", "realta") */
  function fonte(urlApi, urlRiserva, chiaveMemoria, campo) {
    function scarica(url, attesa) {
      var controllo = new AbortController();
      var timer = setTimeout(function () { controllo.abort(); }, attesa);
      return fetch(url, { signal: controllo.signal })
        .then(function (risposta) {
          if (!risposta.ok) throw new Error("HTTP " + risposta.status);
          return risposta.json();
        })
        .then(function (dati) {
          if (!dati || !Array.isArray(dati[campo])) throw new Error("Formato non valido");
          return dati;
        })
        .finally(function () { clearTimeout(timer); });
    }

    function leggiMemoria() {
      try {
        var salvato = localStorage.getItem(chiaveMemoria);
        var dati = salvato && JSON.parse(salvato);
        return dati && Array.isArray(dati[campo]) ? dati : null;
      } catch (e) {
        return null; // localStorage non disponibile o dati rovinati
      }
    }

    function salvaMemoria(dati) {
      try {
        localStorage.setItem(chiaveMemoria, JSON.stringify(dati));
      } catch (e) { /* spazio pieno o navigazione privata: pazienza */ }
    }

    // Una sola richiesta all'App web per pagina, anche con più chiamate
    var richiestaApi = null;
    function api() {
      if (!richiestaApi) {
        richiestaApi = scarica(urlApi, ATTESA_MS).then(function (dati) {
          salvaMemoria(dati);
          return dati;
        });
      }
      return richiestaApi;
    }

    function osserva(funzione) {
      var firma = null;      // per non consegnare due volte gli stessi dati
      var arrivataApi = false;

      function consegna(dati) {
        var nuova = JSON.stringify(dati[campo]);
        if (nuova === firma) return;
        firma = nuova;
        funzione(dati);
      }

      // 1. Subito: copia dell'ultima visita, altrimenti copia di riserva
      var memoria = leggiMemoria();
      var riserva = null;
      if (memoria) {
        consegna(memoria);
      } else {
        riserva = scarica(urlRiserva, ATTESA_MS).then(function (dati) {
          if (!arrivataApi) consegna(dati);
        });
      }

      // 2. Dati aggiornati dall'App web
      return api()
        .then(function (dati) {
          arrivataApi = true;
          consegna(dati);
        })
        .catch(function (errore) {
          console.warn("Dati (" + campo + "): App web non disponibile, resta la copia locale.", errore);
          if (firma !== null) return;
          // Niente in memoria: aspetta la copia di riserva (se fallisce
          // anche quella, la Promise fallisce)
          return riserva || Promise.reject(errore);
        });
    }

    function carica() {
      return api().catch(function (errore) {
        console.warn("Dati (" + campo + "): App web non disponibile, uso la copia di riserva.", errore);
        return scarica(urlRiserva, ATTESA_MS);
      });
    }

    return { osserva: osserva, carica: carica };
  }

  var casi = fonte(URL_API, "dati/casi.json", "heritage-flow:casi", "casi");
  // Realtà del settore automotive (foglio "Mappatura contesto", passo
  // "Aziende" della mappa): stessa App web con ?dati=contesto
  var contesto = fonte(URL_API + "?dati=contesto", "dati/contesto.json", "heritage-flow:contesto", "realta");

  // Sigla della provincia ("Modena" → "MO"); se manca, il nome com'è
  var SIGLE = {
    "Bologna": "BO",
    "Ferrara": "FE",
    "Forlì-Cesena": "FC",
    "Modena": "MO",
    "Parma": "PR",
    "Piacenza": "PC",
    "Ravenna": "RA",
    "Reggio Emilia": "RE",
    "Reggio nell'Emilia": "RE",
    "Rimini": "RN"
  };

  function sigla(provincia) {
    return provincia ? (SIGLE[provincia] || provincia) : "";
  }

  window.HFDati = {
    osserva: casi.osserva,
    carica: casi.carica,
    osservaContesto: contesto.osserva,
    sigla: sigla
  };
})();
