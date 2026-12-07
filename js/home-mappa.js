/* ==========================================================================
   Homepage — mappa Mapbox di sfondo (prova)
   Al posto dell'immagine assets/img/Mappa.jpg: la mappa con lo stile del
   progetto (js/mapbox-config.js), inquadrata sempre sull'Emilia-Romagna
   (fitBounds, ricalcolato quando cambia la misura dello schermo).
   Non interattiva (interactive: false, pointer-events: none in
   css/home.css), senza pulsanti, logo e attribuzione (nascosti in CSS) e
   senza i nomi dei luoghi (gruppo "Place labels" dello stile).
   L'immagine resta sotto finché la mappa non ha finito di disegnarsi: se
   Mapbox non si carica (o in locale, dove i tasselli danno 403) si vede
   l'immagine.
   ========================================================================== */

(function () {
  "use strict";

  var box = document.querySelector(".home__map");
  var CONFIG = window.HF_MAPBOX || {};
  if (!box || !window.mapboxgl || !CONFIG.token) return;

  // Emilia-Romagna: [ovest, sud], [est, nord]
  var REGIONE = [[9.19, 43.73], [12.76, 45.14]];

  var container = document.createElement("div");
  container.className = "home__mapbox";
  box.appendChild(container);

  mapboxgl.accessToken = CONFIG.token;

  // Margini intorno alla regione: in alto lascia spazio a logo e
  // descrizione, ai lati un po' d'aria (in proporzione allo schermo)
  function margini() {
    var w = container.clientWidth, h = container.clientHeight;
    return {
      top: Math.round(h * 0.28),
      bottom: Math.round(h * 0.08),
      left: Math.round(w * 0.06),
      right: Math.round(w * 0.06)
    };
  }

  var map;
  try {
    map = new mapboxgl.Map({
      container: container,
      style: CONFIG.style || "mapbox://styles/mapbox/light-v11",
      bounds: REGIONE,
      fitBoundsOptions: { padding: margini() },
      interactive: false,
      attributionControl: false,
      language: "it",
      fadeDuration: 0
    });
  } catch (e) {
    return;   // WebGL non disponibile: resta l'immagine
  }

  // Spegne i livelli dei gruppi di Mapbox Studio il cui nome comincia così
  // (le etichette dei centri abitati: settlement-major/minor-label)
  var GRUPPI_SPENTI = ["Place labels"];

  map.on("style.load", function () {
    var stile = map.getStyle() || {};
    var gruppi = (stile.metadata || {})["mapbox:groups"] || {};
    (stile.layers || []).forEach(function (l) {
      var g = gruppi[(l.metadata || {})["mapbox:group"]];
      var spento = g && GRUPPI_SPENTI.some(function (n) { return (g.name || "").indexOf(n) === 0; });
      if (spento) map.setLayoutProperty(l.id, "visibility", "none");
    });
  });

  // Desktop (da L): un po' più vicino alla regione
  var desktop = window.matchMedia("(min-width: 992px)");
  var ZOOM_DESKTOP = 0.2;   // livelli di zoom in più

  function inquadra() {
    map.resize();
    map.fitBounds(REGIONE, { padding: margini(), animate: false });
    if (desktop.matches) map.setZoom(map.getZoom() + ZOOM_DESKTOP);
  }

  inquadra();

  var attesa = null;
  window.addEventListener("resize", function () {
    clearTimeout(attesa);
    attesa = setTimeout(inquadra, 100);
  });

  // Mappa pronta (stile e tasselli disegnati): sostituisce l'immagine
  map.once("idle", function () {
    box.classList.add("home__map--mapbox");
  });
})();
