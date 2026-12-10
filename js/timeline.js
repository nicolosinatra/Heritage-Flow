/* ==========================================================================
   Timeline — Heritage Flow (timeline.html, css/timeline.css)
   Figma: "Dataviz - 1 - Timeline". Ogni caso studio è un rettangolo nero
   che va dal suo anno di inizio all'anno di fine (o all'anno attuale se è
   in corso), sopra un asse orizzontale. Dentro, una linea colorata per ogni
   valore della categoria scelta nel menu in alto (all'inizio i tipi di
   patrimonio). I rettangoli si impilano dal basso: ognuno sta sopra quelli
   che occupa in orizzontale.
   - Menu in alto: la categoria delle linee (CATEGORIE).
   - Menu sotto l'asse: primo e ultimo anno dell'intervallo; si vedono i
     casi attivi in almeno un anno dell'intervallo, tagliati ai suoi bordi.
   - Puntatore su un rettangolo: etichetta con nome e anni (Figma); click:
     scheda del caso studio.
   I casi senza anno di inizio non hanno posto sull'asse e non compaiono.
   ========================================================================== */

(function () {
  "use strict";

  var main = document.querySelector(".timeline");
  if (!main || !window.HFDati) return;

  var grafico = main.querySelector('[data-timeline="grafico"]');
  var lista = main.querySelector('[data-timeline="casi"]');
  var legenda = main.querySelector('[data-timeline="legenda"]');
  var etichetta = main.querySelector('[data-timeline="etichetta"]');
  var selCategoria = main.querySelector('[data-timeline="categoria"]');
  var selInizio = main.querySelector('[data-timeline="inizio"]');
  var selFine = main.querySelector('[data-timeline="fine"]');

  var ANNO = new Date().getFullYear();

  // Categorie delle linee: campo dei dati ed etichetta del menu
  var CATEGORIE = [
    { id: "tipo_patrimonio", nome: "Tipi di patrimonio" },
    { id: "dimensione_patrimonio", nome: "Dimensione del patrimonio" },
    { id: "forma_patrimonio", nome: "Forma del patrimonio" },
    { id: "macrosettore", nome: "Macrosettori" },
    { id: "settore_attivita", nome: "Settori di attività" },
    { id: "fruitore_attuale", nome: "Fruitori" },
    { id: "fasce_eta_fruitore", nome: "Fasce d’età" }
  ];

  // Colori delle linee, nell'ordine dei valori (variabili di style.css)
  var COLORI = ["--color-9", "--color-5", "--color-7", "--color-4", "--color-13",
    "--color-light", "--color-8", "--color-6", "--color-2", "--color-3",
    "--color-12", "--color-10", "--color-14", "--color-11", "--color-15"];

  // Anni tra cui scegliere inizio e fine dell'intervallo
  var ANNI = [1600, 1700, 1800, 1900, 1950, 2000];

  var casi = [];
  var stato = { categoria: CATEGORIE[0].id, inizio: null, fine: ANNO };

  /* ------------------------------------------------------------------------
     Dati
     ------------------------------------------------------------------------ */
  function crea(tag, classe, testo) {
    var el = document.createElement(tag);
    if (classe) el.className = classe;
    if (testo != null) el.textContent = testo;
    return el;
  }

  // "Patrimonio industriale" → "industriale"
  function voce(v) {
    return String(v).replace(/^patrimonio\s+/i, "").trim();
  }

  function valori(caso, campo) {
    var v = caso[campo];
    if (v == null || v === "") return [];
    return (Array.isArray(v) ? v : [v]).map(voce).filter(Boolean);
  }

  function fineCaso(caso) {
    if (caso.in_corso || caso.anno_fine == null) return ANNO;
    return caso.anno_fine;
  }

  function testoAnni(caso) {
    var fine = caso.in_corso ? "in corso" : (caso.anno_fine != null ? String(caso.anno_fine) : "in corso");
    return caso.anno_inizio + " – " + fine;
  }

  // Valori della categoria presenti nei dati, in ordine alfabetico, con
  // il loro colore
  function voci(campo) {
    var tutte = [];
    casi.forEach(function (c) {
      valori(c, campo).forEach(function (v) {
        if (tutte.indexOf(v) < 0) tutte.push(v);
      });
    });
    tutte.sort(function (a, b) { return a.localeCompare(b, "it"); });
    var colori = {};
    tutte.forEach(function (v, i) { colori[v] = COLORI[i % COLORI.length]; });
    return { elenco: tutte, colori: colori };
  }

  /* ------------------------------------------------------------------------
     Menu
     ------------------------------------------------------------------------ */
  function opzioni(select, elenco, scelto) {
    select.textContent = "";
    elenco.forEach(function (o) {
      var op = crea("option", null, o.nome);
      op.value = o.id;
      if (String(o.id) === String(scelto)) op.selected = true;
      select.appendChild(op);
    });
  }

  function menuAnni() {
    opzioni(selInizio, ANNI.filter(function (a) { return a < stato.fine; })
      .map(function (a) { return { id: a, nome: String(a) }; }), stato.inizio);
    opzioni(selFine, ANNI.concat([ANNO]).filter(function (a) { return a > stato.inizio; })
      .map(function (a) { return { id: a, nome: String(a) }; }), stato.fine);
  }

  opzioni(selCategoria, CATEGORIE, stato.categoria);

  selCategoria.addEventListener("change", function () {
    stato.categoria = selCategoria.value;
    disegna();
  });
  selInizio.addEventListener("change", function () {
    stato.inizio = +selInizio.value;
    menuAnni();
    disegna();
  });
  selFine.addEventListener("change", function () {
    stato.fine = +selFine.value;
    menuAnni();
    disegna();
  });

  /* ------------------------------------------------------------------------
     Disegno
     ------------------------------------------------------------------------ */
  function misura(nome) {
    return parseFloat(getComputedStyle(main).getPropertyValue(nome)) || 0;
  }

  function disegna() {
    var v = voci(stato.categoria);

    // Legenda
    legenda.textContent = "";
    v.elenco.forEach(function (nome) {
      var li = crea("li", "timeline__voce text-label");
      var seg = crea("span", "timeline__segno");
      seg.style.setProperty("--linea-colore", "var(" + v.colori[nome] + ")");
      li.appendChild(seg);
      li.appendChild(crea("span", null, nome));
      legenda.appendChild(li);
    });

    // Casi attivi nell'intervallo, dal più lungo (prima l'inizio più antico)
    var inizio = stato.inizio, fine = stato.fine;
    var visibili = casi.filter(function (c) {
      return c.anno_inizio <= fine && fineCaso(c) >= inizio;
    }).sort(function (a, b) {
      return a.anno_inizio - b.anno_inizio || fineCaso(b) - fineCaso(a);
    });

    var larghezza = lista.clientWidth;
    var minimo = misura("--timeline-barra-minima");
    var lato = misura("--timeline-lato");
    var linea = misura("--timeline-linea");
    var spazio = misura("--timeline-spazio");
    var scala = larghezza / (fine - inizio);

    // Impilati dal basso: ogni rettangolo sopra i più alti che incontra
    var posati = [];
    var altezzaTotale = 0;
    lista.textContent = "";
    visibili.forEach(function (c) {
      var da = Math.max(c.anno_inizio, inizio);
      var a = Math.min(fineCaso(c), fine);
      var x = (da - inizio) * scala;
      var w = Math.max((a - da) * scala, minimo);
      if (x + w > larghezza) x = Math.max(0, larghezza - w);
      var righe = valori(c, stato.categoria).filter(function (n) { return v.colori[n]; });
      if (!righe.length) righe = [null];
      var h = 2 * spazio + righe.length * linea + (righe.length - 1) * spazio;
      var y = 0;
      posati.forEach(function (p) {
        if (x < p.x + p.w + 1 && p.x < x + w + 1) y = Math.max(y, p.y + p.h + spazio);
      });
      posati.push({ x: x, w: w, y: y, h: h });
      altezzaTotale = Math.max(altezzaTotale, y + h);

      var li = crea("li", "timeline__caso");
      var link = crea("a", "timeline__barra");
      link.href = "caso.html?id=" + encodeURIComponent(c.id);
      link.style.left = x + "px";
      link.style.width = w + "px";
      link.style.bottom = y + "px";
      link.setAttribute("aria-label", (c.titolo || c.id) + ", " + testoAnni(c) +
        (righe[0] ? ". " + righe.join(", ") : ""));
      link.dataset.nome = c.titolo || c.id;
      link.dataset.anni = testoAnni(c);
      righe.forEach(function (n) {
        var r = crea("span", "timeline__linea");
        if (n) r.style.setProperty("--linea-colore", "var(" + v.colori[n] + ")");
        else r.classList.add("timeline__linea--vuota");
        link.appendChild(r);
      });
      li.appendChild(link);
      lista.appendChild(li);
    });
    lista.style.height = altezzaTotale + "px";
    nascondiEtichetta();
  }

  /* ------------------------------------------------------------------------
     Etichetta: nome e anni del caso sotto il puntatore, in basso a
     sinistra del rettangolo all'altezza del puntatore (Figma)
     ------------------------------------------------------------------------ */
  function mostraEtichetta(barra, clientX) {
    var g = grafico.getBoundingClientRect();
    var b = barra.getBoundingClientRect();
    etichetta.textContent = "";
    etichetta.appendChild(crea("span", null, barra.dataset.nome));
    etichetta.appendChild(crea("span", null, barra.dataset.anni));
    etichetta.hidden = false;
    var x = (clientX == null ? b.left + misura("--timeline-lato") : clientX) - g.left;
    // non oltre il bordo destro del grafico
    x = Math.min(x, g.width - etichetta.offsetWidth);
    etichetta.style.left = Math.max(0, x) + "px";
    etichetta.style.top = (b.bottom - g.top) + "px";
  }

  function nascondiEtichetta() {
    etichetta.hidden = true;
  }

  lista.addEventListener("pointermove", function (e) {
    var barra = e.target.closest(".timeline__barra");
    if (barra) mostraEtichetta(barra, e.clientX);
    else nascondiEtichetta();
  });
  lista.addEventListener("pointerleave", nascondiEtichetta);
  lista.addEventListener("focusin", function (e) {
    var barra = e.target.closest(".timeline__barra");
    if (barra) mostraEtichetta(barra, null);
  });
  lista.addEventListener("focusout", nascondiEtichetta);

  /* ------------------------------------------------------------------------
     Avvio
     ------------------------------------------------------------------------ */
  var attesa;
  new ResizeObserver(function () {
    clearTimeout(attesa);
    attesa = setTimeout(function () { if (casi.length) disegna(); }, 100);
  }).observe(lista);

  window.HFDati.osserva(function (dati) {
    casi = (dati.casi || []).filter(function (c) { return c.anno_inizio != null; });
    if (stato.inizio == null) {
      // il secolo del caso più antico
      var primo = Math.min.apply(null, casi.map(function (c) { return c.anno_inizio; }).concat([ANNO]));
      var scelti = ANNI.filter(function (a) { return a <= primo; });
      stato.inizio = scelti.length ? scelti[scelti.length - 1] : ANNI[0];
    }
    menuAnni();
    disegna();
  }).catch(function (errore) {
    console.error("Timeline: dati non disponibili.", errore);
  });
})();
