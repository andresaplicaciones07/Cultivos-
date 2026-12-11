// Service Worker — Control de Cultivos
// Subir CACHE_NAME en cada actualización (y subir SIEMPRE este archivo).
const CACHE_NAME = "cultivos-v8";
const PREFIJO = "cultivos-";
const APP_SHELL = [
  "./",
  "./index.html",
  "./app.jsx",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-512-maskable.png",
  "./apple-touch-icon.png",
  // Librerías externas: URL idéntica a la de index.html
  "https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.production.min.js",
  "https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.production.min.js",
  "https://cdn.jsdelivr.net/npm/@babel/standalone@7.26.4/babel.min.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cada archivo se guarda por separado; si alguno falla, se avisa cuál y la instalación FALLA
    // (así nunca queda una caché a medias; la versión anterior sigue funcionando).
    const resultados = await Promise.allSettled(APP_SHELL.map(async (u) => {
      const r = await fetch(u);
      if (!r || !r.ok) throw new Error("no se pudo guardar " + u);
      await cache.put(u, r);
    }));
    const fallos = resultados.filter((x) => x.status === "rejected");
    if (fallos.length > 0) {
      await caches.delete(CACHE_NAME);
      throw new Error("Caché incompleta (" + fallos.length + " archivos): " +
        fallos.map((x) => x.reason && x.reason.message).join(" | "));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const claves = await caches.keys();
    await Promise.all(claves
      .filter((k) => k.startsWith(PREFIJO) && k !== CACHE_NAME)
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.pathname.endsWith("/sw.js")) return; // sw.js siempre directo a la red
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const guardado = await cache.match(req, { ignoreSearch: true });
    const red = fetch(req).then((r) => {
      if (r && r.ok) cache.put(req, r.clone());
      return r;
    }).catch(() => null);
    if (guardado) { event.waitUntil(red); return guardado; }
    return (await red) || new Response("Sin conexión", { status: 503 });
  })());
});
