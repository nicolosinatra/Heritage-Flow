/* ==========================================================================
   Heritage Flow — come nasce un flow (heritage-flow.html)
   Lo schema del flow in verticale: per ogni tappa (patrimonio, tempo,
   filiera, utenti) i nodi delle voci, uno sotto l'altro su una colonna
   (la linea puntinata dello schema), e accanto tutte le opzioni. Le voci e
   le opzioni sono quelle di "Genera" (js/flow-campi.js).
   Un esempio (ESEMPIO) sceglie alcune opzioni: le linee color-13
   collegano le voci scelte con archi a sinistra della colonna e arrivano
   al FLOW; si disegnano man mano che la pagina scorre.
   ========================================================================== */

(function () {
  "use strict";

  var lista = document.querySelector('[data-flusso="tappe"]');
  var CAMPI = window.HF_FLOW_CAMPI;
  if (!lista || !CAMPI) return;

  var schema = lista.closest(".flusso__schema");
  var svgLinee = schema.querySelector(".flusso__linee");
  var SVG_NS = "http://www.w3.org/2000/svg";

  function campo(id) {
    return CAMPI.filter(function (c) { return c.id === id; })[0];
  }

  function gruppo(id, i) {
    var c = campo(id);
    return c && c.gruppi && c.gruppi[i] ? c.gruppi[i].voci : [];
  }

  // Decenni di un secolo (fino a quello in corso)
  function decenni(secolo) {
    var anno = new Date().getFullYear();
    var out = [];
    for (var a = +secolo; a < +secolo + 100 && a <= anno; a += 10) out.push(String(a));
    return out;
  }

  /* L'esempio (Figma: Heritage Flow — Come nasce un flow): le opzioni
     scelte in ogni voce; la linea passa dalle voci con almeno una scelta */
  var ESEMPIO = {
    tipologia: ["artigianale", "industriale"],
    forma: ["digitalizzato"],
    secolo: "1900",
    dal: "1920",
    al: "oggi",
    settore: ["automotive"],
    eta: ["giovani adulti: 18–34"]
  };

  function colore(id) {
    return (campo(id) || {}).colore || "--color-dark";
  }

  /* Le tappe, con i colori dei campi (js/flow-campi.js) */
  var inizi = (campo("periodo") || {}).inizi || [];
  var TAPPE = [
    {
      id: "patrimonio", nome: "Patrimonio", colore: colore("patrimonio"),
      testo: "Il primo step consiste nella scelta di almeno una voce tra quelle presenti all'interno di tipologia, forma e dimensione del patrimonio, con la possibilità di combinarle tra loro.",
      voci: [
        { titolo: "Tipologia", righe: [{ opzioni: gruppo("patrimonio", 0), scelte: ESEMPIO.tipologia }] },
        { titolo: "Forma", righe: [{ opzioni: gruppo("patrimonio", 2).slice().reverse(), scelte: ESEMPIO.forma }] },
        { titolo: "Dimensione", righe: [{ opzioni: gruppo("patrimonio", 1), scelte: [] }] }
      ]
    },
    {
      id: "tempo", nome: "Periodo temporale", colore: colore("periodo"),
      testo: "Qui viene richiesto di indicare un intervallo: prima il secolo, poi il decennio. Vengono inclusi i casi studio attivi in almeno un anno dell’intervallo.",
      voci: [
        { titolo: "Periodo", righe: [
          { etichetta: "secolo", opzioni: inizi, scelte: [ESEMPIO.secolo] },
          { etichetta: "dal", opzioni: decenni(ESEMPIO.secolo), scelte: [ESEMPIO.dal] },
          { etichetta: "al", opzioni: decenni(ESEMPIO.secolo).filter(function (a) { return +a > +ESEMPIO.dal; }).concat(["oggi"]), scelte: [ESEMPIO.al] }
        ] }
      ]
    },
    {
      id: "filiera", nome: "Filiera", colore: colore("settore"),
      testo: "In questa sezione si può scegliere il macrosettore e/o il settore di attività a cui appartengono i patrimoni.",
      voci: [
        { titolo: "Macrosettore", righe: [{ opzioni: gruppo("settore", 0), scelte: [] }] },
        { titolo: "Settore", righe: [{ opzioni: gruppo("settore", 1), scelte: ESEMPIO.settore }] }
      ]
    },
    {
      id: "utenti", nome: "Utenti", colore: colore("utenti"),
      testo: "Infine si può decidere quali patrimoni prendere in considerazione in relazione alle tipologie di pubblico e alle fasce di età.",
      voci: [
        // Senza articolo ("gli amatori" → "amatori"): in flow-campi.js servono alla frase di "Genera"
        { titolo: "Tipologie", righe: [{ opzioni: gruppo("utenti", 0).map(function (v) {
          return v.replace(/^((il|lo|la|i|gli|le)\s+|l[’']\s*)/i, "");
        }), scelte: [] }] },
        { titolo: "Fasce d’età", righe: [{ opzioni: gruppo("utenti", 1), scelte: ESEMPIO.eta }] }
      ]
    }
  ];

  /* Frase dell'esempio: testo e valori scelti, questi in chip col solo
     contorno nel colore del loro campo (js/flow-campi.js) */
  function elenco(valori, campoId) {
    var out = [];
    valori.forEach(function (v, i) {
      if (i) out.push(" e ");
      out.push({ testo: v, colore: colore(campoId) });
    });
    return out;
  }
  var FRASE = [].concat(
    ["Flow sul patrimonio "], elenco(ESEMPIO.tipologia, "patrimonio"),
    [" "], elenco(ESEMPIO.forma, "patrimonio"),
    [" dal "], elenco([ESEMPIO.dal], "periodo"),
    [ESEMPIO.al === "oggi" ? " ad " : " al "], elenco([ESEMPIO.al], "periodo"),
    [" del settore "], elenco(ESEMPIO.settore, "settore"),
    [" per "], elenco(ESEMPIO.eta, "utenti"));

  /* ------------------------------------------------------------------------
     Costruzione
     ------------------------------------------------------------------------ */
  function crea(tag, classe, testo) {
    var el = document.createElement(tag);
    if (classe) el.className = classe;
    if (testo != null) el.textContent = testo;
    return el;
  }

  // Segno nella colonna dei nodi, accanto al nome della tappa: cerchio
  // vuoto (prima tappa), ⊕ (le altre), → (FLOW)
  function segno(src, classe) {
    var s = crea("span", "flusso__segno " + (classe || ""));
    s.setAttribute("aria-hidden", "true");
    if (src) {
      var img = crea("img");
      img.src = src;
      img.alt = "";
      s.appendChild(img);
    }
    return s;
  }

  // Intestazione della tappa: segno | nome | testo
  function testa(simbolo, nome, testo) {
    var t = crea("div", "flusso__testa");
    t.appendChild(simbolo);
    t.appendChild(nome);
    t.appendChild(testo);
    return t;
  }

  TAPPE.forEach(function (tappa, i) {
    var li = crea("li", "flusso__tappa");
    li.style.setProperty("--tappa-colore", "var(" + tappa.colore + ")");
    li.dataset.tappa = tappa.id;

    li.appendChild(testa(
      i === 0 ? segno(null, "flusso__segno--vuoto") : segno("assets/mappa/genera-piu.svg"),
      crea("h2", "flusso__nome text-h2", tappa.nome),
      crea("p", "flusso__testo text-h4", tappa.testo)));

    var voci = crea("ul", "flusso__voci");
    tappa.voci.forEach(function (voce) {
      var scelta = voce.righe.some(function (r) { return r.scelte.length; });
      var v = crea("li", "flusso__voce" + (scelta ? " is-scelta" : ""));
      var nodo = crea("span", "flusso__nodo");
      nodo.setAttribute("aria-hidden", "true");
      v.appendChild(nodo);
      v.appendChild(crea("h3", "flusso__voce-nome text-h4", voce.titolo));
      var righe = crea("div", "flusso__righe");
      voce.righe.forEach(function (riga) {
        var r = crea("div", "flusso__riga");
        if (riga.etichetta) r.appendChild(crea("span", "flusso__etichetta text-label", riga.etichetta));
        var ul = crea("ul", "chips flusso__opzioni");
        riga.opzioni.forEach(function (o) {
          var sc = riga.scelte.indexOf(o) >= 0;
          var chip = crea("li", "chip chip--contorno flusso__opzione text-label" + (sc ? " is-scelta" : ""));
          chip.appendChild(crea("span", null, o));
          if (sc) chip.setAttribute("aria-label", o + " (scelta dell’esempio)");
          ul.appendChild(chip);
        });
        r.appendChild(ul);
        righe.appendChild(r);
      });
      v.appendChild(righe);
      voci.appendChild(v);
    });
    li.appendChild(voci);
    lista.appendChild(li);
  });

  // Il FLOW: freccia, scritta FLOW, frase dell'esempio e link per generarne
  // uno. La linea puntinata arriva alla freccia nel colore dell'ultima tappa
  var esito = crea("li", "flusso__tappa flusso__esito");
  esito.style.setProperty("--tappa-colore", "var(" + TAPPE[TAPPE.length - 1].colore + ")");
  var nomeFlow = crea("h2", "flusso__nome text-h2-brukt", "FLOW");
  var corpo = crea("div", "flusso__esito-testo");
  corpo.appendChild(crea("p", "flusso__testo text-body",
    "Le scelte fatte formano un flow, comprendente i casi studio che rispettano i parametri selezionati e li mostra su una mappa. Con le scelte dell’esempio avremmo generato:"));
  var frase = crea("p", "flusso__frase text-h4");
  FRASE.forEach(function (pezzo) {
    if (typeof pezzo === "string") {
      frase.appendChild(document.createTextNode(pezzo));
      return;
    }
    var chip = crea("span", "chip flusso__frase-chip", pezzo.testo);
    chip.style.setProperty("--tappa-colore", "var(" + pezzo.colore + ")");
    frase.appendChild(chip);
  });
  corpo.appendChild(frase);
  var link = crea("a", "flusso__link text-button", "Genera il tuo flow");
  link.href = "mappa.html";
  corpo.appendChild(link);
  esito.appendChild(testa(segno("assets/mappa/genera-indietro.svg", "flusso__segno--freccia"), nomeFlow, corpo));
  lista.appendChild(esito);

  /* ------------------------------------------------------------------------
     Linee: archi color-13 a sinistra della colonna dei nodi, da ogni voce
     scelta a quelle scelte della tappa successiva, fino alla freccia del
     FLOW. Si disegnano scorrendo
     ------------------------------------------------------------------------ */
  var principali = [];

  function centro(el, base) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2 - base.left, y: r.top + r.height / 2 - base.top };
  }

  // Arco da a a b (b più in basso): parte e arriva in orizzontale verso
  // sinistra, curva nel margine; più lontani i nodi, più ampio l'arco
  function arco(a, b, margine) {
    var largo = Math.min(margine, 12 + (b.y - a.y) * 0.25);
    return "M" + a.x + " " + a.y +
      " C" + (a.x - largo) + " " + a.y + " " + (b.x - largo) + " " + b.y + " " + b.x + " " + b.y;
  }

  function path(d, classe) {
    var p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    p.setAttribute("class", classe);
    svgLinee.appendChild(p);
    return p;
  }

  function centroY(t) {
    var r = t.querySelector(".flusso__testa > .flusso__segno").getBoundingClientRect();
    return r.top + r.height / 2;
  }

  // Nodi di una tappa (per il FLOW la freccia) e quelli scelti
  function nodiDi(t) {
    if (t.classList.contains("flusso__esito")) {
      var f = t.querySelector(".flusso__segno--freccia");
      return { tutti: [f], scelti: [f] };
    }
    var tutti = Array.prototype.slice.call(t.querySelectorAll(".flusso__voce > .flusso__nodo"));
    var scelti = Array.prototype.slice.call(t.querySelectorAll(".flusso__voce.is-scelta > .flusso__nodo"));
    return { tutti: tutti, scelti: scelti.length ? scelti : tutti.slice(0, 1) };
  }

  function disegna() {
    var base = schema.getBoundingClientRect();
    svgLinee.setAttribute("width", base.width);
    svgLinee.setAttribute("height", base.height);
    svgLinee.textContent = "";
    principali = [];
    var primoNodo = lista.querySelector(".flusso__nodo");
    var rNodo = primoNodo.getBoundingClientRect();
    var margine = Math.max(8, rNodo.left - base.left - 4);
    // Su mobile gli archi stanno nella striscia a sinistra della colonna dei
    // nodi (--flusso-archi): possono arrivare fino al bordo del contenuto
    // (la curva va a sinistra di 3/4 del margine), senza uscire dai margini
    if (parseFloat(getComputedStyle(lista).getPropertyValue("--flusso-archi")) > 0) {
      var bordo = base.left + parseFloat(getComputedStyle(schema).paddingLeft);
      margine = Math.max(8, (rNodo.left + rNodo.width / 2 - bordo - 2) / 0.75);
    }

    var tappe = Array.prototype.slice.call(lista.querySelectorAll(".flusso__tappa"));

    // Linea puntinata di ogni tappa: dal centro del suo segno al centro del
    // segno della tappa successiva, come in Figma; la prima comincia sopra
    // il cerchio vuoto, alta quanto un nodo
    var sopra = primoNodo.offsetHeight;
    tappe.forEach(function (t, i) {
      var dopo = tappe[i + 1];
      if (!dopo) return;
      var top = t.getBoundingClientRect().top;
      var inizio = centroY(t) - top - (i === 0 ? sopra : 0);
      t.style.setProperty("--linea-inizio", inizio + "px");
      t.style.setProperty("--linea-altezza", (centroY(dopo) - top - inizio) + "px");
    });

    tappe.forEach(function (t, i) {
      var dopo = tappe[i + 1];
      if (!dopo) return;
      var qui = nodiDi(t);
      var prossimi = nodiDi(dopo).scelti;
      // Più archi verso lo stesso nodo (es. Tipologia e forma → Periodo):
      // quello che parte più in alto resta all'esterno, gli altri hanno un
      // margine via via più stretto, così non si incrociano anche quando
      // il margine è poco (mobile)
      var n = qui.scelti.length;
      qui.scelti.forEach(function (nodo, j) {
        var a = centro(nodo, base);
        var scala = 1 - (j / n) * 0.5;
        prossimi.forEach(function (m) {
          var p = path(arco(a, centro(m, base), margine * scala), "flusso__linea flusso__linea--flow");
          var l = p.getTotalLength();
          p.style.strokeDasharray = l;
          principali.push({ p: p, l: l });
        });
      });
    });
    aggiornaScorrimento();
  }

  // Le linee arrivano fin dove è arrivato il 60% dell'altezza dello schermo
  var ridotto = window.matchMedia("(prefers-reduced-motion: reduce)");

  function aggiornaScorrimento() {
    if (!principali.length) return;
    // voci scelte: si colorano quando l'arco arriva al loro nodo
    var voci = lista.querySelectorAll(".flusso__voce.is-scelta");
    if (ridotto.matches) {
      principali.forEach(function (o) { o.p.style.strokeDashoffset = 0; });
      voci.forEach(function (v) { v.classList.add("is-raggiunta"); });
      return;
    }
    var r = schema.getBoundingClientRect();
    var punto = window.innerHeight * 0.6 - r.top;
    // in fondo alla pagina tutto disegnato (il FLOW può non arrivare al 60%)
    var root = document.documentElement;
    if (window.innerHeight + window.scrollY >= root.scrollHeight - 2) punto = Infinity;
    // per ogni arco il punto all'altezza raggiunta (la y cresce lungo l'arco)
    principali.forEach(function (o) {
      var basso = 0, alto = o.l;
      for (var k = 0; k < 20; k++) {
        var m = (basso + alto) / 2;
        if (o.p.getPointAtLength(m).y < punto) basso = m; else alto = m;
      }
      o.p.style.strokeDashoffset = o.l - basso;
    });
    voci.forEach(function (v) {
      var n = v.querySelector(".flusso__nodo").getBoundingClientRect();
      v.classList.toggle("is-raggiunta", n.top + n.height / 2 - r.top <= punto);
    });
  }

  window.addEventListener("scroll", aggiornaScorrimento, { passive: true });
  window.addEventListener("resize", disegna);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(disegna);
  requestAnimationFrame(disegna);
})();
