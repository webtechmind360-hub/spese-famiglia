/* ======================================================================
   SERVICE WORKER — Spese di Famiglia
   ----------------------------------------------------------------------
   Il Service Worker è uno script che gira in background e intercetta
   le richieste di rete fatte dalla pagina. Noi lo usiamo per:
   - salvare in cache i file dell'app al primo caricamento
   - servirli dalla cache quando il dispositivo è offline
   Così l'app funziona anche senza internet (dopo averla aperta una volta).

   Quando modifichi i file dell'app (HTML/CSS/JS) incrementa la VERSIONE:
   questo farà scaricare la nuova versione alla prossima apertura.
   ====================================================================== */

const VERSIONE = "spese-famiglia-v1";

// File dell'"app shell" che mettiamo in cache all'installazione
const APP_SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./manifest.json",
  "./icons/favicon-64.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png"
];


/* ---------------- INSTALL ---------------- */
// Scarichiamo e mettiamo in cache i file dell'app shell
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSIONE).then((cache) => cache.addAll(APP_SHELL))
  );
  // Forziamo l'attivazione immediata del nuovo SW
  self.skipWaiting();
});


/* ---------------- ACTIVATE ---------------- */
// Quando arriva una nuova versione, cancelliamo le cache vecchie
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((chiavi) =>
      Promise.all(
        chiavi
          .filter((k) => k !== VERSIONE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});


/* ---------------- FETCH ---------------- */
// Strategia:
// - per la navigazione (apertura pagina): network-first, cache come fallback
// - per gli altri file (CSS, JS, immagini): cache-first, network come fallback
self.addEventListener("fetch", (event) => {
  const req = event.request;

  // Gestiamo solo le richieste GET
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Richieste di navigazione (apertura pagina HTML)
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((ris) => {
          const copia = ris.clone();
          caches.open(VERSIONE).then((c) => c.put(req, copia));
          return ris;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  // Strategia cache-first per tutto il resto (file app + font + Lucide)
  event.respondWith(
    caches.match(req).then((inCache) => {
      if (inCache) return inCache;

      return fetch(req)
        .then((ris) => {
          // Metti in cache solo le risposte valide
          if (ris && ris.status === 200) {
            const copia = ris.clone();
            caches.open(VERSIONE).then((c) => c.put(req, copia));
          }
          return ris;
        })
        .catch(() => {
          // Se siamo offline e non c'è in cache, restituiamo una risposta vuota
          // (per es. per le icone Lucide mancanti, non è critico)
          return new Response("", { status: 408, statusText: "Offline" });
        });
    })
  );
});
