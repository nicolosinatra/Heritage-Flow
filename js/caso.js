/* ==========================================================================
   Scheda del caso studio — Heritage Flow (caso.html?id=<id>)
   Si apre dall'archivio (nome del caso) e dalla mappa (elenco degli enti e
   popup). I dati sono quelli di Export_Casi (js/dati-casi.js): prima la
   copia salvata, poi quella aggiornata dell'App web.

   Struttura (prima versione, senza riferimento Figma):
   1. intestazione: occhiello, titolo, sottotitolo, periodo, luogo, area
   2. con l'intestazione, da L su due colonne: descrizione | immagini (se
      ci sono, allineate in alto al titolo), possibili sviluppi e apertura |
      potenziale (barre degli indici, come Info), allineato agli sviluppi
   4. gruppi di voci (GRUPPI): tag come nell'archivio, testi in elenco
   5. fonti: link
   ========================================================================== */

(function () {
  "use strict";

  var main = document.querySelector(".caso");
  if (!main || !window.HFDati) return;

  var id = new URLSearchParams(location.search).get("id");

  /* Campi della scheda, per gruppo. tipo: 'tag' (pillole), 'testo' (righe
     di testo libero), 'link' (indirizzi web) */
  var APERTURA = [
    { id: "tipologia_apertura", etichetta: "Tipologia di apertura", tipo: "tag" },
    { id: "periodi_apertura", etichetta: "Periodi di apertura", tipo: "tag" },
    { id: "ampiezza_orari", etichetta: "Giorni di apertura", tipo: "tag" },
    { id: "orari_apertura", etichetta: "Orari", tipo: "testo" }
  ];

  var GRUPPI = [
    // espandibile: sezione che si apre e si chiude (chiusa all'inizio)
    { titolo: "Patrimonio", espandibile: true, campi: [
      { id: "tipo_patrimonio", etichetta: "Tipo di patrimonio", tipo: "tag" },
      { id: "dimensione_patrimonio", etichetta: "Dimensione del patrimonio", tipo: "tag" },
      { id: "forma_patrimonio", etichetta: "Forma del patrimonio", tipo: "tag" },
      { id: "scala", etichetta: "Scala", tipo: "tag" },
      { id: "macrosettore", etichetta: "Macrosettore", tipo: "tag" },
      { id: "settore_attivita", etichetta: "Settore di attività", tipo: "tag" }
    ] },
    { titolo: "Esperienza", espandibile: true, campi: [
      { id: "forme_valorizzazione_attuali", etichetta: "Forme attuali di valorizzazione", tipo: "tag" },
      { id: "tipo_fruizione", etichetta: "Tipo di fruizione", tipo: "tag" },
      { id: "impatto_obiettivi", etichetta: "Impatto e obiettivi", tipo: "tag" },
      { id: "tecnologie_digitali", etichetta: "Tecnologie digitali", tipo: "tag" },
      { id: "discipline_design", etichetta: "Discipline del design", tipo: "tag" }
    ] },
    { titolo: "Pubblico", espandibile: true, campi: [
      { id: "fruitore_attuale", etichetta: "Fruitori attuali", tipo: "tag" },
      { id: "fasce_eta_fruitore", etichetta: "Fasce di età", tipo: "tag" },
      { id: "sistema_comunicazione", etichetta: "Sistema di comunicazione e promozione", tipo: "tag" },
      { id: "monitoraggio_visitatori", etichetta: "Monitoraggio dei visitatori", tipo: "tag" }
    ] },
    // Con le voci dell'apertura al pubblico (prima sezione a sé)
    { titolo: "Accessibilità e servizi", espandibile: true, campi: APERTURA.concat([
      { id: "accessibilita", etichetta: "Forme di accessibilità", tipo: "tag" },
      { id: "mezzi_trasporto", etichetta: "Mezzi di trasporto", tipo: "tag" },
      { id: "servizi_generali", etichetta: "Servizi generali garantiti", tipo: "tag" },
      { id: "sostenibilita", etichetta: "Sostenibilità", tipo: "tag" }
    ]) },
    { titolo: "Ecosistema", espandibile: true, campi: [
      { id: "connessioni_siti", etichetta: "Connessioni attive con enti locali e istituzioni", tipo: "testo" },
      { id: "connessioni_stakeholder", etichetta: "Connessioni attive con stakeholder di riferimento", tipo: "testo" },
      { id: "connessioni_altri_patrimoni", etichetta: "Connessioni attive con altre tipologie di patrimoni", tipo: "tag" },
      { id: "eventi_collaterali", etichetta: "Eventi collaterali", tipo: "testo" }
    ] },
    // In alto a sinistra, tra descrizione e apertura (vedi presentazione)
    { titolo: "Potenziale di valorizzazione del patrimonio", inPresentazione: true, campi: [
      { id: "patrimonio_nascosto", etichetta: "Patrimonio nascosto potenzialmente valorizzabile", tipo: "testo" },
      { id: "forme_valorizzazione_potenziali", etichetta: "Forme potenziali di valorizzazione", tipo: "tag" },
      { id: "valore_aggiunto_potenziale", etichetta: "Valore aggiunto potenziale", tipo: "tag" },
      { id: "connessioni_potenziali_stakeholder", etichetta: "Connessioni potenziali con altri stakeholder di riferimento", tipo: "testo" },
      { id: "fruitore_potenziale", etichetta: "Fruitori potenziali", tipo: "tag" },
      { id: "servizi_implementabili", etichetta: "Servizi implementabili", tipo: "tag" }
    ] },
    { titolo: "Fonti", campi: [
      { id: "link_riferimento", etichetta: "Link di riferimento", tipo: "link" },
      { id: "link_patrimoni_riferimento", etichetta: "Patrimoni di riferimento", tipo: "link" },
      { id: "bibliografia", etichetta: "Bibliografia e sitografia", tipo: "link" }
    ] }
  ];

  /* I cinque indici (colori e nomi come nella pagina Info) */
  var INDICI = [
    // chiave: nome dell'indice in punteggi_voci (voci dell'indice esplose)
    { id: "indice_digitale", chiave: "digitale", nome: "Digitale", classe: "barra--digitale" },
    { id: "indice_esperienza", chiave: "esperienza", nome: "Esperienza", classe: "barra--esperienza" },
    { id: "indice_accessibilita", chiave: "accessibilita", nome: "Accessibilità", classe: "barra--inclusivita" },
    { id: "indice_ecosistema", chiave: "ecosistema", nome: "Rete territoriale", classe: "barra--ecosistema" },
    { id: "indice_utenti", chiave: "utenti", nome: "Pubblico", classe: "barra--comunicazione" }
  ];

  // "Patrimonio industriale" → "industriale" (come nell'archivio)
  var SENZA_PATRIMONIO = {
    tipo_patrimonio: true,
    dimensione_patrimonio: true,
    forma_patrimonio: true,
    connessioni_altri_patrimoni: true
  };

  /* ------------------------------------------------------------------------
     Utilità
     ------------------------------------------------------------------------ */
  function crea(tag, classe, testo) {
    var el = document.createElement(tag);
    if (classe) el.className = classe;
    if (testo != null) el.textContent = testo;
    return el;
  }

  function valori(caso, campo) {
    var v = caso[campo.id];
    if (v == null || v === "") return [];
    // Più voci in un testo unito con "|" (es. "Primavera|Estate|Autunno"):
    // una pillola per voce
    var elenco = (Array.isArray(v) ? v : String(v).split("|"))
      .map(function (x) { return String(x).trim(); })
      .filter(function (x) { return x !== ""; });
    if (SENZA_PATRIMONIO[campo.id]) elenco = elenco.map(function (x) { return x.replace(/^patrimonio\s+/i, ""); });
    return elenco;
  }

  function numero(v) {
    return v.toLocaleString("it-IT", { maximumFractionDigits: 1 });
  }

  function testoPeriodo(caso) {
    var fine = caso.in_corso ? "in corso" : (caso.anno_fine != null ? String(caso.anno_fine) : "");
    if (caso.anno_inizio == null) return fine;
    return fine ? caso.anno_inizio + " – " + fine : String(caso.anno_inizio);
  }

  // Indirizzo leggibile: senza protocollo, "www." e barra finale
  function testoLink(url) {
    return url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");
  }

  /* ------------------------------------------------------------------------
     Blocchi della scheda
     ------------------------------------------------------------------------ */
  // Pulsante indietro (freccia nel cerchio, come in "Genera"): torna alla
  // pagina da cui si è arrivati (archivio o mappa, che ritrova il suo
  // flow); se si è arrivati da fuori, porta all'archivio
  // Freccia nel cerchio e scritta: "Torna alla mappa" se si arriva dalla
  // mappa, altrimenti "Torna all'archivio" (anche aprendo il link diretto)
  function indietro() {
    var dalSito = false, dallaMappa = false;
    try {
      var rif = new URL(document.referrer);
      dalSito = rif.origin === location.origin;
      dallaMappa = dalSito && /\/mappa\.html$/.test(rif.pathname);
    } catch (err) { /* nessun referrer */ }

    var a = crea("a", "caso__torna");
    a.href = dallaMappa ? "mappa.html" : "archivio.html";
    var cerchio = crea("span", "caso__torna-cerchio");
    var img = crea("img");
    img.src = "assets/mappa/genera-indietro.svg";
    img.alt = "";
    cerchio.appendChild(img);
    a.appendChild(cerchio);
    a.appendChild(crea("span", "caso__torna-testo text-body-small",
      dallaMappa ? "Torna alla mappa" : "Torna all’archivio"));
    a.addEventListener("click", function (e) {
      if (dalSito && history.length > 1) {
        e.preventDefault();
        history.back();
      }
    });
    return a;
  }

  /* Switch in alto a destra: "Presente" (i dati del caso, nei gruppi in
     fondo alla pagina) | "Futuro potenziale" (potenziale di
     valorizzazione, voci degli indici e testo sul potenziale del
     patrimonio). La scelta è una classe su .caso (css/caso.css) e resta per
     la sessione, anche passando da un caso all'altro */
  var CHIAVE_VISTA = "heritage-flow:vista-caso";
  var vista = "presente";
  try { if (sessionStorage.getItem(CHIAVE_VISTA) === "futuro") vista = "futuro"; } catch (e) { /* niente */ }

  function applicaVista() {
    main.classList.toggle("caso--presente", vista === "presente");
    main.classList.toggle("caso--futuro", vista === "futuro");
    main.querySelectorAll(".caso__switch").forEach(function (sw) {
      sw.querySelector(".caso__switch-leva").setAttribute("aria-checked", String(vista === "futuro"));
      sw.querySelectorAll(".caso__switch-etichetta").forEach(function (e) {
        e.classList.toggle("is-attiva", e.dataset.vista === vista);
      });
    });
  }

  function scegliVista(v) {
    vista = v;
    try { sessionStorage.setItem(CHIAVE_VISTA, v); } catch (e) { /* niente */ }
    applicaVista();
  }

  function interruttore() {
    var div = crea("div", "caso__switch");
    function etichetta(v, testo) {
      var b = crea("button", "caso__switch-etichetta text-body", testo);
      b.type = "button";
      b.dataset.vista = v;
      b.tabIndex = -1;   // da tastiera basta la leva
      b.addEventListener("click", function () { scegliVista(v); });
      return b;
    }
    var leva = crea("button", "caso__switch-leva");
    leva.type = "button";
    leva.setAttribute("role", "switch");
    leva.setAttribute("aria-label", "Futuro potenziale");
    leva.appendChild(crea("span", "caso__switch-pallino"));
    leva.addEventListener("click", function () {
      scegliVista(vista === "futuro" ? "presente" : "futuro");
    });
    div.appendChild(etichetta("presente", "Presente"));
    div.appendChild(leva);
    div.appendChild(etichetta("futuro", "Futuro potenziale"));
    return div;
  }

  function intestazione(caso) {
    var sezione = crea("section", "section caso__intro");
    sezione.setAttribute("aria-labelledby", "caso-titolo");
    var barra = crea("div", "caso__barra");
    barra.appendChild(indietro());
    sezione.appendChild(barra);

    var gruppo = crea("div", "heading-group");
    gruppo.appendChild(crea("p", "text-label", "CASO STUDIO"));
    var h1 = crea("h1", "caso__titolo text-h2", caso.titolo || "");
    h1.id = "caso-titolo";
    gruppo.appendChild(h1);
    sezione.appendChild(gruppo);

    if (caso.sottotitolo) sezione.appendChild(crea("p", "caso__sottotitolo text-h4", caso.sottotitolo));

    // Switch Presente / Futuro potenziale sotto il sottotitolo
    sezione.appendChild(interruttore());

    // Dati principali: periodo, luogo, area d'influenza
    var dati = crea("dl", "caso__dati");
    function dato(etichetta, valore) {
      if (!valore) return;
      var riga = crea("div", "caso__dato");
      riga.appendChild(crea("dt", "text-label", etichetta));
      riga.appendChild(crea("dd", "text-body-small", valore));
      dati.appendChild(riga);
    }
    dato("Periodo", testoPeriodo(caso));
    var luogo = [caso.comune, window.HFDati.sigla(caso.provincia)].filter(Boolean).join(", ");
    dato("Luogo", [luogo, caso.regione].filter(Boolean).join(" · "));
    dato("Area d’influenza", valori(caso, { id: "area_influenza" }).join(", "));
    if (dati.children.length) sezione.appendChild(dati);
    return sezione;
  }

  /* Immagini: nel foglio (immagine_1…3) il nome di un file della cartella
     assets/caso-studio/ (es. museo-ferrari-1.jpg) oppure un indirizzo
     https:// completo. I crediti (crediti_immagini, uniti con "|") vanno
     sotto le immagini */
  var CARTELLA_IMMAGINI = "assets/caso-studio/";

  function srcImmagine(valore) {
    var v = typeof valore === "string" ? valore.trim() : "";
    if (/^https?:\/\//i.test(v)) return v;
    // Solo un nome di file (niente sottocartelle o percorsi)
    if (/^[\w.-]+\.(jpe?g|png|webp|avif|gif)$/i.test(v)) return CARTELLA_IMMAGINI + v;
    return null;
  }

  function immagini(caso) {
    var urls = ["immagine_1", "immagine_2", "immagine_3"]
      .map(function (k) { return srcImmagine(caso[k]); })
      .filter(Boolean);
    if (!urls.length) return null;
    var figure = crea("figure", "caso__immagini caso__immagini--" + urls.length);
    var foto = crea("div", "caso__foto");
    urls.forEach(function (url, i) {
      var img = crea("img");
      img.src = url;
      img.alt = (caso.titolo || "Caso studio") + ", immagine " + (i + 1);
      img.loading = i ? "lazy" : "eager";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      // Immagine non raggiungibile: si toglie (e la figura, se resta vuota)
      img.addEventListener("error", function () {
        img.remove();
        if (foto.querySelector("img")) return;
        // nessuna immagine rimasta: la scheda torna all'impaginazione senza
        var scheda = figure.closest(".caso__scheda");
        if (scheda) scheda.classList.remove("caso__scheda--immagini");
        figure.remove();
      });
      foto.appendChild(img);
    });
    figure.appendChild(foto);

    // Su mobile le foto scorrono in orizzontale: come nell'archivio, i bordi
    // sfumano dove c'è altro da vedere (is-scorsa: a sinistra, is-altro: a
    // destra; css/caso.css)
    function aggiornaSfumature() {
      var resto = foto.scrollWidth - foto.clientWidth - foto.scrollLeft;
      foto.classList.toggle("is-scorsa", foto.scrollLeft > 1);
      foto.classList.toggle("is-altro", resto > 1);
    }
    foto.addEventListener("scroll", aggiornaSfumature, { passive: true });
    window.addEventListener("resize", aggiornaSfumature);
    foto.querySelectorAll("img").forEach(function (img) { img.addEventListener("load", aggiornaSfumature); });
    requestAnimationFrame(aggiornaSfumature);

    // Crediti, senza ripetizioni
    var crediti = valori(caso, { id: "crediti_immagini" }).filter(function (c, i, tutti) {
      return tutti.indexOf(c) === i;
    });
    if (crediti.length) {
      figure.appendChild(crea("figcaption", "caso__crediti text-label",
        "Crediti: " + crediti.join(" · ")));
    }
    return figure;
  }

  // Un campo: titolo e contenuto (pillole, righe di testo o link)
  function voce(caso, campo) {
    var voci = valori(caso, campo);
    if (!voci.length) return null;
    var li = crea("li", "elenco__voce caso__voce");
    li.appendChild(crea("h3", "caso__etichetta text-label", campo.etichetta));
    var ul;
    if (campo.tipo === "tag") {
      ul = crea("ul", "chips");
      voci.forEach(function (v) {
        var chip = crea("li", "chip chip--contorno text-label");
        chip.appendChild(crea("span", null, v));
        ul.appendChild(chip);
      });
    } else {
      ul = crea("ul", "caso__righe text-body-small");
      voci.forEach(function (v) {
        var riga = crea("li");
        if (campo.tipo === "link" && /^https?:\/\//.test(v)) {
          var a = crea("a", "caso__link", testoLink(v));
          a.href = v;
          a.target = "_blank";
          a.rel = "noopener";
          riga.appendChild(a);
        } else {
          riga.textContent = v;
        }
        ul.appendChild(riga);
      });
    }
    li.appendChild(ul);
    return li;
  }

  function elencoVoci(caso, campi) {
    var ul = crea("ul", "elenco caso__elenco");
    campi.forEach(function (campo) {
      var li = voce(caso, campo);
      if (li) ul.appendChild(li);
    });
    return ul.children.length ? ul : null;
  }

  // Descrizione e apertura
  /* ------------------------------------------------------------------------
     Voci degli indici "esplose" (sotto i possibili sviluppi). Per ogni voce
     una scala 0–100 con due punti: il caso (pieno, colore dell'indice) e la
     media dei casi studio simili (vuoto), uniti da un segmento.
     Casi simili: almeno un tipo di patrimonio in comune.
     Dati: punteggi_voci dall'App web, { digitale: { "<voce>": 0–100, … },
     … }; se mancano la sezione non compare
     ------------------------------------------------------------------------ */
  function simili(caso, casi) {
    var tipi = valori(caso, { id: "tipo_patrimonio" });
    return casi.filter(function (c) {
      if (c.id === caso.id || !c.punteggi_voci) return false;
      return valori(c, { id: "tipo_patrimonio" }).some(function (t) { return tipi.indexOf(t) >= 0; });
    });
  }

  function media(numeri) {
    if (!numeri.length) return null;
    return numeri.reduce(function (s, n) { return s + n; }, 0) / numeri.length;
  }

  // Una voce: scala 0–100 con il caso (colore dell'indice), la media dei casi simili
  // (vuoto, unito al caso da un segmento) e il caso più vicino (cerchio
  // --color-10). Se il caso più vicino coincide con il caso o con la media,
  // il suo cerchio è più grande e sta dietro: due cerchi concentrici
  var COINCIDONO = 1;   // punti di distanza sotto cui due segni coincidono

  function rigaVoce(nome, valore, valoreMedia, valoreVicino) {
    var li = crea("li", "caso__voce-indice");
    li.appendChild(crea("span", "caso__voce-nome text-label", nome));

    var scala = crea("span", "caso__scala");
    scala.setAttribute("aria-hidden", "true");
    function punto(classe, v) {
      var el = crea("span", "caso__scala-punto caso__scala-punto--" + classe);
      el.style.setProperty("--v", v);
      scala.appendChild(el);
    }
    if (valoreMedia != null) {
      var seg = crea("span", "caso__scala-segmento");
      seg.style.setProperty("--da", Math.min(valore, valoreMedia));
      seg.style.setProperty("--a", Math.max(valore, valoreMedia));
      scala.appendChild(seg);
    }
    // il caso più vicino prima degli altri: resta dietro
    if (valoreVicino != null) {
      var coincide = Math.abs(valoreVicino - valore) < COINCIDONO ||
        (valoreMedia != null && Math.abs(valoreVicino - valoreMedia) < COINCIDONO);
      punto("vicino" + (coincide ? " caso__scala-punto--grande" : ""), valoreVicino);
    }
    if (valoreMedia != null) punto("media", valoreMedia);
    punto("caso", valore);
    li.appendChild(scala);

    var testo = crea("span", "caso__voce-valori text-label", String(Math.round(valore)));
    if (valoreMedia != null) testo.appendChild(crea("span", "caso__voce-media", " · media " + Math.round(valoreMedia)));
    if (valoreVicino != null) testo.appendChild(crea("span", "caso__voce-media", " · vicino " + Math.round(valoreVicino)));
    li.appendChild(testo);
    return li;
  }

  // Caso con il punteggio dell'indice più vicino (a pari distanza il primo
  // in ordine alfabetico)
  function piuVicino(caso, casi, indice) {
    var valore = caso[indice.id];
    if (typeof valore !== "number") return null;
    var vicino = null;
    casi.forEach(function (c) {
      if (c.id === caso.id || typeof c[indice.id] !== "number") return;
      var d = Math.abs(c[indice.id] - valore);
      if (!vicino || d < vicino.d ||
          (d === vicino.d && (c.titolo || "").localeCompare(vicino.caso.titolo || "", "it") < 0)) {
        vicino = { caso: c, d: d };
      }
    });
    return vicino && vicino.caso;
  }

  function vociIndici(caso, casi) {
    var punteggi = caso.punteggi_voci;
    if (!punteggi || typeof punteggi !== "object") return null;
    var confronto = simili(caso, casi);

    var sezione = crea("section", "caso__indici-voci");
    var h2 = crea("h2", "caso__titolo-gruppo text-h4", "Le voci degli indici");
    h2.id = "caso-voci-indici";
    sezione.setAttribute("aria-labelledby", h2.id);
    sezione.appendChild(h2);
    sezione.appendChild(crea("p", "caso__nota text-label", (confronto.length
      ? "Confronto con la media di " + confronto.length + " casi studio con almeno un tipo di patrimonio in comune"
      : "Nessun caso studio con lo stesso tipo di patrimonio") +
      " e, per ogni indice, con il caso studio dal punteggio più vicino."));

    var legenda = crea("p", "caso__legenda-voci text-label");
    [["caso", "Questo caso"], ["media", "Media dei casi simili"], ["vicino", "Caso più vicino"]].forEach(function (k) {
      if (k[0] === "media" && !confronto.length) return;
      var v = crea("span", "caso__legenda-voce");
      var punto = crea("span", "caso__scala-punto caso__scala-punto--" + k[0] + " caso__scala-punto--legenda");
      punto.setAttribute("aria-hidden", "true");
      v.appendChild(punto);
      v.appendChild(document.createTextNode(k[1]));
      legenda.appendChild(v);
    });
    sezione.appendChild(legenda);

    // Gli indici: una colonna, da L due (css/caso.css)
    var griglia = crea("div", "caso__indici-griglia");
    sezione.appendChild(griglia);

    INDICI.forEach(function (indice) {
      var voci = punteggi[indice.chiave];
      if (!voci || typeof voci !== "object") return;
      var nomi = Object.keys(voci).filter(function (n) { return typeof voci[n] === "number"; });
      if (!nomi.length) return;
      var vicino = piuVicino(caso, casi, indice);
      var vociVicino = vicino ? ((vicino.punteggi_voci || {})[indice.chiave] || {}) : {};

      var blocco = crea("div", "caso__indice " + indice.classe);
      var testa = crea("div", "caso__indice-testa");
      var titolo = crea("h3", "caso__indice-titolo text-body-small", indice.nome);
      if (typeof caso[indice.id] === "number") {
        titolo.appendChild(crea("span", "caso__indice-valore", " " + Math.round(caso[indice.id])));
      }
      testa.appendChild(titolo);
      if (confronto.length) {
        var valoriIndice = confronto.map(function (c) { return c[indice.id]; })
          .filter(function (v) { return typeof v === "number"; });
        if (valoriIndice.length) {
          testa.appendChild(crea("p", "caso__indice-confronto text-label",
            "Media dei casi simili: " + Math.round(media(valoriIndice))));
        }
      }
      if (vicino) {
        var riga = crea("p", "caso__indice-confronto text-label", "Caso più vicino: ");
        var a = crea("a", "caso__link", vicino.titolo || vicino.id);
        a.href = "caso.html?id=" + encodeURIComponent(vicino.id);
        a.title = vicino.titolo || "";
        riga.appendChild(a);
        riga.appendChild(document.createTextNode(" " + Math.round(vicino[indice.id])));
        testa.appendChild(riga);
      }
      blocco.appendChild(testa);

      var ul = crea("ul", "caso__voci-indice");
      nomi.forEach(function (nome) {
        var valoreMedia = confronto.length ? media(confronto.map(function (c) {
          var v = c.punteggi_voci[indice.chiave];
          return v && typeof v[nome] === "number" ? v[nome] : null;
        }).filter(function (v) { return v != null; })) : null;
        var valoreVicino = typeof vociVicino[nome] === "number" ? vociVicino[nome] : null;
        ul.appendChild(rigaVoce(nome, voci[nome], valoreMedia, valoreVicino));
      });
      blocco.appendChild(ul);
      griglia.appendChild(blocco);
    });
    return griglia.children.length ? sezione : null;
  }

  // Potenziale del patrimonio (titolo H4) e voci degli indici: la parte
  // sinistra della seconda riga del corpo
  function sviluppiEApertura(caso, casi) {
    var div = crea("div", "caso__presentazione");
    // Aspetto dei gruppi del presente (a tutta larghezza), ma sempre aperto
    GRUPPI.forEach(function (g) {
      if (!g.inPresentazione) return;
      var s = gruppo(caso, g);
      if (!s) return;
      s.classList.add("caso__gruppo--fisso");
      var contenitore = crea("div", "caso__espandibili caso__espandibili--futuro");
      contenitore.appendChild(s);
      div.appendChild(contenitore);
    });
    var voci = vociIndici(caso, casi);
    if (voci) div.appendChild(voci);
    return div.children.length ? div : null;
  }

  // Potenziale: barre degli indici (stato attuale e margine fino a 100,
  // come l'esempio della pagina Info) e potenziale di valorizzazione
  function potenziale(caso, totale) {
    var figure = crea("figure", "esempio caso__potenziale");
    var titolo = crea("figcaption", "esempio__titolo");
    titolo.appendChild(crea("span", "text-h4", "Potenziale di valorizzazione"));
    if (typeof caso.potenziale_valorizzazione === "number") {
      var riga = numero(caso.potenziale_valorizzazione) + " / 100";
      if (caso.classifica_potenziale) riga += " · " + caso.classifica_potenziale + "° su " + totale + " casi studio";
      titolo.appendChild(crea("span", "text-label", riga));
    }
    figure.appendChild(titolo);

    var ul = crea("ul", "esempio__barre");
    INDICI.forEach(function (indice) {
      var v = caso[indice.id];
      if (typeof v !== "number") return;
      var attuale = Math.round(v);
      var li = crea("li", "barra " + indice.classe);
      li.style.setProperty("--valore", attuale);
      li.appendChild(crea("span", "barra__nome text-body-small", indice.nome));
      var traccia = crea("span", "barra__traccia");
      traccia.setAttribute("aria-hidden", "true");
      traccia.appendChild(crea("span", "barra__attuale"));
      li.appendChild(traccia);
      var valore = crea("span", "barra__valore");
      valore.appendChild(crea("span", "barra__margine text-h4", "+" + (100 - attuale)));
      valore.appendChild(document.createTextNode(" "));
      valore.appendChild(crea("span", "barra__stato text-label", "attuale " + attuale));
      li.appendChild(valore);
      ul.appendChild(li);
    });
    if (!ul.children.length) return null;
    figure.appendChild(ul);
    return figure;
  }

  // Un gruppo di campi. Se espandibile è un <details> chiuso: il titolo
  // (nel <summary>) lo apre e lo richiude, anche da tastiera
  function gruppo(caso, g) {
    var elenco = elencoVoci(caso, g.campi);
    if (!elenco) return null;
    var h2 = crea("h2", "caso__titolo-gruppo text-h3", g.titolo);
    // id dal titolo (es. "caso-gruppo-accessibilita-e-servizi"): unico
    h2.id = "caso-gruppo-" + g.titolo.toLowerCase().normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    var sezione;
    if (g.espandibile) {
      sezione = crea("details", "caso__gruppo caso__gruppo--espandibile");
      var sommario = crea("summary", "caso__sommario text-h3");
      sommario.appendChild(h2);
      sezione.appendChild(sommario);
    } else {
      sezione = crea("section", "caso__gruppo");
      sezione.setAttribute("aria-labelledby", h2.id);
      sezione.appendChild(h2);
    }
    sezione.appendChild(elenco);
    return sezione;
  }

  /* ------------------------------------------------------------------------
     Pagina
     ------------------------------------------------------------------------ */
  function messaggio(testo) {
    main.textContent = "";
    var sezione = crea("section", "section caso__intro");
    sezione.appendChild(crea("p", "caso__messaggio text-body", testo));
    var a = crea("a", "caso__indietro text-label", "Torna all’archivio");
    a.href = "archivio.html";
    sezione.appendChild(a);
    main.appendChild(sezione);
    main.removeAttribute("aria-busy");
  }

  function render(caso, casi) {
    var totale = casi.length;
    document.title = "Heritage Flow — " + (caso.titolo || "Caso studio");
    main.textContent = "";
    // Intestazione e corpo in un'unica sezione: da L una griglia a due
    // colonne (css/caso.css), con le immagini allineate in alto al titolo
    // e il grafico allineato ai possibili sviluppi:
    //   occhiello, titolo, sottotitolo, dati, descrizione | immagini
    //   possibili sviluppi e apertura                     | potenziale
    // su mobile una colonna: … descrizione, immagini, potenziale, sviluppi,
    // apertura
    var scheda = intestazione(caso);
    scheda.classList.add("caso__scheda");
    if (caso.descrizione) scheda.appendChild(crea("p", "caso__descrizione text-body", caso.descrizione));
    var foto = immagini(caso);
    if (foto) {
      scheda.appendChild(foto);
      // Con le immagini, da L il potenziale va a sinistra (css/caso.css)
      scheda.classList.add("caso__scheda--immagini");
    }
    var sinistra = sviluppiEApertura(caso, casi);
    if (sinistra) scheda.appendChild(sinistra);
    var pot = potenziale(caso, totale);
    if (pot) scheda.appendChild(pot);
    main.appendChild(scheda);

    // Gruppi sotto la scheda: prima le sezioni espandibili (Patrimonio …
    // Ecosistema, con l'apertura al pubblico in Accessibilità e servizi), chiuse, in un
    // elenco compatto; poi Fonti
    var gruppi = crea("div", "section caso__gruppi");
    var espandibili = crea("div", "caso__espandibili");
    GRUPPI.forEach(function (g) {
      if (g.inPresentazione) return;
      var s = gruppo(caso, g);
      if (!s) return;
      (g.espandibile ? espandibili : gruppi).appendChild(s);
    });
    if (espandibili.children.length) gruppi.insertBefore(espandibili, gruppi.firstChild);
    main.appendChild(gruppi);
    applicaVista();
    main.removeAttribute("aria-busy");
  }

  if (!id) {
    messaggio("Nessun caso studio indicato.");
    return;
  }

  window.HFDati.osserva(function (dati) {
    var caso = dati.casi.filter(function (c) { return c.id === id; })[0];
    if (!caso) {
      messaggio("Caso studio non trovato.");
      return;
    }
    render(caso, dati.casi);
  }).catch(function (errore) {
    console.error("Caso studio: dati non disponibili.", errore);
    messaggio("Non è stato possibile caricare il caso studio. Riprova più tardi.");
  });
})();
