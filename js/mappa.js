/* ==========================================================================
   Pagina Mappa — scrollytelling con Mapbox
   - Ogni .step della colonna destra è un passo (data-step). Quando un passo
     attraversa la metà dello schermo diventa attivo: data-step su .mappa
     cambia la legenda (CSS) e la mappa aggiorna i suoi livelli (qui sotto).
   - Passi:  flow        → archi del flow generato (Figma: Dataviz-1)
             potenziale  → punti colorati per classe (Figma: Dataviz-2)
             tipologia   → punti per tipo di patrimonio (Figma: Dataviz-3)
             territorio  → reti attive di ogni ente (bolle a spicchi)
             eta         → punti divisi per fasce di età del pubblico
             indici      → spicchi per potenziale di ogni indice + profilo dei potenziali
             aziende     → realtà del settore automotive (foglio
                           "Mappatura contesto"): punti per tipologia,
                           province con trama per numero di realtà,
                           scheda della provincia al click
   - I casi studio arrivano dal Google Sheet (js/dati-casi.js). Restano
     quelli che rispettano la frase di "Genera" (HFMappa.filtra, chiamata
     da js/genera.js); il flow li visita da ovest verso est passando ogni
     volta al più vicino. Classi e tipi sono in js/mappa-dati.js.
   - Elenco enti, legende e grafici a bolle si rigenerano a ogni filtro e a
     ogni versione nuova dei dati.
   - Passando su un ente (mappa, elenco o bolla) si evidenzia ovunque.
   ========================================================================== */

(function () {
  "use strict";

  var root = document.querySelector(".mappa");
  var DATI = window.HF_MAPPA;
  if (!root || !DATI || !window.HFDati) return;

  var CONFIG = window.HF_MAPBOX || {};
  var SVG_NS = "http://www.w3.org/2000/svg";
  var TRANSITION = { duration: 600, delay: 0 };

  var currentStep = root.dataset.step;
  var map = null;
  var mapReady = false;

  // Casi del flow corrente, nell'ordine delle tappe (aggiorna())
  DATI.patrimoni = [];
  DATI.flow = [];
  var byId = {};

  /* Realtà del settore automotive (passo "aziende"), da
     HFDati.osservaContesto: una per riga del foglio "Mappatura" */
  var realta = [];          // { id, nome, tipo, tipologie, coordinate, comune, prov }
  var realtaById = {};
  var provinceRealta = [];  // { chiave, nome, sigla, realta, comuni }, dalla più ricca
  var tipiRealtaById = {};
  DATI.realta.forEach(function (t) { tipiRealtaById[t.id] = t; });

  /* ------------------------------------------------------------------------
     Dal foglio ai patrimoni della mappa
     ------------------------------------------------------------------------ */
  var tutti = [];        // tutti i casi con coordinate
  var filtri = null;     // frase di "Genera": { periodo, gruppi }
  var ANNO_ATTUALE = new Date().getFullYear();

  function lista(v) {
    if (v == null || v === "") return [];
    return Array.isArray(v) ? v : [v];
  }

  // Forme del patrimonio → tipi dei grafici (id di DATI.tipi, nel loro
  // ordine): ogni forma conta per conto suo; vuoto = fisico
  function tipiDi(caso) {
    var forme = lista(caso.forma_patrimonio).map(function (v) { return String(v).toLowerCase(); });
    var tipi = DATI.tipi.filter(function (t) {
      return forme.some(function (v) { return new RegExp("\\b" + t.id + "\\b").test(v); });
    }).map(function (t) { return t.id; });
    return tipi.length ? tipi : ["fisico"];
  }

  // Le voci della frase e quelle del foglio sono scritte in modo diverso
  // ("gli amatori" / "amatori", "materiale - tangibile" / "Patrimonio
  // materiale (tangibile)", "bambini: 0–10" / "Bambini: 0-10"): si
  // confrontano le parole, senza articoli, preposizioni e "patrimonio"
  var PAROLE_VUOTE = ["e", "di", "del", "della", "dello", "dei", "degli", "delle",
    "i", "il", "lo", "la", "le", "l", "gli", "patrimonio", "settore"];

  function chiave(testo) {
    return String(testo).toLowerCase().split(/[^a-z0-9àèéìòù]+/).filter(function (w) {
      return w && PAROLE_VUOTE.indexOf(w) < 0;
    }).join(" ");
  }

  // Campi del foglio confrontati con le voci della frase
  var CAMPI_FRASE = ["tipo_patrimonio", "dimensione_patrimonio", "forma_patrimonio", "macrosettore",
    "settore_attivita", "fruitore_attuale", "fasce_eta_fruitore"];

  function daCaso(caso) {
    if (typeof caso.lon !== "number" || typeof caso.lat !== "number") return null;
    var p = {
      id: caso.id,
      nome: caso.titolo || caso.id,
      prov: window.HFDati.sigla(caso.provincia),
      coordinate: [caso.lon, caso.lat],
      potenziale: typeof caso.potenziale_valorizzazione === "number" ? caso.potenziale_valorizzazione : 0,
      tipi: tipiDi(caso),
      caso: caso,
      chiavi: {}
    };
    CAMPI_FRASE.forEach(function (campo) {
      lista(caso[campo]).forEach(function (v) { p.chiavi[chiave(v)] = true; });
    });
    p.tipi.forEach(function (t) { p.chiavi[t] = true; });   // senza forma conta come "fisico"

    // Relazioni con il territorio: righe di siti, stakeholder ed eventi
    p.reti = {};
    p.retiTotale = 0;
    (DATI.reti || []).forEach(function (r) {
      p.reti[r.id] = lista(caso[r.id]).length;
      p.retiTotale += p.reti[r.id];
    });
    // Fasce di età del fruitore attuale (id di DATI.eta presenti)
    var fasce = lista(caso.fasce_eta_fruitore).map(function (v) {
      return String(v).split(":")[0].trim().toLowerCase();
    });
    p.eta = (DATI.eta || []).filter(function (f) { return fasce.indexOf(f.id) >= 0; })
      .map(function (f) { return f.id; });
    // Indici e indice più alto (a pari valore il primo dell'elenco)
    p.indici = {};
    p.forte = "";
    (DATI.indici || []).forEach(function (ind) {
      var v = caso[ind.campo];
      p.indici[ind.id] = typeof v === "number" ? v : null;
      if (typeof v === "number" && (!p.forte || v > p.indici[p.forte])) p.forte = ind.id;
    });
    // Indice con più potenziale di miglioramento (potenziale_<indice> più
    // alto, a pari valore il primo dell'elenco): colore nel passo "potenziale"
    p.potenziali = {};
    p.leva = "";
    (DATI.indici || []).forEach(function (ind) {
      var v = caso["potenziale_" + ind.id];
      p.potenziali[ind.id] = typeof v === "number" ? v : null;
      if (typeof v === "number" && (!p.leva || v > p.potenziali[p.leva])) p.leva = ind.id;
    });
    return p;
  }

  // Una riga del foglio "Mappatura" → realtà della mappa. Tipo: la prima
  // tipologia nota (js/mappa-dati.js), altrimenti la prima scritta
  function daRealta(r, i) {
    if (typeof r.lon !== "number" || typeof r.lat !== "number" || !r.nome) return null;
    var tipologie = lista(r.tipologie).map(function (t) { return String(t).trim().toLowerCase(); })
      .filter(Boolean);
    var nota = tipologie.filter(function (t) { return tipiRealtaById[t]; })[0];
    return {
      id: "realta-" + i,
      nome: String(r.nome).trim(),
      tipo: nota || tipologie[0] || "",
      tipologie: tipologie,
      coordinate: [r.lon, r.lat],
      comune: r.comune || "",
      provincia: r.provincia || "",
      prov: window.HFDati.sigla(r.provincia)
    };
  }

  // Province con almeno una realtà, dalla più ricca (a pari numero per
  // nome); comuni: quanti comuni diversi
  function raggruppaProvince() {
    var perChiave = {};
    provinceRealta = [];
    realtaById = {};
    realta.forEach(function (r) {
      realtaById[r.id] = r;
      var k = chiaveComune(r.provincia);
      if (!k) return;
      if (!perChiave[k]) {
        perChiave[k] = { chiave: k, nome: r.provincia, sigla: r.prov, realta: [], visti: {} };
        provinceRealta.push(perChiave[k]);
      }
      perChiave[k].realta.push(r);
      perChiave[k].visti[chiaveComune(r.comune)] = true;
    });
    provinceRealta.forEach(function (p) { p.comuni = Object.keys(p.visti).length; delete p.visti; });
    provinceRealta.sort(function (a, b) {
      return b.realta.length - a.realta.length || a.nome.localeCompare(b.nome, "it");
    });
  }

  // Tipologie presenti nei dati, nell'ordine di js/mappa-dati.js
  function tipiRealtaPresenti() {
    return DATI.realta.filter(function (t) {
      return realta.some(function (r) { return r.tipo === t.id; });
    });
  }

  // Come l'archivio: un caso senza anno di inizio passa sempre; se è in
  // corso arriva a oggi
  function nelPeriodo(caso, inizio, fine) {
    if (caso.anno_inizio == null) return true;
    var ultimo = caso.in_corso ? ANNO_ATTUALE : (caso.anno_fine != null ? caso.anno_fine : caso.anno_inizio);
    if (fine != null && caso.anno_inizio > fine) return false;
    if (inizio != null && ultimo < inizio) return false;
    return true;
  }

  // Ogni gruppo di voci della frase (es. tipo di patrimonio, fasce di età)
  // va rispettato; dentro un gruppo basta una delle voci scelte
  function rispetta(p) {
    if (!filtri) return true;
    var per = filtri.periodo;
    if (per && !nelPeriodo(p.caso, +per.dal, per.al === "oggi" ? null : +per.al)) return false;
    return (filtri.gruppi || []).every(function (voci) {
      return voci.some(function (v) { return p.chiavi[chiave(v)]; });
    });
  }

  // Ordine delle tappe: dal caso più a ovest, ogni volta il più vicino
  function ordinaFlow(scelti) {
    var resto = scelti.slice();
    var ordine = [];
    if (!resto.length) return ordine;
    var corrente = resto.reduce(function (a, b) { return b.coordinate[0] < a.coordinate[0] ? b : a; });
    while (corrente) {
      ordine.push(corrente);
      resto.splice(resto.indexOf(corrente), 1);
      var da = corrente;
      var cos = Math.cos(da.coordinate[1] * Math.PI / 180);
      corrente = null;
      var minimo = Infinity;
      resto.forEach(function (p) {
        var dx = (p.coordinate[0] - da.coordinate[0]) * cos;
        var dy = p.coordinate[1] - da.coordinate[1];
        var d = dx * dx + dy * dy;
        if (d < minimo) { minimo = d; corrente = p; }
      });
    }
    return ordine;
  }

  function numero(v) {
    return v.toLocaleString("it-IT", { maximumFractionDigits: 1 });
  }

  /* Colori dalle variabili CSS di style.css (unica fonte) */
  var styles = getComputedStyle(document.documentElement);
  function cssColor(name) {
    return styles.getPropertyValue(name).trim();
  }

  var tipiById = {};
  DATI.tipi.forEach(function (t) { tipiById[t.id] = t; });

  /* ------------------------------------------------------------------------
     Colonna destra e legende
     ------------------------------------------------------------------------ */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  // Link alla scheda del caso studio (caso.html)
  function linkScheda(p, classe, testo) {
    var a = el("a", classe, testo);
    a.href = "caso.html?id=" + encodeURIComponent(p.id);
    if (!testo) a.setAttribute("aria-label", "Scheda del caso studio: " + p.nome);
    return a;
  }

  function renderEnti() {
    var list = root.querySelector('[data-elenco="enti"]');
    if (!list) return;
    list.textContent = "";
    list.removeAttribute("aria-busy");
    if (!DATI.patrimoni.length) {
      // Flow vuoto: messaggio e pulsante per tornare a "Genera" (la frase
      // scelta resta, si può modificare)
      var vuoto = el("li", "enti__vuoto");
      vuoto.appendChild(el("p", "text-body", "Nessun caso studio corrisponde al flow scelto."));
      if (window.HFGenera) {
        var nuovo = el("button", "genera__bottone text-h4", "Genera un nuovo flow");
        nuovo.type = "button";
        nuovo.addEventListener("click", function () { window.HFGenera.apri(); });
        vuoto.appendChild(nuovo);
      }
      list.appendChild(vuoto);
      return;
    }
    DATI.patrimoni.forEach(function (p) {
      var li = el("li");
      li.dataset.id = p.id;
      // Nome e provincia: zoom sul caso studio nella mappa
      var zoom = el("button", "enti__zoom text-label");
      zoom.type = "button";
      zoom.setAttribute("aria-label", p.nome + " (" + p.prov + "): mostra sulla mappa");
      zoom.appendChild(el("span", "enti__nome", p.nome));
      zoom.appendChild(el("span", "enti__prov", p.prov));
      zoom.addEventListener("click", function () { zoomSuEnte(p.id); });
      li.appendChild(zoom);
      // Freccia: scheda del caso studio
      li.appendChild(linkScheda(p, "enti__scheda", null));
      list.appendChild(li);
    });
  }

  function renderLegende() {
    root.querySelectorAll("[data-voci]").forEach(function (list) {
      (DATI[list.dataset.voci] || []).forEach(function (voce) {
        var li = el("li", "legenda__voce text-body");
        var chiave = el("span", "legenda__chiave");
        if (voce.colore) chiave.style.setProperty("--voce-colore", "var(" + voce.colore + ")");
        // trama del livello Mapbox (aziende): riempita da motiviAziende()
        if (voce.motivo) {
          chiave.classList.add("legenda__chiave--motivo");
          chiave.dataset.motivo = voce.motivo;
          if (voce.motivoPiu) chiave.dataset.motivoPiu = voce.motivoPiu;
        }
        li.appendChild(chiave);
        // Etichetta intera e breve: il CSS mostra la breve in XS e S
        li.appendChild(el("span", "legenda__testo", voce.etichetta));
        if (voce.breve) li.appendChild(el("span", "legenda__testo-breve", voce.breve));
        list.appendChild(li);
      });
    });
  }

  function svg(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }

  function bolla(x, y, r, colore, etichetta, fontSize, titolo) {
    var g = svg("g", { "class": "bolla" });
    var t = svg("title");
    t.textContent = titolo;
    g.appendChild(t);
    g.appendChild(svg("circle", { cx: x, cy: y, r: r, fill: colore }));
    var text = svg("text", { x: x, y: y, "font-size": fontSize });
    text.textContent = etichetta;
    g.appendChild(text);
    return g;
  }

  /* Bolle come palloncini (al posto delle posizioni fisse di Figma, che
     valevano per 10 enti), compatte come nel riferimento Figma (Frame 181).
     Vincoli: i bordi laterali (larghi quanto il frame di Figma, 425) e il
     bordo in alto.
     - Una bolla alla volta si appoggia a due elementi (bolle, bordi o bordo
       in alto), quindi è tangente ad almeno due: nel punto che alza meno il
       grafico, a parità dove tocca più bolle, poi il più in alto.
     - Si provano BOLLE_PROVE ordini casuali e si tiene quello che lascia
       meno spazio vuoto (il grafico più basso), a parità quello con più
       tangenze tra bolle. Gli ordini sono casuali ma ripetibili (casualeDa): stessi
       casi → stessa disposizione.
     cerchi: [{ r, chiave }] → aggiunge x, y e restituisce il viewBox */
  var BOLLE_LARGHEZZA = 425;
  var BOLLE_PROVE = 300;
  var BOLLE_TOLLERANZA = 0.01;    // px: sotto questa distanza è tangenza

  // Numeri "casuali" ripetibili: stessi casi → stessa disposizione, così le
  // bolle non cambiano posto quando arrivano dati uguali o si ridisegna
  function casualeDa(testo) {
    var h = 2166136261;
    for (var i = 0; i < testo.length; i++) { h ^= testo.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
      h += 0x6D2B79F5;
      var t = h;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Posizioni in cui una bolla di raggio r tocca due elementi
  function appoggi(r, messi, W) {
    var punti = [[r, r], [W - r, r]];                       // angoli in alto
    messi.forEach(function (m, i) {
      var d = m.r + r;
      // bordo in alto
      var dy = r - m.y;
      if (Math.abs(dy) <= d) {
        var dx = Math.sqrt(d * d - dy * dy);
        punti.push([m.x - dx, r], [m.x + dx, r]);
      }
      // bordi laterali
      [r, W - r].forEach(function (x) {
        var ddx = x - m.x;
        if (Math.abs(ddx) <= d) {
          var ddy = Math.sqrt(d * d - ddx * ddx);
          punti.push([x, m.y - ddy], [x, m.y + ddy]);
        }
      });
      // un'altra bolla: incroci delle circonferenze allargate di r
      for (var j = i + 1; j < messi.length; j++) {
        var n = messi[j];
        var e = n.r + r;
        var vx = n.x - m.x, vy = n.y - m.y;
        var l = Math.sqrt(vx * vx + vy * vy);
        if (!l || l > d + e || l < Math.abs(d - e)) continue;
        var t = (d * d - e * e + l * l) / (2 * l);
        var h = Math.sqrt(Math.max(d * d - t * t, 0));
        var px = m.x + vx * t / l, py = m.y + vy * t / l;
        punti.push([px - vy * h / l, py + vx * h / l], [px + vy * h / l, py - vx * h / l]);
      }
    });
    return punti;
  }

  function libero(x, y, r, messi, W) {
    if (x < r - BOLLE_TOLLERANZA || x > W - r + BOLLE_TOLLERANZA || y < r - BOLLE_TOLLERANZA) return false;
    return messi.every(function (m) {
      return Math.hypot(m.x - x, m.y - y) >= m.r + r - BOLLE_TOLLERANZA;
    });
  }

  // Tangenze con le altre bolle (i bordi non contano)
  function tangenze(x, y, r, messi) {
    var n = 0;
    messi.forEach(function (m) { if (Math.abs(Math.hypot(m.x - x, m.y - y) - m.r - r) < 0.5) n++; });
    return n;
  }

  // Una disposizione con le bolle nell'ordine dato. Per ogni bolla, tra le
  // posizioni d'appoggio libere: quella che alza meno il grafico, a parità
  // quella con più tangenze con altre bolle, poi la più in alto
  function disponi(ordine, W) {
    var messi = [];
    var altezza = 0;
    var contatti = 0;
    ordine.forEach(function (c) {
      var migliore = null;
      appoggi(c.r, messi, W).forEach(function (p) {
        if (!libero(p[0], p[1], c.r, messi, W)) return;
        var cand = { x: p[0], y: p[1], h: Math.max(altezza, p[1] + c.r), t: tangenze(p[0], p[1], c.r, messi) };
        if (!migliore || cand.h < migliore.h - 0.5 ||
            (cand.h < migliore.h + 0.5 && (cand.t > migliore.t ||
              (cand.t === migliore.t && cand.y < migliore.y - 0.01)))) migliore = cand;
      });
      altezza = migliore.h;
      contatti += migliore.t;
      messi.push({ c: c, x: migliore.x, y: migliore.y, r: c.r });
    });
    return { messi: messi, altezza: altezza, contatti: contatti };
  }

  // La disposizione migliore su BOLLE_PROVE ordini, in una larghezza W
  function migliorePer(cerchi, W, prove) {
    var casuale = casualeDa(cerchi.map(function (c) { return c.chiave + ":" + c.r.toFixed(2); }).join("|"));
    var migliore = null;
    for (var prova = 0; prova < prove; prova++) {
      var ordine = cerchi.slice();
      for (var i = ordine.length - 1; i > 0; i--) {
        var j = Math.floor(casuale() * (i + 1));
        var t = ordine[i]; ordine[i] = ordine[j]; ordine[j] = t;
      }
      var d = disponi(ordine, W);
      if (!migliore || d.altezza < migliore.altezza - 0.5 ||
          (d.altezza < migliore.altezza + 0.5 && d.contatti > migliore.contatti)) migliore = d;
    }
    return migliore;
  }

  /* rapporto: altezza / larghezza dello spazio del grafico (facoltativo).
     Le bolle occupano sempre tutta la larghezza. Se nella larghezza di
     sempre (BOLLE_LARGHEZZA) il grafico è troppo alto per lo spazio, si
     cerca una larghezza (in unità del grafico) più ampia, la più stretta
     con cui il grafico ci sta: le bolle restano nelle stesse proporzioni
     tra loro, si dispongono su più colonne e, scalate alla larghezza
     reale, risultano più piccole */
  var BOLLE_PROVE_RICERCA = 60;

  function impacchetta(cerchi, rapporto) {
    var W = BOLLE_LARGHEZZA;
    cerchi.forEach(function (c) { c.r = Math.min(c.r, W / 2); });
    var migliore = migliorePer(cerchi, W, BOLLE_PROVE);

    if (rapporto > 0 && migliore.altezza / W > rapporto) {
      var minimo = W;
      var massimo = Math.max(W, cerchi.reduce(function (t, c) { return t + 2 * c.r; }, 0));
      for (var passo = 0; passo < 12 && massimo - minimo > 2; passo++) {
        var medio = (minimo + massimo) / 2;
        var d = migliorePer(cerchi, medio, BOLLE_PROVE_RICERCA);
        if (d.altezza / medio <= rapporto) massimo = medio; else minimo = medio;
      }
      W = massimo;
      migliore = migliorePer(cerchi, W, BOLLE_PROVE);
    }

    migliore.messi.forEach(function (m) { m.c.x = m.x; m.c.y = m.y; });
    return "0 0 " + W + " " + migliore.altezza;
  }

  // Rapporto altezza / larghezza dello spazio di un grafico a bolle (il
  // riquadro prende lo spazio rimasto nel passo, css/mappa.css); 0 se non
  // è misurabile (pagina nascosta)
  function rapportoSpazio(fig) {
    var w = fig.clientWidth, h = fig.clientHeight;
    return w > 0 && h > 0 ? h / w : 0;
  }

  // Data viz 2 — una bolla per indice: il potenziale medio dei casi del
  // flow su quell'indice (potenziale_<indice> del foglio: il massimo tra
  // tutti i casi meno il valore del caso), cioè dove resta in media più
  // margine di miglioramento. L'area cresce con il potenziale medio; la più
  // grande ha il raggio dei grafici a bolle per gruppo (TIPI_RAGGIO_MAX)
  var POTENZIALE_RAGGIO_MIN = 16;

  function potenzialiMedi() {
    return DATI.indici.map(function (ind) {
      var valori = DATI.patrimoni.map(function (p) { return p.caso["potenziale_" + ind.id]; })
        .filter(function (v) { return typeof v === "number"; });
      var media = valori.length ? valori.reduce(function (t, v) { return t + v; }, 0) / valori.length : 0;
      return { indice: ind, chiave: ind.id, media: media };
    });
  }

  function renderGraficoPotenziale() {
    var fig = root.querySelector('[data-grafico="potenziale"]');
    if (!fig) return;
    fig.textContent = "";
    if (!DATI.patrimoni.length) return;
    var cerchi = potenzialiMedi();
    var massimo = Math.max.apply(null, cerchi.map(function (c) { return c.media; })) || 1;
    cerchi.forEach(function (c) {
      c.r = Math.max(POTENZIALE_RAGGIO_MIN, TIPI_RAGGIO_MAX * Math.sqrt(c.media / massimo));
    });
    var s = svg("svg", { preserveAspectRatio: "xMinYMin meet", viewBox: impacchetta(cerchi, rapportoSpazio(fig)), role: "img",
      "aria-label": "Potenziale medio di miglioramento per indice dei patrimoni del flow" });
    s.setAttribute("role", "group");
    cerchi.forEach(function (c) {
      var nome = c.indice.etichetta;
      var descrizione = nome + ": potenziale medio " + numero(c.media);
      var size = c.r >= 100 ? 56 : c.r >= 50 ? 32 : 24;
      // Nella bolla solo il numero: il nome dell'indice è nella targhetta
      // accanto al cursore
      var g = bollaTarghetta(c.x, c.y, c.r, cssColor(c.indice.colore), String(Math.round(c.media)), size, descrizione);
      g.dataset.id = c.indice.id;
      s.appendChild(g);
    });
    fig.appendChild(s);
    targhettaBolle(s);
  }

  /* Targhetta (Figma: targhette dei casi studio): passando su una bolla
     dei grafici (potenziale, tipologia, fasce di età) la spiegazione del
     valore segue il cursore, in basso a destra della manina
     (TARGHETTA_SCARTO) */
  var TARGHETTA_SCARTO = 16;
  var targhetta = null;

  // Bolla con la targhetta al posto del title del browser
  function bollaTarghetta(x, y, r, colore, etichetta, fontSize, descrizione) {
    var g = bolla(x, y, r, colore, etichetta, fontSize, descrizione);
    var titolo = g.querySelector("title");
    if (titolo) titolo.remove();
    g.classList.add("bolla--targhetta");
    g.setAttribute("role", "img");
    g.setAttribute("aria-label", descrizione);
    g.dataset.nome = descrizione;
    return g;
  }

  // "10 enti su 11 (91%)"
  function quotaEnti(n, totale) {
    return n + (n === 1 ? " ente" : " enti") + " su " + totale + " (" + Math.round((n / totale) * 100) + "%)";
  }

  function targhettaBolle(s) {
    if (!targhetta) {
      targhetta = el("p", "bolla-targhetta text-label");
      targhetta.setAttribute("aria-hidden", "true");
      targhetta.hidden = true;
      document.body.appendChild(targhetta);
    }
    s.addEventListener("pointermove", function (e) {
      var g = e.target.closest && e.target.closest(".bolla--targhetta");
      if (!g || e.pointerType === "touch") {
        targhetta.hidden = true;
        return;
      }
      targhetta.textContent = g.dataset.nome;
      targhetta.hidden = false;
      // non oltre il bordo destro e inferiore della finestra
      var x = Math.min(e.clientX + TARGHETTA_SCARTO, window.innerWidth - targhetta.offsetWidth);
      var y = Math.min(e.clientY + TARGHETTA_SCARTO, window.innerHeight - targhetta.offsetHeight);
      targhetta.style.transform = "translate(" + Math.max(0, x) + "px, " + Math.max(0, y) + "px)";
    });
    s.addEventListener("pointerleave", function () { targhetta.hidden = true; });
  }
  window.addEventListener("scroll", function () { if (targhetta) targhetta.hidden = true; }, { passive: true });

  // Figma: Data viz 4 — una bolla per tipo, percentuale sul totale degli
  // enti (un ente con più forme conta in più bolle: le percentuali possono
  // sommare più di 100). L'area cresce con il numero di enti; la più grande
  // ha il raggio di Figma
  var TIPI_RAGGIO_MAX = 157.5;

  function renderGraficoTipologia() {
    var fig = root.querySelector('[data-grafico="tipologia"]');
    if (!fig) return;
    fig.textContent = "";
    var totale = DATI.patrimoni.length;
    if (!totale) return;
    var conteggi = DATI.tipi.map(function (tipo) {
      return { tipo: tipo, n: DATI.patrimoni.filter(function (p) { return p.tipi.indexOf(tipo.id) >= 0; }).length };
    }).filter(function (c) { return c.n; });
    var massimo = Math.max.apply(null, conteggi.map(function (c) { return c.n; }));
    conteggi.forEach(function (c) { c.chiave = c.tipo.id; c.r = TIPI_RAGGIO_MAX * Math.sqrt(c.n / massimo); });
    var s = svg("svg", { preserveAspectRatio: "xMinYMin meet", viewBox: impacchetta(conteggi, rapportoSpazio(fig)), role: "img",
      "aria-label": "Quota di enti per tipo di patrimonio" });
    conteggi.forEach(function (c) {
      var perc = Math.round((c.n / totale) * 100) + "%";
      var size = c.r >= 100 ? 56 : c.r >= 50 ? 32 : 24;
      s.appendChild(bollaTarghetta(c.x, c.y, c.r, cssColor(c.tipo.colore), perc, size,
        c.tipo.etichetta + ": " + quotaEnti(c.n, totale)));
    });
    fig.appendChild(s);
    targhettaBolle(s);
  }

  /* Relazioni con il territorio: per ogni ente le reti attive (siti,
     stakeholder, eventi collegati) in una barra divisa per tipo, lunga
     quanto il totale; ordinate dalla rete più ampia */
  function renderGraficoReti() {
    var fig = root.querySelector('[data-grafico="territorio"]');
    if (!fig) return;
    fig.textContent = "";
    if (mapReady) svuotaRetiMappa();
    if (!DATI.patrimoni.length) return;
    var massimo = Math.max.apply(null, DATI.patrimoni.map(function (p) { return p.retiTotale; })) || 1;
    var ul = el("ul", "reti");
    DATI.patrimoni.slice().sort(function (a, b) { return b.retiTotale - a.retiTotale; }).forEach(function (p) {
      var li = el("li", "reti__riga");
      li.dataset.id = p.id;
      li.appendChild(el("span", "reti__nome text-label", p.nome));
      var barra = el("span", "reti__barra");
      barra.setAttribute("aria-hidden", "true");
      DATI.reti.forEach(function (r) {
        if (!p.reti[r.id]) return;
        var pezzo = el("span", "reti__pezzo");
        pezzo.style.width = (p.reti[r.id] / massimo * 100) + "%";
        pezzo.style.background = "var(" + r.colore + ")";
        pezzo.dataset.n = p.reti[r.id];
        pezzo.dataset.colore = r.colore;
        barra.appendChild(pezzo);
      });
      li.appendChild(barra);
      var totale = el("span", "reti__totale text-label", String(p.retiTotale));
      totale.title = DATI.reti.map(function (r) { return p.reti[r.id] + " " + r.etichetta.toLowerCase(); }).join(", ");
      li.appendChild(totale);
      li.setAttribute("aria-label", p.nome + ": " + totale.title + ". Mostra sulla mappa");
      // Click (o Invio / spazio): zoom sul caso studio nella mappa
      li.setAttribute("tabindex", "0");
      li.setAttribute("role", "button");
      li.addEventListener("click", function () { zoomSuEnte(p.id); });
      li.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          zoomSuEnte(p.id);
        }
      });
      ul.appendChild(li);
    });
    fig.appendChild(ul);
    bollaReti(ul);
    var legenda = el("p", "reti__legenda text-label");
    DATI.reti.forEach(function (r) {
      var v = el("span", "reti__voce");
      var k = el("span", "reti__chiave");
      k.style.background = "var(" + r.colore + ")";
      v.appendChild(k);
      v.appendChild(document.createTextNode(r.etichetta));
      legenda.appendChild(v);
    });
    fig.appendChild(legenda);
  }

  /* Passando su un tratto della barra: al centro del tratto (anche in
     altezza) una bolla chiara con il numero di collegamenti */
  var retiBolla = null;

  function bollaReti(ul) {
    if (!retiBolla) {
      retiBolla = el("span", "reti-bolla text-label");
      retiBolla.setAttribute("aria-hidden", "true");
      retiBolla.hidden = true;
      document.body.appendChild(retiBolla);
      window.addEventListener("scroll", function () { retiBolla.hidden = true; }, { passive: true, capture: true });
    }
    ul.addEventListener("pointermove", function (e) {
      var pezzo = e.target.closest && e.target.closest(".reti__pezzo");
      if (!pezzo || e.pointerType === "touch") { retiBolla.hidden = true; return; }
      retiBolla.textContent = pezzo.dataset.n;
      retiBolla.hidden = false;
      var r = pezzo.getBoundingClientRect();
      retiBolla.style.left = (r.left + r.width / 2) + "px";
      retiBolla.style.top = (r.top + r.height / 2) + "px";
    });
    ul.addEventListener("pointerleave", function () { retiBolla.hidden = true; });
  }

  /* Realtà automotive per provincia: una riga per provincia, barra divisa
     per tipologia (lunga quanto il numero di realtà, in proporzione alla
     provincia più ricca), totale a destra. Passando su una riga si
     evidenziano la provincia e le sue realtà; con il click si apre la
     scheda */
  function renderGraficoAziende() {
    var fig = root.querySelector('[data-grafico="aziende"]');
    if (!fig) return;
    fig.textContent = "";
    if (!provinceRealta.length) return;
    var tipi = tipiRealtaPresenti();
    var massimo = provinceRealta[0].realta.length || 1;
    fig.appendChild(el("p", "aziende__sintesi text-label",
      realta.length + " realtà in " + provinceRealta.length + " province"));
    var ul = el("ul", "reti");
    provinceRealta.forEach(function (c) {
      var li = el("li", "reti__riga");
      li.dataset.provincia = c.chiave;
      li.appendChild(el("span", "reti__nome text-label", c.nome));
      var barra = el("span", "reti__barra");
      barra.setAttribute("aria-hidden", "true");
      var dettaglio = [];
      tipi.forEach(function (t) {
        var n = c.realta.filter(function (r) { return r.tipo === t.id; }).length;
        if (!n) return;
        var pezzo = el("span", "reti__pezzo");
        pezzo.style.width = (n / massimo * 100) + "%";
        pezzo.style.background = "var(" + t.colore + ")";
        pezzo.dataset.n = n;
        barra.appendChild(pezzo);
        dettaglio.push(n + " " + t.etichetta.toLowerCase());
      });
      li.appendChild(barra);
      var totale = el("span", "reti__totale text-label", String(c.realta.length));
      totale.title = dettaglio.join(", ");
      li.appendChild(totale);
      li.setAttribute("aria-label", c.nome + ": " + totale.title + ". Apri la scheda della provincia sulla mappa");
      li.setAttribute("tabindex", "0");
      li.setAttribute("role", "button");
      li.addEventListener("click", function () { apriProvincia(c); });
      li.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          apriProvincia(c);
        }
      });
      li.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") evidenziaRigaProvincia(c); });
      li.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") evidenziaRigaProvincia(null); });
      ul.appendChild(li);
    });
    fig.appendChild(ul);
    bollaReti(ul);
    var legenda = el("p", "reti__legenda text-label");
    tipi.forEach(function (t) {
      var v = el("span", "reti__voce");
      var k = el("span", "reti__chiave");
      k.style.background = "var(" + t.colore + ")";
      v.appendChild(k);
      v.appendChild(document.createTextNode(t.etichetta));
      legenda.appendChild(v);
    });
    fig.appendChild(legenda);
  }

  // Legenda della mappa: solo le tipologie presenti nei dati
  function renderLegendaRealta() {
    var ul = root.querySelector("[data-legenda-realta]");
    if (!ul) return;
    ul.textContent = "";
    tipiRealtaPresenti().forEach(function (t) {
      var li = el("li", "legenda__voce text-body");
      var chiave = el("span", "legenda__chiave");
      chiave.style.setProperty("--voce-colore", "var(" + t.colore + ")");
      li.appendChild(chiave);
      li.appendChild(el("span", "legenda__testo", t.etichetta));
      if (t.breve) li.appendChild(el("span", "legenda__testo-breve", t.breve));
      ul.appendChild(li);
    });
  }

  // Fasce di età: una bolla per fascia, grande quanto il numero di enti
  // che la contano tra i fruitori attuali, con la percentuale sul totale
  // degli enti (un ente può averne più d'una: la somma supera 100)
  function renderGraficoEta() {
    var fig = root.querySelector('[data-grafico="eta"]');
    if (!fig) return;
    fig.textContent = "";
    var conteggi = DATI.eta.map(function (f) {
      return { fascia: f, chiave: f.id, n: DATI.patrimoni.filter(function (p) { return p.eta.indexOf(f.id) >= 0; }).length };
    }).filter(function (c) { return c.n; });
    if (!conteggi.length) return;
    var totale = DATI.patrimoni.length;
    var massimo = Math.max.apply(null, conteggi.map(function (c) { return c.n; }));
    conteggi.forEach(function (c) { c.r = TIPI_RAGGIO_MAX * Math.sqrt(c.n / massimo); });
    var s = svg("svg", { preserveAspectRatio: "xMinYMin meet", viewBox: impacchetta(conteggi, rapportoSpazio(fig)), role: "img",
      "aria-label": "Quota di enti per fascia di età del pubblico attuale" });
    conteggi.forEach(function (c) {
      var perc = Math.round((c.n / totale) * 100) + "%";
      var size = c.r >= 100 ? 56 : c.r >= 50 ? 32 : 24;
      s.appendChild(bollaTarghetta(c.x, c.y, c.r, cssColor(c.fascia.colore), perc, size,
        "Pubblico " + c.fascia.etichetta.toLowerCase() + ": " + quotaEnti(c.n, totale)));
    });
    fig.appendChild(s);
    targhettaBolle(s);
  }

  /* Profilo degli indici: una riga per ente, una colonna per indice; il
     cerchio è grande quanto il potenziale di miglioramento dell'indice
     (potenziale_<indice>, area, il più alto del flow riempie la cella),
     quello dell'indice con più potenziale ha il bordo spesso */
  function renderGraficoIndici() {
    var fig = root.querySelector('[data-grafico="indici"]');
    if (!fig) return;
    fig.textContent = "";
    if (!DATI.patrimoni.length) return;
    var tabella = el("div", "profilo");
    tabella.setAttribute("role", "table");
    tabella.setAttribute("aria-label", "Potenziale di miglioramento dei cinque indici per ciascun ente");
    var massimo = 0;
    DATI.patrimoni.forEach(function (p) {
      DATI.indici.forEach(function (ind) { massimo = Math.max(massimo, p.potenziali[ind.id] || 0); });
    });
    var testa = el("div", "profilo__riga profilo__riga--testa");
    testa.setAttribute("role", "row");
    testa.appendChild(el("span", "profilo__nome"));
    DATI.indici.forEach(function (ind) {
      var h = el("span", "profilo__indice text-label", ind.breve);
      h.setAttribute("role", "columnheader");
      h.title = ind.etichetta;
      testa.appendChild(h);
    });
    tabella.appendChild(testa);
    DATI.patrimoni.forEach(function (p) {
      var riga = el("div", "profilo__riga");
      riga.setAttribute("role", "row");
      riga.dataset.id = p.id;
      // Click (o Invio / spazio): zoom sul caso studio nella mappa
      riga.setAttribute("tabindex", "0");
      riga.setAttribute("aria-description", "Mostra sulla mappa");
      riga.addEventListener("click", function () { zoomSuEnte(p.id); });
      riga.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          zoomSuEnte(p.id);
        }
      });
      var nome = el("span", "profilo__nome text-label", p.nome);
      nome.setAttribute("role", "rowheader");
      riga.appendChild(nome);
      DATI.indici.forEach(function (ind) {
        var cella = el("span", "profilo__cella");
        cella.setAttribute("role", "cell");
        var v = p.potenziali[ind.id];
        var testo = ind.etichetta + ": potenziale " + (v == null ? "n.d." : numero(v)) +
          (p.indici[ind.id] == null ? "" : " (punteggio " + numero(p.indici[ind.id]) + ")");
        cella.setAttribute("aria-label", testo);
        cella.title = testo;
        if (v != null) {
          var punto = el("span", "profilo__punto" + (ind.id === p.leva ? " is-forte" : ""));
          punto.style.setProperty("--v", massimo ? Math.sqrt(Math.max(v, 0) / massimo) : 0);
          punto.style.background = "var(" + ind.colore + ")";
          cella.appendChild(punto);
        }
        riga.appendChild(cella);
      });
      tabella.appendChild(riga);
    });
    fig.appendChild(tabella);
  }

  /* Legenda delle aziende: le trame dello sprite dello stile Mapbox (le
     stesse dei comuni sulla mappa). Solo nella legenda la trama è
     ingrandita di MOTIVO_SCALA (meno pallini, più grandi, le classi restano
     in proporzione tra loro) e ridisegnata su un canvas grande quanto il
     quadratino: si tengono solo i pallini interi che stanno ad almeno
     MOTIVO_MARGINE px dal bordo, e il gruppo è centrato */
  var MOTIVO_SCALA = 2;
  var MOTIVO_MARGINE = 2;

  // Pallini della trama: componenti di pixel diversi dal fondo, cercate su
  // 3×3 ripetizioni della trama e tenute se il centro cade in quella di
  // mezzo (così i pallini a cavallo del bordo della trama restano interi)
  function palliniTrama(tela, w, h) {
    var dati = tela.getContext("2d").getImageData(0, 0, 3 * w, 3 * h).data;
    var W = 3 * w, H = 3 * h;
    // fondo: il colore più frequente della trama
    var conta = {}, fondo = null, max = 0;
    for (var i = 0; i < w * h; i++) {
      var o = 4 * ((h + Math.floor(i / w)) * W + w + i % w);
      var k = dati[o] + "," + dati[o + 1] + "," + dati[o + 2] + "," + dati[o + 3];
      conta[k] = (conta[k] || 0) + 1;
      if (conta[k] > max) { max = conta[k]; fondo = k; }
    }
    var f = fondo.split(",").map(Number);
    function pieno(x, y) {
      var o = 4 * (y * W + x);
      return Math.abs(dati[o] - f[0]) + Math.abs(dati[o + 1] - f[1]) + Math.abs(dati[o + 2] - f[2]) +
        Math.abs(dati[o + 3] - f[3]) > 48;
    }
    var visto = new Uint8Array(W * H);
    var pallini = [];
    for (var y0 = 0; y0 < H; y0++) {
      for (var x0 = 0; x0 < W; x0++) {
        if (visto[y0 * W + x0] || !pieno(x0, y0)) continue;
        var pila = [[x0, y0]], b = { x0: x0, y0: y0, x1: x0, y1: y0 }, tocca = false;
        visto[y0 * W + x0] = 1;
        while (pila.length) {
          var p = pila.pop(), x = p[0], y = p[1];
          if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x;
          if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
          if (x === 0 || y === 0 || x === W - 1 || y === H - 1) tocca = true;
          [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
            var nx = x + d[0], ny = y + d[1];
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) return;
            if (visto[ny * W + nx] || !pieno(nx, ny)) return;
            visto[ny * W + nx] = 1;
            pila.push([nx, ny]);
          });
        }
        var cx = (b.x0 + b.x1 + 1) / 2, cy = (b.y0 + b.y1 + 1) / 2;
        if (tocca || cx < w || cx >= 2 * w || cy < h || cy >= 2 * h) continue;
        pallini.push(b);
      }
    }
    return { pallini: pallini, fondo: f[3] > 0 ? "rgba(" + f[0] + "," + f[1] + "," + f[2] + "," + f[3] / 255 + ")" : null };
  }

  // Lato interno del quadratino (senza bordo), anche se la legenda è nascosta
  function latoChiave(n) {
    var cs = getComputedStyle(n);
    var bordo = cs.boxSizing === "border-box" ? parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth) : 0;
    return parseFloat(cs.width) - bordo;
  }

  // Pallini interi dentro il margine con la trama ingrandita: passo (sp) e
  // lato dei pallini (k) in pixel del canvas per pixel dello sprite; sx e
  // sy spostano la trama di una frazione della maglia
  function palliniInteri(t, S, m, sp, k, sx, sy) {
    var Tw = t.w * sp, Th = t.h * sp;
    // trama centrata nel quadratino (coordinate sulle 3×3 ripetizioni)
    var ox = S / 2 - 1.5 * Tw + (sx || 0) * Tw, oy = S / 2 - 1.5 * Th + (sy || 0) * Th;
    var giri = Math.ceil(S / Math.min(Tw, Th)) + 1;
    var tenuti = [];
    t.trama.pallini.forEach(function (b) {
      var bw = (b.x1 + 1 - b.x0) * k, bh = (b.y1 + 1 - b.y0) * k;
      var cx = (b.x0 + b.x1 + 1) / 2 * sp, cy = (b.y0 + b.y1 + 1) / 2 * sp;
      for (var i = -giri; i <= giri; i++) {
        for (var j = -giri; j <= giri; j++) {
          var x0 = ox + cx + i * Tw - bw / 2, y0 = oy + cy + j * Th - bh / 2;
          if (x0 >= m && y0 >= m && x0 + bw <= S - m && y0 + bh <= S - m) {
            tenuti.push({ b: b, x: x0, y: y0, w: bw, h: bh });
          }
        }
      }
    });
    return tenuti;
  }

  // Righe e colonne di pallini (posizioni distinte, a meno di mezzo pixel)
  function righeColonne(tenuti) {
    function distinti(v) {
      v.sort(function (a, b) { return a - b; });
      return v.filter(function (x, i) { return !i || x - v[i - 1] > 0.5; }).length;
    }
    return {
      colonne: distinti(tenuti.map(function (p) { return p.x; })),
      righe: distinti(tenuti.map(function (p) { return p.y; }))
    };
  }

  function sovrapposti(tenuti) {
    return tenuti.some(function (p, i) {
      return tenuti.some(function (q, j) {
        return j > i && p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
      });
    });
  }

  // piu: righe e colonne di pallini in più (data-motivo-piu, da
  // DATI.provinceRealta): i pallini restano grandi uguali, si stringe solo
  // la trama finché non ci stanno, provando anche la trama spostata di
  // mezza maglia (centrata, le righe crescerebbero di due alla volta)
  function disegnaMotivo(n, t) {
    var lato = latoChiave(n);
    if (!(lato > 0)) return;
    var dpr = window.devicePixelRatio || 1;
    var S = Math.round(lato * dpr);
    var k = MOTIVO_SCALA * dpr / t.ratio;          // pixel dello sprite → pixel del canvas
    var m = MOTIVO_MARGINE * dpr;
    var tenuti = palliniInteri(t, S, m, k, k);
    var piu = Number(n.dataset.motivoPiu) || 0;
    if (piu && tenuti.length) {
      var base = righeColonne(tenuti);
      var SPOSTAMENTI = [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]];
      var trovati = null;
      for (var sp = k * 0.98; sp > k * 0.3 && !trovati; sp *= 0.98) {
        var troppo = false;
        SPOSTAMENTI.forEach(function (d) {
          if (trovati || troppo) return;
          var prova = palliniInteri(t, S, m, sp, k, d[0], d[1]);
          if (sovrapposti(prova)) { troppo = true; return; }
          var rc = righeColonne(prova);
          if (rc.colonne === base.colonne + piu && rc.righe === base.righe + piu) trovati = prova;
        });
        if (troppo) break;
      }
      if (trovati) tenuti = trovati;
    }
    // nessun pallino intero: il primo della trama, al centro
    if (!tenuti.length && t.trama.pallini.length) {
      var b = t.trama.pallini[0];
      var bw = (b.x1 + 1 - b.x0) * k, bh = (b.y1 + 1 - b.y0) * k;
      tenuti.push({ b: b, x: (S - bw) / 2, y: (S - bh) / 2, w: bw, h: bh });
    }
    // gruppo dei pallini tenuti centrato nel quadratino
    var gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity;
    tenuti.forEach(function (p) {
      gx0 = Math.min(gx0, p.x); gy0 = Math.min(gy0, p.y);
      gx1 = Math.max(gx1, p.x + p.w); gy1 = Math.max(gy1, p.y + p.h);
    });
    var dx = (S - gx0 - gx1) / 2, dy = (S - gy0 - gy1) / 2;
    var c = document.createElement("canvas");
    c.width = c.height = S;
    var ctx = c.getContext("2d");
    if (t.trama.fondo) { ctx.fillStyle = t.trama.fondo; ctx.fillRect(0, 0, S, S); }
    ctx.imageSmoothingQuality = "high";
    tenuti.forEach(function (p) {
      ctx.drawImage(t.tela, p.b.x0, p.b.y0, p.b.x1 + 1 - p.b.x0, p.b.y1 + 1 - p.b.y0, p.x + dx, p.y + dy, p.w, p.h);
    });
    n.style.backgroundImage = "url(" + c.toDataURL() + ")";
    n.style.backgroundSize = "100% 100%";
    n.style.backgroundRepeat = "no-repeat";
  }

  function motiviAziende() {
    var nodi = root.querySelectorAll("[data-motivo]");
    if (!nodi.length || !map) return;
    var sprite = (map.getStyle() || {}).sprite;
    if (Array.isArray(sprite)) sprite = (sprite[0] || {}).url;
    if (typeof sprite !== "string" || sprite.indexOf("mapbox://sprites/") !== 0) return;
    var base = sprite.replace("mapbox://sprites/", "https://api.mapbox.com/styles/v1/") + "/sprite@2x";
    var chiave = "?access_token=" + encodeURIComponent(CONFIG.token);
    fetch(base + ".json" + chiave).then(function (r) { return r.json(); }).then(function (indice) {
      var img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = function () {
        var trame = [];
        nodi.forEach(function (n) {
          var pos = indice[n.dataset.motivo];
          if (!pos) return;
          // 3×3 ripetizioni della trama
          var tela = document.createElement("canvas");
          tela.width = 3 * pos.width;
          tela.height = 3 * pos.height;
          var ctx = tela.getContext("2d");
          for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) {
            ctx.drawImage(img, pos.x, pos.y, pos.width, pos.height, i * pos.width, j * pos.height, pos.width, pos.height);
          }
          var t = { tela: tela, w: pos.width, h: pos.height, ratio: pos.pixelRatio || 2,
            trama: palliniTrama(tela, pos.width, pos.height) };
          trame.push({ n: n, t: t });
          disegnaMotivo(n, t);
        });
        // il quadratino può cambiare lato con la larghezza della finestra
        window.addEventListener("resize", function () {
          trame.forEach(function (x) { disegnaMotivo(x.n, x.t); });
        });
      };
      img.src = base + ".png" + chiave;
    }).catch(function () { /* resta la chiave semplice */ });
  }

  /* ------------------------------------------------------------------------
     Evidenziazione condivisa tra mappa, elenco e bolle
     ------------------------------------------------------------------------ */
  var highlighted = null;

  function highlight(id) {
    if (id === highlighted) return;
    if (highlighted) {
      root.querySelectorAll('[data-id="' + highlighted + '"]').forEach(function (n) {
        n.classList.remove("is-highlighted");
      });
      if (mapReady) map.setFeatureState({ source: "patrimoni", id: highlighted }, { hover: false });
    }
    highlighted = id;
    if (id) {
      root.querySelectorAll('[data-id="' + id + '"]').forEach(function (n) {
        n.classList.add("is-highlighted");
      });
      if (mapReady) map.setFeatureState({ source: "patrimoni", id: id }, { hover: true });
    }
    // Gruppo sulla mappa che contiene l'ente
    root.querySelectorAll(".mappa__cluster").forEach(function (n) {
      var ids = (n.dataset.ids || "").split(" ");
      n.classList.toggle("is-highlighted", !!id && ids.indexOf(id) >= 0);
    });
  }

  function bindHighlight() {
    root.querySelectorAll(".mappa__steps [data-id]").forEach(function (node) {
      // solo con il mouse: sui touch il tap lascerebbe la riga colorata
      node.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") highlight(node.dataset.id); });
      node.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") highlight(null); });
    });
  }

  /* ------------------------------------------------------------------------
     Dati geografici
     ------------------------------------------------------------------------ */
  function puntiGeoJSON() {
    return {
      type: "FeatureCollection",
      features: DATI.patrimoni.map(function (p) {
        var props = { id: p.id, nome: p.nome, prov: p.prov, potenziale: p.potenziale,
          forte: p.forte, leva: p.leva, reti: p.retiTotale };
        // una proprietà 1/0 per forma del patrimonio (somme nei gruppi)
        DATI.tipi.forEach(function (t) { props["tipo_" + t.id] = p.tipi.indexOf(t.id) >= 0 ? 1 : 0; });
        // collegamenti per tipo di rete (somme nei gruppi)
        DATI.reti.forEach(function (r) { props["rete_" + r.id] = p.reti[r.id] || 0; });
        // una proprietà 1/0 per fascia di età (somme nei gruppi)
        DATI.eta.forEach(function (f, i) { props["eta_" + i] = p.eta.indexOf(f.id) >= 0 ? 1 : 0; });
        // potenziale di ogni indice (somme nei gruppi)
        DATI.indici.forEach(function (ind) { props["ind_" + ind.id] = Math.max(p.potenziali[ind.id] || 0, 0); });
        return {
          type: "Feature",
          geometry: { type: "Point", coordinates: p.coordinate },
          properties: props
        };
      })
    };
  }

  // Arco tra due punti (Figma: Dataviz-1): parte dalle tappe verso l'alto e
  // si alza verso nord, come un ponte visto in prospettiva.
  // È costruito come un tracciato di Illustrator/Figma: tre punti di
  // ancoraggio (tappa a → cima → tappa b) uniti da due curve di Bézier.
  //   - In cima la maniglia è orizzontale e simmetrica (punto "smooth"): la
  //     tangente è continua.
  //   - Le maniglie alle tappe sono calcolate in modo che le due metà abbiano
  //     anche la stessa curvatura in cima: niente spigolo, anche quando le
  //     tappe sono ad altezze diverse.
  // Calcolato in coordinate Mercator (quelle dello schermo), così non si
  // schiaccia.
  // ARCO_ALTEZZA: altezza della cima sopra la tappa più alta, in frazioni di
  // metà distanza tra le tappe (1 = alto come un semicerchio).
  var ARCO_ALTEZZA = 0.75;
  // ARCO_MANIGLIA_CIMA: lunghezza delle maniglie in cima, in frazioni di metà
  // larghezza dell'arco. 0.55 = tondo come un cerchio, di più = cima più piatta
  // e morbida, di meno = cima più stretta.
  var ARCO_MANIGLIA_CIMA = 0.45;
  // ARCO_MANIGLIA_BASE: lunghezza delle maniglie alle tappe (sul lato più
  // basso dell'arco), in frazioni della sua altezza. 0.55 = come un cerchio.
  var ARCO_MANIGLIA_BASE = 0.55;
  // ARCO_APERTURA: inclinazione delle maniglie alle tappe, in gradi. 0 =
  // l'arco parte in verticale, più alto = parte più aperto verso l'esterno.
  var ARCO_APERTURA = 0;
  // ARCO_CAMPIONI: punti con cui è disegnato ogni arco (più = più fluido)
  var ARCO_CAMPIONI = 256;

  function bezier(p0, p1, p2, p3, t) {
    var u = 1 - t;
    var k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
    return {
      x: k0 * p0.x + k1 * p1.x + k2 * p2.x + k3 * p3.x,
      y: k0 * p0.y + k1 * p1.y + k2 * p2.y + k3 * p3.y
    };
  }

  function arco(a, b, campioni) {
    var pa = mapboxgl.MercatorCoordinate.fromLngLat(a);
    var pb = mapboxgl.MercatorCoordinate.fromLngLat(b);
    var dx = pb.x - pa.x;
    var dy = pb.y - pa.y;
    var corda = Math.sqrt(dx * dx + dy * dy);
    if (!corda) return [a, b];

    // Ancoraggio in cima, a metà tra le tappe (y cresce verso sud)
    var cima = { x: (pa.x + pb.x) / 2, y: Math.min(pa.y, pb.y) - ARCO_ALTEZZA * corda / 2 };
    var semiLarghezza = dx / 2;                       // con segno: verso di b
    var hA = pa.y - cima.y;                           // altezza dell'arco sopra a
    var hB = pb.y - cima.y;                           // e sopra b

    // Maniglie della cima: orizzontali e simmetriche
    var manCima = semiLarghezza * ARCO_MANIGLIA_CIMA;
    var cimaIn = { x: cima.x - manCima, y: cima.y };
    var cimaOut = { x: cima.x + manCima, y: cima.y };

    // Maniglie alle tappe: la parte verticale che resta "scoperta" sotto la
    // cima (h · (1 − k)) è uguale sui due lati → stessa curvatura in cima
    var scoperta = Math.min(hA, hB) * (1 - ARCO_MANIGLIA_BASE);
    var ap = ARCO_APERTURA * Math.PI / 180;
    function maniglia(p, h, versoEsterno) {
      var lungh = Math.max(h - scoperta, 0);
      return {
        x: p.x + versoEsterno * Math.tan(ap) * lungh,
        y: p.y - lungh
      };
    }
    var verso = dx >= 0 ? 1 : -1;
    var manA = maniglia(pa, hA, -verso);
    var manB = maniglia(pb, hB, verso);

    var meta = Math.floor(campioni / 2);
    var coords = [];
    function aggiungi(p) {
      var ll = new mapboxgl.MercatorCoordinate(p.x, p.y).toLngLat();
      coords.push([ll.lng, ll.lat]);
    }
    for (var i = 0; i <= meta; i++) aggiungi(bezier(pa, manA, cimaIn, cima, i / meta));
    for (var j = 1; j <= meta; j++) aggiungi(bezier(cima, cimaOut, manB, pb, j / meta));

    coords[0] = a;          // estremi esatti
    coords[coords.length - 1] = b;
    return coords;
  }

  // Coppie di tappe collegate: la sequenza del flow più un arco che unisce
  // l'ente più a ovest a quello più a est (Figma: arco esterno di Dataviz-1)
  function coppieFlow() {
    var coppie = [];
    for (var i = 0; i < DATI.flow.length - 1; i++) {
      coppie.push([DATI.flow[i], DATI.flow[i + 1]]);
    }
    var ovest = DATI.patrimoni[0];
    var est = DATI.patrimoni[0];
    DATI.patrimoni.forEach(function (p) {
      if (p.coordinate[0] < ovest.coordinate[0]) ovest = p;
      if (p.coordinate[0] > est.coordinate[0]) est = p;
    });
    if (ovest !== est) coppie.push([ovest.id, est.id]);
    return coppie;
  }

  // posizioni: id → punto mostrato sulla mappa (il centro del gruppo se
  // l'ente è raggruppato). Gli archi tra enti dello stesso gruppo spariscono.
  function flowGeoJSON(posizioni) {
    posizioni = posizioni || {};
    var features = [];
    coppieFlow().forEach(function (coppia, i) {
      var a = byId[coppia[0]];
      var b = byId[coppia[1]];
      if (!a || !b) return;
      var pa = posizioni[a.id] || a.coordinate;
      var pb = posizioni[b.id] || b.coordinate;
      if (pa[0] === pb[0] && pa[1] === pb[1]) return;
      features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: arco(pa, pb, ARCO_CAMPIONI) },
        properties: { da: a.id, a: b.id, ordine: i }
      });
    });
    return { type: "FeatureCollection", features: features };
  }

  /* ------------------------------------------------------------------------
     Stile dei livelli per ogni passo
     ------------------------------------------------------------------------ */
  // Raggio più grande quando l'ente è evidenziato
  function conHover(raggio) {
    return ["case", ["boolean", ["feature-state", "hover"], false], ["+", raggio, 4], raggio];
  }

  // Colore per valore di una proprietà (indice più alto)
  function coloreDa(proprieta, voci) {
    var expr = ["match", ["get", proprieta]];
    voci.forEach(function (v) { expr.push(v.id, cssColor(v.colore)); });
    expr.push(cssColor("--color-light"));
    return expr;
  }

  // Figma: Dataviz-1/2/3 — punti tutti uguali (bordo scuro), cambia solo il
  // colore di riempimento. 24px (in Figma 16px, ingranditi); i gruppi
  // crescono in proporzione (CLUSTER_LATO_MAX)
  var PUNTO_RAGGIO = 12;
  // Pallini divisi in spicchi uguali o per punteggio (passi "tipologia",
  // "eta" e "indici"): più grandi, per leggere la suddivisione; il pallino
  // trasparente del livello ha lo stesso raggio (mouse e click)
  var SPICCHI_RAGGIO = PUNTO_RAGGIO * 1.5;
  // Pallino a spicchi scelto con un click (anche "territorio"): cresce fino
  // a SCELTO_SCALA volte mentre la mappa si sposta e si avvicina
  // (css/mappa.css, .is-scelto)
  var SCELTO_SCALA = 2;

  // Un colore uguale per tutti, ma scritto come espressione sui dati come
  // negli altri passi: passando da un colore fisso a uno per ente (e
  // viceversa) Mapbox GL JS 3.36 dà errore nel disegno dei pallini
  function coloreUnico(variabile) {
    var c = cssColor(variabile);
    return ["match", ["get", "tipo"], "", c, c];
  }

  var STEP_STYLES = {
    flow: function () {
      return { lineOpacity: 1, color: coloreUnico("--color-light") };
    },
    // Colore dell'indice con più potenziale di miglioramento del caso
    potenziale: function () {
      return { lineOpacity: 0, color: coloreDa("leva", DATI.indici) };
    },
    // Forme del patrimonio: ogni ente è una bolla divisa in spicchi uguali,
    // uno per forma (marker HTML, come nel passo "eta")
    tipologia: function () {
      return { lineOpacity: 0, color: coloreUnico("--color-light"), raggio: SPICCHI_RAGGIO, nascosti: true };
    },
    // Relazioni con il territorio: ogni caso è una bolla divisa per tipo
    // di rete (marker HTML); il pallino resta trasparente sotto
    territorio: function () {
      return { lineOpacity: 0, color: coloreUnico("--color-light"), raggio: SPICCHI_RAGGIO, nascosti: true };
    },
    // Fasce di età: ogni ente è una bolla divisa in spicchi uguali, uno per
    // fascia (marker HTML, come nel passo "territorio"); il pallino resta
    // trasparente sotto, per mouse e click
    eta: function () {
      return { lineOpacity: 0, color: coloreUnico("--color-light"), raggio: SPICCHI_RAGGIO, nascosti: true };
    },
    // Indici: come le fasce di età, ogni ente è una bolla divisa in spicchi,
    // uno per indice, in proporzione al potenziale di miglioramento
    indici: function () {
      return { lineOpacity: 0, color: coloreUnico("--color-light"), raggio: SPICCHI_RAGGIO, nascosti: true };
    },
    // Realtà automotive: province con la trama per numero di realtà e un
    // punto per realtà; i casi studio del flow non si vedono (sono nella
    // scheda della provincia)
    aziende: function () {
      return { lineOpacity: 0, color: coloreUnico("--color-light"), nascosti: true, aziende: true };
    }
  };

  /* Livelli del gruppo "Numero aziende" dello stile Mapbox (confini dei
     comuni, tileset con i campi "comune" e "numero aziende"): spenti nello
     stile. Il gruppo si riconosce dal nome (metadati dello stile di Mapbox
     Studio) */
  function livelliAziende() {
    var stile = map.getStyle() || {};
    var gruppi = (stile.metadata || {})["mapbox:groups"] || {};
    var id = Object.keys(gruppi).filter(function (k) { return gruppi[k].name === DATI.gruppoAziende; })[0];
    if (!id) return [];
    return (stile.layers || []).filter(function (l) {
      return (l.metadata || {})["mapbox:group"] === id;
    }).map(function (l) { return l.id; });
  }

  // Livelli aggiunti qui per il passo "aziende"
  var LIVELLI_REALTA = ["aziende-province", "comune-confine", "provincia-confine", "realta-punti"];

  // Passo "aziende": del gruppo dello stile si accende solo il fondo dei
  // comuni; la trama con il numero di aziende del tileset resta spenta (al
  // suo posto "aziende-province", con il conteggio del foglio)
  function mostraAziende(si) {
    livelliAziende().forEach(function (id) {
      var trama = map.getLayer(id).type === "fill" && map.getPaintProperty(id, "fill-pattern");
      map.setLayoutProperty(id, "visibility", si && !trama ? "visible" : "none");
    });
    LIVELLI_REALTA.forEach(function (id) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", si ? "visible" : "none");
    });
    if (!si) { chiudiProvincia(); evidenziaProvincia(null); }
  }

  /* Province: il tileset ha solo i comuni, quindi una provincia è l'insieme
     dei suoi comuni, con i nomi scritti come nel tileset
     (js/comuni-province.js) */
  var COMUNI_PROVINCE = window.HF_COMUNI_PROVINCE || {};
  var provinciaDelComune = {};   // nome nel tileset → chiave della provincia
  Object.keys(COMUNI_PROVINCE).forEach(function (prov) {
    COMUNI_PROVINCE[prov].forEach(function (c) { provinciaDelComune[c] = chiaveComune(prov); });
  });

  // Nomi dei comuni (come nel tileset) di una provincia, dalla chiave
  function comuniDellaProvincia(k) {
    var prov = Object.keys(COMUNI_PROVINCE).filter(function (p) { return chiaveComune(p) === k; })[0];
    return prov ? COMUNI_PROVINCE[prov] : [];
  }

  function classeProvincia(n) {
    var c = DATI.provinceRealta[0];
    DATI.provinceRealta.forEach(function (k) { if (n >= k.min) c = k; });
    return c;
  }

  // Trama di ogni comune secondo il numero di realtà della sua provincia
  function motivoProvince() {
    var zero = classeProvincia(0).motivo;
    var expr = ["match", ["get", "comune"]];
    provinceRealta.forEach(function (p) {
      var nomi = comuniDellaProvincia(p.chiave);
      if (nomi.length) expr.push(nomi, classeProvincia(p.realta.length).motivo);
    });
    if (expr.length === 2) return zero;
    expr.push(zero);
    return expr;
  }

  function filtroProvincia(k) {
    var nomi = k ? comuniDellaProvincia(k) : [];
    return nomi.length ? ["match", ["get", "comune"], nomi, true, false] : ["boolean", false];
  }

  function coloreRealta() {
    var expr = ["match", ["get", "tipo"]];
    DATI.realta.forEach(function (t) { expr.push(t.id, cssColor(t.colore)); });
    expr.push(cssColor("--color-light"));
    return expr;
  }

  function realtaGeoJSON() {
    return {
      type: "FeatureCollection",
      features: realta.map(function (r) {
        return {
          type: "Feature",
          geometry: { type: "Point", coordinates: r.coordinate },
          properties: { id: r.id, tipo: r.tipo }
        };
      })
    };
  }

  // Raggio dei punti delle realtà: metà dei pallini dei casi studio
  var REALTA_RAGGIO = PUNTO_RAGGIO / 2;

  /* Livelli del passo "aziende": sulla sorgente dei comuni dello stile la
     trama per numero di realtà della provincia e il confine del comune
     sotto il mouse; il confine della provincia sotto il mouse viene da
     dati/province-er.geojson (confini ISTAT, il tileset ha solo i comuni);
     sopra tutto i punti delle realtà */
  var provinciaAttiva = null;   // chiave della provincia evidenziata

  /* Spessore dei confini di provincia e comune: uguale al passaggio del
     mouse; un po' più spesso sulla provincia o sul comune cliccati.
     Sottile da lontano, più spesso avvicinandosi */
  function spessoreConfine(scelto) {
    return scelto
      ? ["interpolate", ["linear"], ["zoom"], 6, 1.5, 9, 2.25, 12, 3]
      : ["interpolate", ["linear"], ["zoom"], 6, 0.75, 9, 1.25, 12, 2];
  }

  function ispessisci(livello, scelto) {
    if (mapReady && map.getLayer(livello)) map.setPaintProperty(livello, "line-width", spessoreConfine(scelto));
  }
  var sorgenteComuni = null;    // { source, sourceLayer } del tileset

  function aggiungiLivelliAziende() {
    var stile = map.getStyle() || {};
    var ids = livelliAziende();
    var base = (stile.layers || []).filter(function (l) {
      return ids.indexOf(l.id) !== -1 && l.type === "fill" && l.source;
    })[0];
    if (base) {
      sorgenteComuni = { source: base.source, sourceLayer: base["source-layer"] };
      map.addLayer({
        id: "aziende-province",
        type: "fill",
        source: base.source,
        "source-layer": base["source-layer"],
        layout: { visibility: "none" },
        paint: { "fill-pattern": motivoProvince(), "fill-opacity": 0.8 }
      }, "flow-linee");
      // Dentro la provincia scelta: confine del comune sotto il mouse
      // (filtrato sul nome: un comune diviso in più poligoni si vede intero)
      map.addLayer({
        id: "comune-confine",
        type: "line",
        source: base.source,
        "source-layer": base["source-layer"],
        filter: ["boolean", false],
        layout: { "line-join": "round", visibility: "none" },
        paint: {
          "line-color": cssColor("--color-dark"),
          "line-opacity": 1,   // sempre Dark pieno, al passaggio e al click
          "line-width": spessoreConfine(false)
        }
      }, "flow-linee");
    }
    map.addSource("province", {
      type: "geojson",
      data: confiniProvince || { type: "FeatureCollection", features: [] },
      attribution: "Confini delle province: ISTAT (openpolis, CC-BY)"
    });
    map.addLayer({
      id: "provincia-confine",
      type: "line",
      source: "province",
      filter: ["boolean", false],
      layout: { "line-join": "round", visibility: "none" },
      paint: {
        "line-color": cssColor("--color-dark"),
        "line-opacity": 1,   // sempre Dark pieno, al passaggio e al click
        "line-width": spessoreConfine(false)
      }
    }, "flow-linee");
    map.addSource("realta", { type: "geojson", data: realtaGeoJSON(), promoteId: "id" });
    map.addLayer({
      id: "realta-punti",
      type: "circle",
      source: "realta",
      layout: { visibility: "none" },
      paint: {
        "circle-radius": ["case", ["boolean", ["feature-state", "hover"], false], REALTA_RAGGIO + 3, REALTA_RAGGIO],
        "circle-color": coloreRealta(),
        "circle-stroke-width": 1,
        "circle-stroke-color": cssColor("--color-dark")
      }
    });
  }

  // Dati nuovi delle realtà: sorgente, trame e colori
  function aggiornaRealtaMappa() {
    if (!mapReady || !map.getSource("realta")) return;
    realtaEvidenziate([]);
    map.getSource("realta").setData(realtaGeoJSON());
    map.setPaintProperty("realta-punti", "circle-color", coloreRealta());
    if (map.getLayer("aziende-province")) map.setPaintProperty("aziende-province", "fill-pattern", motivoProvince());
  }

  // Punti delle realtà ingranditi (passando su un punto o sulla riga della
  // sua provincia)
  var realtaAccese = [];
  function realtaEvidenziate(ids) {
    if (!mapReady || !map.getSource("realta")) return;
    realtaAccese.forEach(function (id) { map.setFeatureState({ source: "realta", id: id }, { hover: false }); });
    realtaAccese = ids.slice();
    realtaAccese.forEach(function (id) { map.setFeatureState({ source: "realta", id: id }, { hover: true }); });
  }

  /* Confini delle province dell'Emilia-Romagna (ISTAT, via openpolis
     geojson-italy, CC-BY; proprietà "provincia" e "sigla"): letti una volta,
     servono al contorno sulla mappa e all'inquadratura della provincia */
  var confiniProvince = null;
  fetch("dati/province-er.geojson")
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(function (dati) {
      confiniProvince = dati;
      if (mapReady && map.getSource("province")) map.getSource("province").setData(dati);
    })
    .catch(function (errore) { console.warn("Mappa: confini delle province non disponibili.", errore); });

  // Nome della provincia (come nel foglio e nei confini ISTAT) dalla chiave
  function nomeProvincia(k) {
    return Object.keys(COMUNI_PROVINCE).filter(function (p) { return chiaveComune(p) === k; })[0] || null;
  }

  // Confine della provincia evidenziata sulla mappa (chiave o null)
  function evidenziaProvincia(k) {
    if (!map || !map.getLayer("provincia-confine") || k === provinciaAttiva) return;
    provinciaAttiva = k;
    var nome = k ? nomeProvincia(k) : null;
    map.setFilter("provincia-confine", nome ? ["==", ["get", "provincia"], nome] : ["boolean", false]);
  }

  // Riga del grafico sotto il mouse: la provincia e le sue realtà (non
  // mentre è aperta la scheda di una provincia)
  function evidenziaRigaProvincia(p) {
    root.querySelectorAll(".reti__riga[data-provincia]").forEach(function (n) {
      n.classList.toggle("is-highlighted", !!p && n.dataset.provincia === p.chiave);
    });
    if (!mapReady || provinciaFissa) return;
    realtaEvidenziate(p ? p.realta.map(function (r) { return r.id; }) : []);
    evidenziaProvincia(p ? p.chiave : null);
  }

  // Nome del comune confrontabile con il foglio: minuscole, senza accenti,
  // apostrofi e spazi ("Varano de' Melegari" = "VARANO DE`MELEGARI")
  function chiaveComune(nome) {
    return String(nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  // Sezione comprimibile della scheda, colorata al passaggio. Chiusa
  // all'inizio; aprendone una si chiude quella aperta prima (una sola
  // aperta: la scheda resta corta e non scorre)
  function sezioneScheda(titolo, colore, voci) {
    var sez = el("details", "mappa__popup-sezione");
    sez.addEventListener("toggle", function () {
      if (!sez.open || !sez.parentNode) return;
      sez.parentNode.querySelectorAll(".mappa__popup-sezione[open]").forEach(function (altra) {
        if (altra !== sez) altra.open = false;
      });
      // la scheda si è allungata: se esce dalla mappa, la mappa si sposta
      var pop = sez.closest(".mapboxgl-popup");
      if (pop) adattaScheda({ getElement: function () { return pop; } });
    });
    var t = el("summary", "mappa__popup-titolo text-label", titolo);
    if (colore) t.style.setProperty("--sezione-colore", "var(" + colore + ")");
    sez.appendChild(t);
    var ul = el("ul", "mappa__popup-elenco");
    voci.forEach(function (v) {
      var li = el("li", "text-label");
      if (typeof v === "string") li.textContent = v;
      else li.appendChild(v);
      ul.appendChild(li);
    });
    sez.appendChild(ul);
    return sez;
  }

  // Provincia dalla chiave: quella con le realtà o, se non ne ha, solo il
  // nome (dall'elenco dei comuni)
  function provinciaDa(k) {
    var p = provinceRealta.filter(function (x) { return x.chiave === k; })[0];
    if (p) return p;
    var nome = Object.keys(COMUNI_PROVINCE).filter(function (x) { return chiaveComune(x) === k; })[0];
    return { chiave: k, nome: nome || "", sigla: window.HFDati.sigla(nome), realta: [], comuni: 0 };
  }

  // Scheda della provincia (passo "aziende"): le realtà automotive del
  // foglio per tipologia (con il comune) e i casi studio del flow che vi si
  // trovano
  function schedaProvincia(p) {
    var box = el("div", "mappa__popup mappa__popup--comune");
    box.appendChild(el("span", "text-label", (p.nome || "Provincia") + (p.sigla && p.sigla !== p.nome ? " (" + p.sigla + ")" : "")));
    var n = p.realta.length;
    box.appendChild(el("span", "mappa__popup-dato text-label",
      n === 0 ? "Nessuna realtà automotive mappata"
        : (n === 1 ? "1 realtà automotive" : n + " realtà automotive") +
          (p.comuni === 1 ? " in 1 comune" : " in " + p.comuni + " comuni")));

    tipiRealtaPresenti().forEach(function (t) {
      var voci = p.realta.filter(function (r) { return r.tipo === t.id; });
      if (!voci.length) return;
      box.appendChild(sezioneScheda(t.etichetta + " (" + voci.length + ")", t.colore,
        voci.map(function (r) { return r.nome; })));
    });
    var casi = DATI.patrimoni.filter(function (c) { return p.chiave && chiaveComune(c.caso.provincia) === p.chiave; });
    if (casi.length) {
      box.appendChild(sezioneScheda("Casi studio del flow (" + casi.length + ")", null,
        casi.map(function (c) { return linkScheda(c, "mappa__popup-link", c.nome); })));
    }
    return box;
  }

  // Riquadro della provincia: il suo confine (ISTAT) o, se non è ancora
  // arrivato, i suoi comuni nei tasselli caricati; altrimenti le sue realtà
  function riquadroProvincia(p) {
    var b = new mapboxgl.LngLatBounds();
    function aggiungi(c) {
      if (typeof c[0] === "number") b.extend(c);
      else c.forEach(aggiungi);
    }
    var nome = nomeProvincia(p.chiave);
    if (nome && confiniProvince) {
      confiniProvince.features.forEach(function (f) {
        if (f.properties.provincia === nome && f.geometry) aggiungi(f.geometry.coordinates);
      });
    }
    if (b.isEmpty() && sorgenteComuni) {
      map.querySourceFeatures(sorgenteComuni.source, {
        sourceLayer: sorgenteComuni.sourceLayer, filter: filtroProvincia(p.chiave)
      }).forEach(function (f) { if (f.geometry) aggiungi(f.geometry.coordinates); });
    }
    if (b.isEmpty()) p.realta.forEach(function (r) { b.extend(r.coordinate); });
    return b.isEmpty() ? null : b;
  }

  /* Le schede di provincia e comune mostrano tutte le voci e sono alte
     quanto il contenuto; solo su mobile (sotto S, mappa piccola) non
     superano la mappa e scorrono (css/mappa.css: anche gli elenchi) */
  var modoMobile = window.matchMedia("(max-width: 767.98px)");
  function limitaScheda(scheda) {
    scheda.style.maxHeight = modoMobile.matches
      ? Math.max(map.getContainer().clientHeight - 40, 120) + "px" : "";
  }

  // Se la scheda esce dal riquadro della mappa, la mappa si sposta
  function adattaScheda(pop) {
    var el = pop && pop.getElement();
    if (!el) return;
    var r = el.getBoundingClientRect();
    var c = map.getContainer().getBoundingClientRect();
    var m = 8;
    var dx = r.left < c.left + m ? r.left - c.left - m : (r.right > c.right - m ? r.right - c.right + m : 0);
    var dy = r.top < c.top + m ? r.top - c.top - m : (r.bottom > c.bottom - m ? r.bottom - c.bottom + m : 0);
    if (dx || dy) map.panBy([dx, dy], { duration: 300 });
  }

  /* Al click (sulla mappa o su una riga del grafico): la provincia va al
     centro, intera nella mappa (senza allontanarsi). La scheda, se la mappa
     è abbastanza larga, sta a destra della provincia (così non la copre),
     altrimenti nel punto del click; poi, se serve, la mappa si sposta per
     mostrarla tutta. Finché la scheda è aperta la provincia resta
     evidenziata */
  var PROVINCIA_ZOOM_MAX = 10;
  var SCHEDA_A_LATO = 560;   // px: larghezza minima della mappa
  var popupProvincia = null;
  var provinciaFissa = false;

  var provinciaScelta = null;   // chiave della provincia cliccata

  // Chiude le schede (provincia e comune) e lascia la provincia scelta
  function chiudiSchede() {
    if (popupProvincia) { popupProvincia.remove(); popupProvincia = null; }
    if (popupComune) { popupComune.remove(); popupComune = null; }
    comuneFisso = false;
    ispessisci("comune-confine", false);
    evidenziaComune(null);
    popupFisso = false;
  }

  function chiudiProvincia() {
    var scelta = provinciaScelta;
    chiudiSchede();
    provinciaFissa = false;
    provinciaScelta = null;
    ispessisci("provincia-confine", false);
    if (scelta && mapReady) { evidenziaProvincia(null); realtaEvidenziate([]); }
  }

  function mostraProvincia(p, lngLat) {
    chiudiPopup();
    popupFisso = true;
    evidenziaProvincia(p.chiave);
    realtaEvidenziate(p.realta.map(function (r) { return r.id; }));
    provinciaFissa = true;
    provinciaScelta = p.chiave;
    ispessisci("provincia-confine", true);

    var scheda = schedaProvincia(p);
    limitaScheda(scheda);

    var riquadro = riquadroProvincia(p);
    var aLato = riquadro && map.getContainer().clientWidth >= SCHEDA_A_LATO;
    popupProvincia = new mapboxgl.Popup(aLato
      ? { closeButton: false, closeOnClick: false, focusAfterOpen: false, anchor: "left", offset: 12 }
      : { closeButton: false, closeOnClick: false, focusAfterOpen: false, offset: 14 });
    popupProvincia
      .setLngLat(aLato ? [riquadro.getEast(), riquadro.getCenter().lat] : (lngLat || (riquadro && riquadro.getCenter()) || map.getCenter()))
      .setDOMContent(scheda)
      .addTo(map);

    var pop = popupProvincia;
    if (!riquadro) { setTimeout(function () { adattaScheda(pop); }, 80); return; }
    var zoom = map.getZoom();
    var adatto = map.cameraForBounds(riquadro, { padding: 40 });
    if (adatto && typeof adatto.zoom === "number") zoom = Math.max(zoom, Math.min(adatto.zoom, PROVINCIA_ZOOM_MAX));
    map.once("moveend", function () { setTimeout(function () { adattaScheda(pop); }, 30); });
    map.easeTo({ center: riquadro.getCenter(), zoom: zoom, duration: 600, essential: true });
  }

  // Comune (poligono del tileset) sotto il punto, solo nel passo "aziende"
  function comuneNelPunto(point) {
    if (currentStep !== "aziende" || !map.getLayer("aziende-province")) return null;
    return map.queryRenderedFeatures(point, { layers: ["aziende-province"] })[0] || null;
  }

  function provinciaDiComune(f) {
    return f ? provinciaDelComune[(f.properties || {}).comune] || null : null;
  }

  /* Secondo livello: dentro la provincia scelta, il confine del comune
     sotto il mouse e, al click, la scheda del comune (le sue realtà per
     tipologia e i casi studio del flow che vi si trovano) */
  var comuneAttivo = null;   // nome (tileset) del comune evidenziato
  var popupComune = null;
  var comuneFisso = false;
  var COMUNE_ZOOM_IN = 1;
  var COMUNE_ZOOM_MAX = 12;

  function evidenziaComune(f) {
    if (!map || !map.getLayer("comune-confine")) return;
    var nome = f ? (f.properties || {}).comune : null;
    if (nome === comuneAttivo) return;
    comuneAttivo = nome;
    map.setFilter("comune-confine", nome != null ? ["==", ["get", "comune"], nome] : ["boolean", false]);
  }

  // Nome del tileset leggibile, per i comuni senza realtà ("CASTEL SAN
  // PIETRO TERME" → "Castel San Pietro Terme"; gli accenti non tornano)
  var PAROLE_MINUSCOLE = ["di", "de", "del", "della", "dei", "in", "sul", "sulla", "nel", "nell", "e"];
  function nomeLeggibile(nome) {
    return String(nome || "").toLowerCase().replace(/[`']/g, "’").split(" ").map(function (w, i) {
      var parola = w.split("’")[0];
      return i && PAROLE_MINUSCOLE.indexOf(parola) >= 0 ? w : w.charAt(0).toUpperCase() + w.slice(1);
    }).join(" ");
  }

  function schedaComune(f) {
    var k = chiaveComune((f.properties || {}).comune);
    var proprie = realta.filter(function (r) { return chiaveComune(r.comune) === k; });
    var nome = proprie.length ? proprie[0].comune : nomeLeggibile((f.properties || {}).comune);
    var sigla = proprie.length ? proprie[0].prov : provinciaDa(provinciaDiComune(f)).sigla;

    var box = el("div", "mappa__popup mappa__popup--comune");
    box.appendChild(el("span", "text-label", (nome || "Comune") + (sigla ? " (" + sigla + ")" : "")));
    var n = proprie.length;
    box.appendChild(el("span", "mappa__popup-dato text-label",
      n === 0 ? "Nessuna realtà automotive mappata" : n === 1 ? "1 realtà automotive" : n + " realtà automotive"));
    tipiRealtaPresenti().forEach(function (t) {
      var voci = proprie.filter(function (r) { return r.tipo === t.id; });
      if (!voci.length) return;
      box.appendChild(sezioneScheda(t.etichetta + " (" + voci.length + ")", t.colore,
        voci.map(function (r) { return r.nome; })));
    });
    var casi = DATI.patrimoni.filter(function (p) { return k && chiaveComune(p.caso.comune) === k; });
    if (casi.length) {
      box.appendChild(sezioneScheda("Casi studio del flow (" + casi.length + ")", null,
        casi.map(function (p) { return linkScheda(p, "mappa__popup-link", p.nome); })));
    }
    return box;
  }

  // Riquadro del comune: tutti i suoi pezzi nei tasselli caricati
  function riquadroComune(f) {
    var nome = (f.properties || {}).comune;
    var pezzi = nome != null && sorgenteComuni
      ? map.querySourceFeatures(sorgenteComuni.source, { sourceLayer: sorgenteComuni.sourceLayer, filter: ["==", ["get", "comune"], nome] })
      : [f];
    var b = new mapboxgl.LngLatBounds();
    function aggiungi(c) {
      if (typeof c[0] === "number") b.extend(c);
      else c.forEach(aggiungi);
    }
    pezzi.forEach(function (p) { if (p.geometry) aggiungi(p.geometry.coordinates); });
    return b.isEmpty() ? null : b;
  }

  // Come la provincia: il comune al centro con un piccolo zoom, la scheda a
  // destra se la mappa è larga; la provincia resta scelta ed evidenziata
  function mostraComune(f, lngLat) {
    chiudiSchede();
    if (popup) popup.remove();
    popupFisso = true;
    comuneFisso = true;
    evidenziaComune(f);
    ispessisci("comune-confine", true);

    var scheda = schedaComune(f);
    limitaScheda(scheda);

    var riquadro = riquadroComune(f);
    var aLato = riquadro && map.getContainer().clientWidth >= SCHEDA_A_LATO;
    popupComune = new mapboxgl.Popup(aLato
      ? { closeButton: false, closeOnClick: false, focusAfterOpen: false, anchor: "left", offset: 12 }
      : { closeButton: false, closeOnClick: false, focusAfterOpen: false, offset: 14 });
    popupComune
      .setLngLat(aLato ? [riquadro.getEast(), riquadro.getCenter().lat] : lngLat)
      .setDOMContent(scheda)
      .addTo(map);

    var pop = popupComune;
    if (!riquadro) { setTimeout(function () { adattaScheda(pop); }, 80); return; }
    var zoom = Math.min(map.getZoom() + COMUNE_ZOOM_IN, COMUNE_ZOOM_MAX);
    var adatto = map.cameraForBounds(riquadro, { padding: 40 });
    if (adatto && typeof adatto.zoom === "number") zoom = Math.max(map.getZoom(), Math.min(zoom, adatto.zoom));
    map.once("moveend", function () { setTimeout(function () { adattaScheda(pop); }, 30); });
    map.easeTo({ center: riquadro.getCenter(), zoom: zoom, duration: 600, essential: true });
  }

  // Click su una riga del grafico: la scheda della provincia
  function apriProvincia(p) {
    if (!mapReady) return;
    // Sotto L la mappa sta sopra il grafico: se non si vede, ci si torna
    var box = map.getContainer().getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) {
      map.getContainer().scrollIntoView({ behavior: "smooth", block: "center" });
    }
    mostraProvincia(p, null);
  }

  /* Sorgente dei casi studio (con i gruppi in tutti i passi) e livello
     dei pallini */
  function sorgentePatrimoni() {
    return { type: "geojson", data: puntiGeoJSON(), promoteId: "id", cluster: true,
      clusterRadius: CLUSTER_RAGGIO, clusterMaxZoom: CLUSTER_MAX_ZOOM, clusterProperties: clusterProperties() };
  }

  function livelloPunti() {
    return {
      id: "patrimoni-punti",
      type: "circle",
      source: "patrimoni",
      filter: ["!", ["has", "point_count"]],   // i gruppi sono marker HTML
      paint: {
        "circle-radius": conHover(PUNTO_RAGGIO),
        "circle-color": coloreUnico("--color-light"),
        "circle-stroke-width": 1,
        "circle-stroke-color": cssColor("--color-dark"),
        "circle-radius-transition": TRANSITION,
        "circle-color-transition": TRANSITION
      }
    };
  }

  function applyStepToMap(step) {
    if (!mapReady || !STEP_STYLES[step]) return;
    var s = STEP_STYLES[step]();
    map.setPaintProperty("flow-linee", "line-opacity", s.lineOpacity);
    map.setPaintProperty("patrimoni-punti", "circle-color", s.color);
    map.setPaintProperty("patrimoni-punti", "circle-radius", conHover(s.raggio || PUNTO_RAGGIO));
    // Passo "territorio": il pallino resta (mouse e click) ma trasparente,
    // si vede solo la bolla delle reti (niente doppio bordo)
    map.setPaintProperty("patrimoni-punti", "circle-opacity", s.nascosti ? 0 : 1);
    map.setPaintProperty("patrimoni-punti", "circle-stroke-opacity", s.nascosti ? 0 : 1);
    mostraAziende(!!s.aziende);
    aggiornaCluster();
    Object.keys(clusterMarkers).forEach(function (id) {
      disegnaCluster(clusterMarkers[id].node, clusterMarkers[id].props);
    });
  }

  /* ------------------------------------------------------------------------
     Gruppi di enti vicini (Figma: "Casi studio Flow"): un cerchio diviso in
     spicchi, uno per ente, con il numero di enti al centro. Usa il
     clustering di Mapbox: con lo zoom i gruppi si separano.
     ------------------------------------------------------------------------ */
  // Misure in proporzione al pallino (in origine: raggio 8, distanza 25,
  // lato massimo 64)
  var CLUSTER_RAGGIO = Math.round(PUNTO_RAGGIO * 25 / 8);   // distanza (px) entro cui gli enti si uniscono
  var CLUSTER_LATO_MAX = PUNTO_RAGGIO * 8;                   // diametro massimo di un gruppo (px)
  var CLUSTER_MAX_ZOOM = 11;   // oltre questo zoom i punti sono sempre separati
  var clusterMarkers = {};     // cluster_id → { marker, node, props, onMap }

  // Conteggi per tipo, rete, fascia, indice e indice con più potenziale
  // dentro ogni gruppo (per gli spicchi)
  function clusterProperties() {
    var props = {};
    DATI.tipi.forEach(function (t) {
      props["tipo_" + t.id] = ["+", ["get", "tipo_" + t.id]];
    });
    DATI.eta.forEach(function (f, i) {
      props["eta_" + i] = ["+", ["get", "eta_" + i]];
    });
    DATI.reti.forEach(function (r) {
      props["rete_" + r.id] = ["+", ["get", "rete_" + r.id]];
    });
    DATI.indici.forEach(function (ind) {
      props["ind_" + ind.id] = ["+", ["get", "ind_" + ind.id]];
      props["leva_" + ind.id] = ["+", ["case", ["==", ["get", "leva"], ind.id], 1, 0]];
    });
    return props;
  }

  function spicchiCluster(props) {
    if (currentStep === "potenziale") {
      return DATI.indici.map(function (ind) {
        return { colore: cssColor(ind.colore), n: props["leva_" + ind.id] || 0 };
      });
    }
    if (currentStep === "tipologia") {
      return DATI.tipi.map(function (t) {
        return { colore: cssColor(t.colore), n: props["tipo_" + t.id] || 0 };
      });
    }
    if (currentStep === "territorio") {
      return DATI.reti.map(function (r) {
        return { colore: cssColor(r.colore), n: props["rete_" + r.id] || 0 };
      });
    }
    if (currentStep === "eta") {
      return DATI.eta.map(function (f, i) {
        return { colore: cssColor(f.colore), n: props["eta_" + i] || 0 };
      });
    }
    if (currentStep === "indici") {
      return DATI.indici.map(function (ind) {
        return { colore: cssColor(ind.colore), n: props["ind_" + ind.id] || 0 };
      });
    }
    return [{ colore: cssColor("--color-light"), n: props.point_count }];
  }

  function disegnaCluster(node, props) {
    var totale = props.point_count;
    // Lato del gruppo: cresce con il numero di enti
    var lato = Math.min(PUNTO_RAGGIO * 2 * totale, CLUSTER_LATO_MAX);
    node.style.setProperty("--cluster-lato", lato + "px");
    var stops = [];
    var da = 0;
    var spicchi = spicchiCluster(props);
    // fasce di età e reti si sommano oltre il numero di enti: angoli sul totale
    var somma = spicchi.reduce(function (t, s) { return t + s.n; }, 0) || totale;
    spicchi.forEach(function (s) {
      if (!s.n) return;
      var a = da + (s.n / somma) * 360;
      stops.push(s.colore + " " + da + "deg " + a + "deg");
      da = a;
    });
    node.style.setProperty("--cluster-spicchi", "conic-gradient(" + stops.join(", ") + ")");
  }

  function creaCluster(id, props, coord) {
    var node = el("button", "mappa__cluster text-h4", String(props.point_count));
    node.type = "button";
    node.setAttribute("aria-label", props.point_count + " enti vicini: avvicina la mappa");

    // Mapbox posiziona il marker con "transform" sull'elemento esterno: il
    // cerchio sta dentro, così il suo ingrandimento non ne sposta la posizione
    var contenitore = el("div", "mappa__cluster-marker");
    contenitore.appendChild(node);

    var gruppo = {
      node: node,
      props: props,
      coord: coord,
      ids: null,               // enti del gruppo, arrivano in modo asincrono
      marker: new mapboxgl.Marker({ element: contenitore }).setLngLat(coord),
      onMap: false
    };

    var source = map.getSource("patrimoni");
    source.getClusterLeaves(id, Infinity, 0, function (err, leaves) {
      if (err || !leaves) return;
      var ids = leaves.map(function (f) { return f.properties.id; });
      gruppo.ids = ids;
      node.dataset.ids = ids.join(" ");
      node.title = ids.map(function (i) { return byId[i] ? byId[i].nome : i; }).join(", ");
      if (highlighted && ids.indexOf(highlighted) >= 0) node.classList.add("is-highlighted");
      map.triggerRepaint();    // ricalcola gli archi con il gruppo completo
    });

    node.addEventListener("click", function () {
      source.getClusterExpansionZoom(id, function (err, zoom) {
        if (err) return;
        map.easeTo({ center: coord, zoom: zoom });
      });
    });

    disegnaCluster(node, props);
    return gruppo;
  }

  // Gli archi del flow seguono i gruppi: un ente raggruppato è collegato al
  // centro del suo gruppo. Si ricalcolano solo quando i gruppi cambiano.
  var flowChiave = null;

  function aggiornaFlow(visibili) {
    var ids = Object.keys(visibili).sort();
    var pronti = ids.every(function (id) { return clusterMarkers[id].ids; });
    if (!pronti) return;                     // aspetta gli enti dei gruppi
    var chiave = ids.join(",");
    if (chiave === flowChiave) return;
    flowChiave = chiave;

    var posizioni = {};
    ids.forEach(function (id) {
      var g = clusterMarkers[id];
      g.ids.forEach(function (enteId) { posizioni[enteId] = g.coord; });
    });
    map.getSource("flow").setData(flowGeoJSON(posizioni));
  }

  /* Passo "territorio": ogni caso studio (non nei gruppi) è una bolla di
     raggio SPICCHI_RAGGIO, uguale per tutti, divisa in spicchi, uno per
     tipo di rete attiva (colori del grafico a destra), in proporzione al
     numero di collegamenti; senza reti resta chiara. Il pallino del livello
     (stesso raggio, trasparente, sotto la bolla) resta per mouse e click */
  var retiMarkers = {};

  function creaRetiMarker(p) {
    var nodo = el("div", "mappa__reti");
    nodo.dataset.id = p.id;
    nodo.setAttribute("aria-hidden", "true");
    nodo.style.setProperty("--reti-lato", 2 * SPICCHI_RAGGIO + "px");
    var stops = [];
    var da = 0;
    DATI.reti.forEach(function (r) {
      var n = p.reti[r.id] || 0;
      if (!n) return;
      var a = da + n / p.retiTotale * 360;
      stops.push("var(" + r.colore + ") " + da + "deg " + a + "deg");
      da = a;
    });
    nodo.style.setProperty("--reti-spicchi", stops.length ? "conic-gradient(" + stops.join(", ") + ")" : "var(--color-light)");
    return {
      marker: new mapboxgl.Marker({ element: nodo }).setLngLat(p.coordinate),
      onMap: false
    };
  }

  // Si rifanno quando cambiano i casi del flow (renderGraficoReti)
  function svuotaRetiMappa() {
    Object.keys(retiMarkers).forEach(function (id) { retiMarkers[id].marker.remove(); });
    retiMarkers = {};
  }

  // Passi "eta" e "tipologia": bolla di raggio SPICCHI_RAGGIO, uno spicchio
  // uguale per ogni voce dell'ente (fasce di età o forme del patrimonio)
  function creaSpicchiUguali(p, voci) {
    var nodo = el("div", "mappa__reti");
    nodo.dataset.id = p.id;
    nodo.setAttribute("aria-hidden", "true");
    nodo.style.setProperty("--reti-lato", 2 * SPICCHI_RAGGIO + "px");
    var stops = voci.map(function (f, i) {
      return "var(" + f.colore + ") " + (i / voci.length * 360) + "deg " + ((i + 1) / voci.length * 360) + "deg";
    });
    nodo.style.setProperty("--reti-spicchi", stops.length ? "conic-gradient(" + stops.join(", ") + ")" : "var(--color-light)");
    return {
      marker: new mapboxgl.Marker({ element: nodo }).setLngLat(p.coordinate),
      onMap: false
    };
  }

  // Passo "indici": bolla di raggio SPICCHI_RAGGIO, uno spicchio per indice
  // in proporzione al potenziale di miglioramento (potenziale_<indice>)
  function creaIndiciMarker(p) {
    var nodo = el("div", "mappa__reti");
    nodo.dataset.id = p.id;
    nodo.setAttribute("aria-hidden", "true");
    nodo.style.setProperty("--reti-lato", 2 * SPICCHI_RAGGIO + "px");
    var totale = DATI.indici.reduce(function (t, ind) { return t + Math.max(p.potenziali[ind.id] || 0, 0); }, 0);
    var stops = [];
    var da = 0;
    DATI.indici.forEach(function (ind) {
      var v = Math.max(p.potenziali[ind.id] || 0, 0);
      if (!v) return;
      var a = da + v / totale * 360;
      stops.push("var(" + ind.colore + ") " + da + "deg " + a + "deg");
      da = a;
    });
    nodo.style.setProperty("--reti-spicchi", stops.length ? "conic-gradient(" + stops.join(", ") + ")" : "var(--color-light)");
    return {
      marker: new mapboxgl.Marker({ element: nodo }).setLngLat(p.coordinate),
      onMap: false
    };
  }

  function creaEtaMarker(p) {
    return creaSpicchiUguali(p, DATI.eta.filter(function (f) { return p.eta.indexOf(f.id) >= 0; }));
  }

  function creaTipiMarker(p) {
    return creaSpicchiUguali(p, DATI.tipi.filter(function (t) { return p.tipi.indexOf(t.id) >= 0; }));
  }

  var CREA_SPICCHI = { tipologia: creaTipiMarker, territorio: creaRetiMarker, eta: creaEtaMarker, indici: creaIndiciMarker };

  // Bolle divise in spicchi dei passi "tipologia", "territorio", "eta" e "indici" (una
  // serie per passo: chiave passo + ente)
  function aggiornaRetiMappa(singoli) {
    var attivo = !!CREA_SPICCHI[currentStep];
    if (attivo) {
      Object.keys(singoli).forEach(function (id) {
        var p = byId[id];
        if (!p) return;
        var k = currentStep + ":" + id;
        var m = retiMarkers[k] || (retiMarkers[k] = CREA_SPICCHI[currentStep](p));
        if (!m.onMap) { m.marker.addTo(map); m.onMap = true; }
        m.marker.getElement().classList.toggle("is-scelto", id === enteScelto);
        if (id === enteScelto) scartoPopup();
      });
    }
    Object.keys(retiMarkers).forEach(function (k) {
      var parti = k.split(":");
      var resta = attivo && parti[0] === currentStep && singoli[parti.slice(1).join(":")];
      if (!resta && retiMarkers[k].onMap) {
        retiMarkers[k].marker.remove();
        retiMarkers[k].onMap = false;
      }
    });
  }

  function aggiornaCluster() {
    if (!mapReady) return;
    // Passo "aziende": niente casi studio sulla mappa (né gruppi né bolle)
    if (currentStep === "aziende") {
      Object.keys(clusterMarkers).forEach(function (id) {
        if (clusterMarkers[id].onMap) { clusterMarkers[id].marker.remove(); clusterMarkers[id].onMap = false; }
      });
      aggiornaRetiMappa({});
      return;
    }
    if (!map.isSourceLoaded("patrimoni")) return;
    var visibili = {};
    var singoli = {};
    map.querySourceFeatures("patrimoni").forEach(function (f) {
      var props = f.properties;
      if (!props.cluster) {
        if (props.id) singoli[props.id] = true;
        return;
      }
      var id = props.cluster_id;
      if (visibili[id]) return;
      visibili[id] = true;
      var m = clusterMarkers[id] || (clusterMarkers[id] = creaCluster(id, props, f.geometry.coordinates));
      if (!m.onMap) { m.marker.addTo(map); m.onMap = true; }
    });
    Object.keys(clusterMarkers).forEach(function (id) {
      if (!visibili[id] && clusterMarkers[id].onMap) {
        clusterMarkers[id].marker.remove();
        clusterMarkers[id].onMap = false;
      }
    });
    aggiornaFlow(visibili);
    aggiornaRetiMappa(singoli);
  }

  /* ------------------------------------------------------------------------
     Mappa
     ------------------------------------------------------------------------ */
  function avviso(container, testo) {
    container.appendChild(el("p", "mappa__avviso text-body", testo));
  }

  // conLink: il popup resta aperto (click su un ente o sull'elenco) e
  // contiene il link alla scheda
  function popupHTML(p, conLink) {
    var dato;
    if (currentStep === "potenziale") {
      var leva = DATI.indici.filter(function (i) { return i.id === p.leva; })[0];
      dato = leva ? "Più potenziale: " + leva.etichetta + " " + numero(p.potenziali[leva.id]) : "";
    }
    else if (currentStep === "tipologia") dato = p.tipi.map(function (t) { return (tipiById[t] || {}).etichetta; }).join(", ");
    else if (currentStep === "territorio") dato = "Reti attive: " + DATI.reti.map(function (r) {
      return p.reti[r.id] + " " + r.etichetta.toLowerCase();
    }).join(", ");
    else if (currentStep === "eta") dato = "Fasce di età: " + (DATI.eta.filter(function (f) {
      return p.eta.indexOf(f.id) >= 0;
    }).map(function (f) { return f.etichetta; }).join(", ") || "non indicate");
    else if (currentStep === "indici") {
      var piu = DATI.indici.filter(function (i) { return i.id === p.leva; })[0];
      dato = piu ? "Più potenziale: " + piu.etichetta + " " + numero(p.potenziali[piu.id]) : "";
    }
    else dato = "Tappa " + (DATI.flow.indexOf(p.id) + 1) + " del flow";

    var box = el("div", "mappa__popup");
    box.appendChild(el("span", "text-label", p.nome + " (" + p.prov + ")"));
    box.appendChild(el("span", "mappa__popup-dato text-label", dato));
    if (conLink) box.appendChild(linkScheda(p, "mappa__popup-link text-label", "Scheda del caso studio"));
    return box;
  }

  // Vista iniziale: il centro sta tra quello dei casi studio e quello dei
  // casi studio con gli archi (VISTA_EQUILIBRIO: 0 = solo casi studio,
  // 1 = casi studio + archi). Lo zoom è il più alto con cui i casi studio
  // hanno PUNTI_MARGINE px di margine e gli archi ARCHI_MARGINE px.
  // Sotto L (XS, S, M) la mappa è piccola: margini ridotti, zoom più vicino.
  var VISTA_EQUILIBRIO = 0.5;
  var PUNTI_MARGINE = 60;
  var ARCHI_MARGINE = 32;
  var PUNTI_MARGINE_PICCOLO = 24;
  var ARCHI_MARGINE_PICCOLO = 12;

  function mercatore(coord) {
    return mapboxgl.MercatorCoordinate.fromLngLat(coord);
  }

  function centroRiquadro(punti) {
    var xs = punti.map(function (m) { return m.x; });
    var ys = punti.map(function (m) { return m.y; });
    return {
      x: (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2,
      y: (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2
    };
  }

  // Zoom massimo con cui tutti i punti stanno nel riquadro attorno al centro.
  // Ampiezza del mondo in px allo zoom z: 512 · 2^z
  function zoomMassimo(punti, centro, margine, w, h) {
    var maxDx = 0;
    var maxDy = 0;
    punti.forEach(function (m) {
      maxDx = Math.max(maxDx, Math.abs(m.x - centro.x));
      maxDy = Math.max(maxDy, Math.abs(m.y - centro.y));
    });
    var zoom = 22;
    var metaW = w / 2 - margine;
    var metaH = h / 2 - margine;
    if (maxDx > 0 && metaW > 0) zoom = Math.min(zoom, Math.log2(metaW / (maxDx * 512)));
    if (maxDy > 0 && metaH > 0) zoom = Math.min(zoom, Math.log2(metaH / (maxDy * 512)));
    return zoom;
  }

  var vistaBase = null;      // { center, zoom } calcolati qui sotto

  // Pulsante sotto + e −: riporta la mappa alla vista iniziale. Solo su
  // richiesta: il cambio di passo non tocca la vista.
  function ControlloVistaIniziale() {}
  ControlloVistaIniziale.prototype.onAdd = function () {
    var box = el("div", "mapboxgl-ctrl mapboxgl-ctrl-group");
    var btn = el("button", "mappa__ctrl-vista");
    btn.type = "button";
    btn.title = "Torna alla vista iniziale";
    btn.setAttribute("aria-label", "Torna alla vista iniziale");
    btn.appendChild(el("span", "mapboxgl-ctrl-icon"));
    btn.addEventListener("click", tornaAllaVistaIniziale);
    box.appendChild(btn);
    this._box = box;
    return box;
  };
  ControlloVistaIniziale.prototype.onRemove = function () {
    this._box.remove();
  };

  function tornaAllaVistaIniziale() {
    var vista = vistaDelPasso(currentStep);
    if (!vista) return;
    chiudiPopup();
    map.flyTo({ center: vista.center, zoom: vista.zoom, speed: 1.2, essential: true });
  }

  /* Passo "aziende": la mappa inquadra tutte le realtà automotive invece del
     flow; tornando a un passo del flow si torna alla vista iniziale. Il
     passaggio è un volo con un lieve salto (curva bassa) */
  var AZIENDE_MARGINE = 60;
  var AZIENDE_MARGINE_PICCOLO = 24;
  var SALTO_CURVA = 1.1;      // flyTo: 1.42 è il salto standard di Mapbox
  var SALTO_DURATA = 1400;

  function vistaAziende() {
    if (!realta.length) return null;
    var bounds = new mapboxgl.LngLatBounds();
    realta.forEach(function (r) { bounds.extend(r.coordinate); });
    var grande = window.matchMedia("(min-width: 992px)").matches;
    var cam = map.cameraForBounds(bounds, { padding: grande ? AZIENDE_MARGINE : AZIENDE_MARGINE_PICCOLO });
    return cam ? { center: cam.center, zoom: cam.zoom } : null;
  }

  function vistaDelPasso(step) {
    return (step === "aziende" && vistaAziende()) || vistaBase;
  }

  function saltaAllaVista(step) {
    var vista = vistaDelPasso(step);
    if (!vista) return;
    chiudiPopup();
    var ridotto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (ridotto) { map.jumpTo(vista); return; }
    map.flyTo({ center: vista.center, zoom: vista.zoom, curve: SALTO_CURVA, duration: SALTO_DURATA, essential: true });
  }

  // Senza casi studio: l'Emilia-Romagna
  var VISTA_VUOTA = { center: [11.2, 44.5], zoom: 6.5 };

  function vistaIniziale(container) {
    if (!DATI.patrimoni.length) {
      vistaBase = VISTA_VUOTA;
      map.jumpTo(vistaBase);
      return;
    }
    var punti = DATI.patrimoni.map(function (p) { return mercatore(p.coordinate); });
    var archi = [];
    flowGeoJSON().features.forEach(function (f) {
      f.geometry.coordinates.forEach(function (c) { archi.push(mercatore(c)); });
    });

    var cPunti = centroRiquadro(punti);
    var cTutto = centroRiquadro(punti.concat(archi));
    var centro = {
      x: cPunti.x + (cTutto.x - cPunti.x) * VISTA_EQUILIBRIO,
      y: cPunti.y + (cTutto.y - cPunti.y) * VISTA_EQUILIBRIO
    };

    var w = container.clientWidth;
    var h = container.clientHeight;
    var grande = window.matchMedia("(min-width: 992px)").matches;
    // (con un solo caso lo zoom si ferma a quello del click su un ente)
    var zoom = Math.min(
      zoomMassimo(punti, centro, grande ? PUNTI_MARGINE : PUNTI_MARGINE_PICCOLO, w, h),
      zoomMassimo(archi, centro, grande ? ARCHI_MARGINE : ARCHI_MARGINE_PICCOLO, w, h),
      ZOOM_ENTE
    );
    var lngLat = new mapboxgl.MercatorCoordinate(centro.x, centro.y).toLngLat();
    vistaBase = { center: lngLat, zoom: zoom };
    // nel passo "aziende" la mappa resta sulle realtà
    map.jumpTo(vistaDelPasso(currentStep));
  }

  function initMap() {
    var container = document.getElementById("mappa-map");
    if (!container) return;

    if (!window.mapboxgl) {
      avviso(container, "Impossibile caricare Mapbox GL JS.");
      return;
    }
    if (!CONFIG.token) {
      avviso(container, "Manca il token Mapbox: inseriscilo in js/mapbox-config.js.");
      return;
    }

    mapboxgl.accessToken = CONFIG.token;

    // La vista la imposta subito vistaIniziale() sui casi del flow
    map = new mapboxgl.Map({
      container: container,
      style: CONFIG.style || "mapbox://styles/mapbox/light-v11",
      center: VISTA_VUOTA.center,
      zoom: VISTA_VUOTA.zoom,
      // Logo e attribuzione sono obbligatori (condizioni d'uso di Mapbox):
      // l'attribuzione si aggiunge sotto, compatta in tutte le versioni
      attributionControl: false,
      language: "it"
    });
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), "bottom-right");
    vistaIniziale(container);

    // Gesti di Mapbox attivi: con il puntatore sulla mappa rotella e
    // trackpad zoomano, trascinando si sposta, su mobile pinch e trascinamento.
    // Fuori dalla mappa la rotella fa scorrere la pagina (scrollytelling).
    // Rotazione e inclinazione restano spente: gli archi vanno sempre verso nord.
    map.dragRotate.disable();
    map.touchZoomRotate.disableRotation();
    map.touchPitch.disable();
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new ControlloVistaIniziale(), "top-right");

    map.on("load", function () {
      // tolerance 0: Mapbox non semplifica le linee, gli archi restano curvi
      map.addSource("flow", { type: "geojson", data: flowGeoJSON(), tolerance: 0 });
      map.addSource("patrimoni", sorgentePatrimoni());

      map.addLayer({
        id: "flow-linee",
        type: "line",
        source: "flow",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": cssColor("--color-7"),
          "line-width": 3,
          "line-opacity": 0,
          "line-opacity-transition": TRANSITION
        }
      });

      map.addLayer(livelloPunti());

      aggiungiLivelliAziende();
      mapReady = true;
      applyStepToMap(currentStep);
      motiviAziende();
      bindMapEvents();
      map.on("render", aggiornaCluster);
    });

    // Il riquadro cambia altezza con il layout: la mappa si adegua
    if ("ResizeObserver" in window) {
      new ResizeObserver(function () { map.resize(); }).observe(container);
    }
  }

  var popup = null;
  // Popup aperto con un click: resta (con il link alla scheda) finché non si
  // clicca altrove sulla mappa; il passaggio del mouse non lo sostituisce
  var popupFisso = false;

  function mostraPopup(p, fisso) {
    if (fisso) chiudiProvincia();
    popupFisso = fisso;
    posizionePopup(fisso);
    popup.setLngLat(p.coordinate).setDOMContent(popupHTML(p, fisso)).addTo(map);
  }

  /* Scheda di un pallino (al passaggio del mouse e al click): sempre a
     destra del pallino, centrata in altezza (anchor "left"), staccata
     SCHEDA_STACCO px dal suo bordo: quello del pallino evidenziato al
     passaggio, quello del pallino scelto (ingrandito nei passi a spicchi)
     dopo il click */
  var SCHEDA_STACCO = 8;

  // Raggio (px) del pallino scelto alla fine dello zoom, nel passo attuale
  function raggioScelto() {
    if (currentStep === "aziende") return REALTA_RAGGIO + 3;
    if (CREA_SPICCHI[currentStep]) return SPICCHI_RAGGIO * SCELTO_SCALA;
    return PUNTO_RAGGIO + 4;
  }

  // Raggio (px) del pallino sotto il mouse (evidenziato): i pallini del
  // livello crescono di 4px (3 le realtà), quelli a spicchi del 15%
  // (.mappa__reti.is-highlighted in css/mappa.css)
  function raggioEvidenziato() {
    if (currentStep === "aziende") return REALTA_RAGGIO + 3;
    if (CREA_SPICCHI[currentStep]) return SPICCHI_RAGGIO * 1.15;
    return PUNTO_RAGGIO + 4;
  }

  function posizionePopup(fisso) {
    if (!popup) return;
    popup.options.anchor = "left";
    popup.setOffset((fisso ? raggioScelto() : raggioEvidenziato()) + SCHEDA_STACCO);
  }

  /* Zoom su un pallino cliccato: il blocco pallino + scheda finisce al
     centro della mappa. Il blocco va da r a sinistra del centro del
     pallino a r + stacco + scheda a destra: il suo centro è (stacco +
     scheda) / 2 a destra del pallino, e di tanto si sposta la mappa */
  // Durate (ms) della crescita del pallino scelto: quanto lo spostamento
  // breve (easeTo, che dura altrettanto), circa quanto il volo dall'elenco
  // (flyTo, durata calcolata da Mapbox) e breve se la mappa non si muove
  var CRESCITA_FERMA = 200;
  var CRESCITA_BREVE = 600;
  var CRESCITA_VOLO = 900;

  // Sceglie il caso o la realtà, poi sposta la mappa: la crescita dura
  // quanto lo spostamento
  function centraConScheda(coord, zoom, volo, id) {
    var scheda = popup && popup.isOpen() ? popup.getElement().offsetWidth : 0;
    var dx = (SCHEDA_STACCO + scheda) / 2;
    // il punto finisce a -dx dal centro: se è già lì, allo stesso zoom, la
    // mappa non si muove
    var ora = map.project(coord);
    var centro = map.project(map.getCenter());
    var fermo = Math.abs(zoom - map.getZoom()) < 0.01 &&
      Math.abs(ora.x - (centro.x - dx)) < 2 && Math.abs(ora.y - centro.y) < 2;
    if (id !== undefined) segnaScelto(id, fermo ? CRESCITA_FERMA : volo ? CRESCITA_VOLO : CRESCITA_BREVE);
    if (fermo) return;
    var opzioni = { center: coord, zoom: zoom, offset: [-dx, 0], essential: true };
    if (volo) map.flyTo(Object.assign({ speed: 1.2 }, opzioni));
    else map.easeTo(Object.assign({ duration: CRESCITA_BREVE }, opzioni));
  }

  function chiudiPopup() {
    popupFisso = false;
    if (popup) popup.remove();
    segnaScelto(null);
    chiudiProvincia();
  }

  /* Caso studio scelto con un click (sulla mappa o nell'elenco): durante lo
     spostamento e lo zoom il suo pallino a spicchi cresce fino a
     SCELTO_SCALA volte (transizione in css/mappa.css) e il popup si sposta
     sopra il bordo; torna normale chiudendo il popup o scegliendone un altro */
  var enteScelto = null;

  function segnaScelto(id, durata) {
    enteScelto = id;
    Object.keys(retiMarkers).forEach(function (k) {
      var si = !!id && k === currentStep + ":" + id;
      var nodo = retiMarkers[k].marker.getElement();
      if (si && durata) nodo.style.setProperty("--scelto-durata", durata + "ms");
      nodo.classList.toggle("is-scelto", si);
    });
    scartoPopup();
  }

  // Scheda staccata dal bordo del pallino scelto (cambia con il passo)
  function scartoPopup() {
    posizionePopup(popupFisso);
  }

  // Popup di una realtà automotive: nome, tipologie, comune
  function mostraPopupRealta(r, fisso) {
    if (fisso) chiudiSchede();   // la provincia scelta resta
    popupFisso = fisso;
    posizionePopup(fisso);
    var box = el("div", "mappa__popup");
    box.appendChild(el("span", "text-label", r.nome));
    var tipologie = r.tipologie.join(", ");
    tipologie = tipologie.charAt(0).toUpperCase() + tipologie.slice(1);
    box.appendChild(el("span", "mappa__popup-dato text-label",
      tipologie + " · " + r.comune + (r.prov ? " (" + r.prov + ")" : "")));
    popup.setLngLat(r.coordinate).setDOMContent(box).addTo(map);
  }

  // Zoom su un caso studio (click sull'elenco di destra). Lo zoom supera
  // CLUSTER_MAX_ZOOM, così l'ente è sempre separato dai gruppi.
  var ZOOM_ENTE = CLUSTER_MAX_ZOOM + 1;

  function zoomSuEnte(id) {
    var p = byId[id];
    if (!p || !mapReady) return;
    mostraPopup(p, true);
    centraConScheda(p.coordinate, ZOOM_ENTE, true, p.id);

    // Sotto L la mappa sta sopra l'elenco: se non si vede, ci si torna
    var box = map.getContainer().getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) {
      map.getContainer().scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function bindMapEvents() {
    // focusAfterOpen: false — Mapbox porterebbe il focus sul link del popup
    // e il browser, per mostrarlo, farebbe scorrere la pagina (a volte fino
    // a un altro passo, con la mappa ferma in alto)
    popup = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, focusAfterOpen: false,
      anchor: "left", offset: PUNTO_RAGGIO + 4 + SCHEDA_STACCO });

    map.on("mousemove", "patrimoni-punti", function (e) {
      if (currentStep === "aziende") return;   // casi studio nascosti
      var f = e.features && e.features[0];
      if (!f) return;
      var p = byId[f.properties.id];
      if (!p) return;
      map.getCanvas().style.cursor = "pointer";
      highlight(p.id);
      if (!popupFisso) mostraPopup(p, false);
    });

    map.on("mouseleave", "patrimoni-punti", function () {
      map.getCanvas().style.cursor = "";
      highlight(null);
      if (!popupFisso) popup.remove();
    });

    // Click / tocco: centra la mappa sull'ente
    map.on("click", "patrimoni-punti", function (e) {
      if (currentStep === "aziende") return;
      var f = e.features && e.features[0];
      if (!f) return;
      var p = byId[f.properties.id];
      if (!p) return;
      mostraPopup(p, true);
      centraConScheda(p.coordinate, Math.max(map.getZoom(), 9), false, p.id);
    });

    // Passo "aziende": realtà automotive (popup al passaggio, fisso al click)
    var realtaSotto = null;
    map.on("mousemove", "realta-punti", function (e) {
      var f = e.features && e.features[0];
      var r = f && realtaById[f.properties.id];
      if (!r) return;
      map.getCanvas().style.cursor = "pointer";
      if (realtaSotto !== r.id) { realtaSotto = r.id; realtaEvidenziate([r.id]); }
      if (!popupFisso) mostraPopupRealta(r, false);
    });
    map.on("mouseleave", "realta-punti", function () {
      map.getCanvas().style.cursor = "";
      realtaSotto = null;
      realtaEvidenziate([]);
      if (!popupFisso) popup.remove();
    });
    map.on("click", "realta-punti", function (e) {
      var f = e.features && e.features[0];
      var r = f && realtaById[f.properties.id];
      if (!r) return;
      mostraPopupRealta(r, true);
      centraConScheda(r.coordinate, Math.max(map.getZoom(), 9), false);
    });

    // Passo "aziende": provincia sotto il mouse (o toccata) evidenziata;
    // dopo il click su una provincia, dentro di essa il confine del comune
    map.on("mousemove", function (e) {
      var f = comuneNelPunto(e.point);
      var k = provinciaDiComune(f);
      if (!provinciaFissa) evidenziaProvincia(k);
      else if (!comuneFisso) evidenziaComune(k && k === provinciaScelta ? f : null);
      if (currentStep === "aziende" && !map.queryRenderedFeatures(e.point, { layers: ["realta-punti"] }).length) {
        map.getCanvas().style.cursor = f ? "pointer" : "";
      }
    });
    map.on("mouseout", function () {
      if (!provinciaFissa) evidenziaProvincia(null);
      if (!comuneFisso) evidenziaComune(null);
    });

    // Click fuori dai punti: nel passo "aziende" si apre la scheda della
    // provincia (o, dentro la provincia scelta, quella del comune),
    // altrimenti si chiude il popup fisso
    map.on("click", function (e) {
      var punti = currentStep === "aziende" ? ["realta-punti"] : ["patrimoni-punti"];
      if (map.getLayer(punti[0]) && map.queryRenderedFeatures(e.point, { layers: punti }).length) return;
      // click su un gruppo di enti (marker HTML): ci pensa il gruppo
      var bersaglio = e.originalEvent && e.originalEvent.target;
      if (bersaglio && bersaglio.closest && bersaglio.closest(".mappa__cluster-marker")) return;
      var f = comuneNelPunto(e.point);
      var k = provinciaDiComune(f);
      if (k && provinciaFissa && k === provinciaScelta) {
        mostraComune(f, e.lngLat);
      } else if (k) {
        mostraProvincia(provinciaDa(k), e.lngLat);
      } else {
        chiudiPopup();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Scorrimento: il passo che attraversa la metà dell'area che scorre è
     attivo. Da L scorre la pagina; in S e M scorre solo il contenitore dei
     passi (css/mappa.css), quindi si osserva quello. In XS scorre di nuovo
     la pagina (il browser nasconde le sue barre), con titolo, mappa e
     legenda fermi in alto: la metà è quella dello spazio sotto di loro.
     ------------------------------------------------------------------------ */
  var modoL = window.matchMedia("(min-width: 992px)");
  var modoXS = window.matchMedia("(max-width: 575.98px)");
  var stepObserver = null;
  var stage = root.querySelector(".mappa__stage");
  var altezzaStage = 0;

  // L'area che scorre: la pagina (L, XS) o il contenitore dei passi
  function areaScorrimento() {
    return modoL.matches || modoXS.matches ? null : root.querySelector(".mappa__steps");
  }
  function setStep(step) {
    if (!step || step === currentStep) return;
    var prima = currentStep;
    currentStep = step;
    root.dataset.step = step;
    root.querySelectorAll(".step").forEach(function (s) {
      s.classList.toggle("is-active", s.dataset.step === step);
    });
    applyStepToMap(step);
    // il pallino scelto è grande solo nei passi a spicchi: popup al suo posto
    if (mapReady) segnaScelto(enteScelto);
    // entrando nelle aziende o uscendone la mappa cambia inquadratura
    if (mapReady && prima && (step === "aziende") !== (prima === "aziende")) saltaAllaVista(step);
  }

  function observeSteps() {
    var steps = root.querySelectorAll(".step");
    if (!("IntersectionObserver" in window)) return;
    if (stepObserver) stepObserver.disconnect();
    var margine = "-50% 0px -50% 0px";
    if (modoXS.matches) {
      // metà dello spazio sotto la parte ferma
      var meta = Math.round(altezzaStage + (window.innerHeight - altezzaStage) / 2);
      margine = -meta + "px 0px " + -(window.innerHeight - meta) + "px 0px";
    }
    stepObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) setStep(entry.target.dataset.step);
      });
    }, {
      root: areaScorrimento(),
      rootMargin: margine,
      threshold: 0
    });
    steps.forEach(function (s) { stepObserver.observe(s); });
  }

  // Passando da L a M, o da S a XS (o viceversa) cambia l'area che scorre
  modoL.addEventListener("change", observeSteps);
  modoXS.addEventListener("change", observeSteps);

  // XS: altezza della parte ferma (per i passi in css/mappa.css e per la
  // metà osservata qui); cambia con il titolo del flow e la legenda
  function misuraStage() {
    var h = stage ? Math.round(stage.getBoundingClientRect().height) : 0;
    var cambiata = h !== altezzaStage;
    altezzaStage = h;
    document.documentElement.style.setProperty("--mappa-stage-altezza", h + "px");
    if (cambiata && modoXS.matches) observeSteps();
  }
  if (stage && "ResizeObserver" in window) new ResizeObserver(misuraStage).observe(stage);
  var attesaAltezza = null;
  window.addEventListener("resize", function () {
    if (!modoXS.matches) return;
    clearTimeout(attesaAltezza);
    attesaAltezza = setTimeout(observeSteps, 150);
  });

  // Freccia in basso: porta al passo successivo (lo scorrimento si aggancia
  // al suo inizio, css/mappa.css)
  var avanti = root.querySelector(".mappa__avanti");
  if (avanti) {
    avanti.addEventListener("click", function () {
      var attivo = root.querySelector(".step.is-active");
      var dopo = attivo && attivo.nextElementSibling;
      while (dopo && !dopo.classList.contains("step")) dopo = dopo.nextElementSibling;
      if (!dopo) return;
      var lento = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      dopo.scrollIntoView({ behavior: lento ? "smooth" : "auto", block: "start" });
    });
  }

  /* ------------------------------------------------------------------------
     Aggiornamento: a ogni versione dei dati e a ogni frase di "Genera"
     ------------------------------------------------------------------------ */
  var datiArrivati = false;

  function aggiornaMappa() {
    chiudiPopup();
    vistaIniziale(map.getContainer());
    if (!mapReady) return;   // al "load" le sorgenti leggono già i dati nuovi
    Object.keys(clusterMarkers).forEach(function (id) { clusterMarkers[id].marker.remove(); });
    clusterMarkers = {};
    flowChiave = null;
    map.getSource("patrimoni").setData(puntiGeoJSON());
    map.getSource("flow").setData(flowGeoJSON());
    applyStepToMap(currentStep);
  }

  // Grafici a bolle: si ridispongono quando cambia il loro spazio
  var BOLLE_GRAFICI = { potenziale: renderGraficoPotenziale, tipologia: renderGraficoTipologia, eta: renderGraficoEta };
  if ("ResizeObserver" in window) {
    var misureBolle = {};
    var attesaBolle = null;
    var osservaBolle = new ResizeObserver(function (voci) {
      var cambiati = {};
      voci.forEach(function (v) {
        var id = v.target.dataset.grafico;
        var m = Math.round(v.contentRect.width) + "x" + Math.round(v.contentRect.height);
        if (misureBolle[id] !== m) { misureBolle[id] = m; cambiati[id] = true; }
      });
      clearTimeout(attesaBolle);
      attesaBolle = setTimeout(function () {
        Object.keys(cambiati).forEach(function (id) { BOLLE_GRAFICI[id](); });
      }, 150);
    });
    Object.keys(BOLLE_GRAFICI).forEach(function (id) {
      var fig = root.querySelector('[data-grafico="' + id + '"]');
      if (fig) osservaBolle.observe(fig);
    });
  }

  function aggiorna() {
    if (!datiArrivati) return;
    DATI.patrimoni = ordinaFlow(tutti.filter(rispetta));
    DATI.flow = DATI.patrimoni.map(function (p) { return p.id; });
    byId = {};
    DATI.patrimoni.forEach(function (p) { byId[p.id] = p; });
    highlight(null);
    // Flow vuoto: resta solo il primo passo (messaggio e "Genera un nuovo
    // flow"), gli altri sono nascosti (css/mappa.css) e non si scorre
    var vuoto = !DATI.patrimoni.length;
    root.classList.toggle("mappa--vuota", vuoto);
    if (vuoto) {
      var area = areaScorrimento() || document.scrollingElement;
      if (area) area.scrollTop = 0;
      setStep("flow");
    }
    renderEnti();
    renderGraficoPotenziale();
    renderGraficoTipologia();
    renderGraficoReti();
    renderGraficoEta();
    renderGraficoIndici();
    bindHighlight();
    if (map) aggiornaMappa();
    else initMap();
  }

  // Frase di "Genera" (js/genera.js): { periodo: { dal, al } | null,
  // gruppi: [[voci], ...] }; null = tutti i casi
  window.HFMappa = {
    filtra: function (nuovi) {
      filtri = nuovi || null;
      aggiorna();
    }
  };

  renderLegende();
  observeSteps();

  // Realtà automotive (passo "aziende"): indipendenti dal flow
  window.HFDati.osservaContesto(function (dati) {
    realta = dati.realta.map(daRealta).filter(Boolean);
    raggruppaProvince();
    renderLegendaRealta();
    renderGraficoAziende();
    aggiornaRealtaMappa();
    // realtà arrivate (o cambiate) mentre si è già nel passo "aziende"
    if (mapReady && currentStep === "aziende") saltaAllaVista("aziende");
  }).catch(function (errore) {
    console.error("Mappa: realtà automotive non disponibili.", errore);
    var fig = root.querySelector('[data-grafico="aziende"]');
    if (fig) fig.appendChild(el("p", "text-body-small", "Non è stato possibile caricare le realtà automotive. Riprova più tardi."));
  });

  window.HFDati.osserva(function (dati) {
    tutti = dati.casi.map(daCaso).filter(Boolean);
    datiArrivati = true;
    aggiorna();
  }).catch(function (errore) {
    console.error("Mappa: dati non disponibili.", errore);
    var list = root.querySelector('[data-elenco="enti"]');
    if (list) {
      list.textContent = "";
      list.appendChild(el("li", "enti__vuoto", "Non è stato possibile caricare i casi studio. Riprova più tardi."));
    }
  });
})();
