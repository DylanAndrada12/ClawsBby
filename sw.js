/* Claws Bby · Service worker
   - Guarda la app para que abra rápido y sin conexión.
   - Muestra los recordatorios (push) de los 20 y 25 días.
   Cuando cambies archivos del sitio, subí el número de VERSION. */
const VERSION = "claws-v1";
const CACHE = `${VERSION}-app`;
const CACHE_EXTERNO = `${VERSION}-externo`;

const ARCHIVOS = [
    "./",
    "index.html",
    "trabajos.html",
    "servicios.html",
    "sobre-mi.html",
    "contacto.html",
    "registrar-turno.html",
    "mi-tarjeta.html",
    "admin.html",
    "offline.html",
    "manifest.webmanifest",
    "styles/claws.css",
    "styles/app.css",
    "js/comun.js",
    "js/inicio.js",
    "js/trabajos.js",
    "js/turno.js",
    "js/mapa.js",
    "js/pwa.js",
    "js/config.js",
    "js/nube.js",
    "js/tarjeta.js",
    "js/admin.js",
    "js/manos.js",
    "js/vendor/qrcode.js",
    "js/vendor/html5-qrcode.min.js",
    "imagenes/logoclaws.png",
    "imagenes/app/icono-192.png",
    "imagenes/app/icono-512.png",
];

// Servidores de fuentes e íconos: se guardan a medida que se usan
const EXTERNOS = ["fonts.googleapis.com", "fonts.gstatic.com", "cdnjs.cloudflare.com", "www.gstatic.com"];

self.addEventListener("install", (e) => {
    e.waitUntil(
        caches.open(CACHE)
            .then((c) => Promise.allSettled(ARCHIVOS.map((a) => c.add(new Request(a, { cache: "reload" })))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (e) => {
    e.waitUntil(
        caches.keys()
            .then((claves) => Promise.all(claves.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (e) => {
    const req = e.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);

    // Páginas: primero la red (para ver siempre lo último), si no hay conexión la copia guardada
    if (req.mode === "navigate") {
        e.respondWith(
            fetch(req)
                .then((res) => {
                    const copia = res.clone();
                    caches.open(CACHE).then((c) => c.put(req, copia));
                    return res;
                })
                .catch(async () => (await caches.match(req, { ignoreSearch: true })) || caches.match("offline.html"))
        );
        return;
    }

    // Archivos del sitio: la copia guardada al toque y se actualiza por detrás
    if (url.origin === self.location.origin) {
        e.respondWith(
            caches.open(CACHE).then(async (c) => {
                const guardado = await c.match(req, { ignoreSearch: true });
                const red = fetch(req).then((res) => {
                    if (res.ok) c.put(req, res.clone());
                    return res;
                }).catch(() => guardado);
                return guardado || red;
            })
        );
        return;
    }

    // Fuentes, íconos y librerías externas (nunca la base de datos)
    if (EXTERNOS.includes(url.hostname)) {
        e.respondWith(
            caches.open(CACHE_EXTERNO).then(async (c) => {
                const guardado = await c.match(req);
                if (guardado) return guardado;
                const res = await fetch(req);
                if (res.ok || res.type === "opaque") c.put(req, res.clone());
                return res;
            })
        );
    }
});

/* ---------- Recordatorios ---------- */
self.addEventListener("push", (e) => {
    let datos = {};
    try { datos = e.data ? e.data.json() : {}; } catch (_) { datos = { cuerpo: e.data && e.data.text() }; }

    const titulo = datos.titulo || "Claws Bby";
    e.waitUntil(
        self.registration.showNotification(titulo, {
            body: datos.cuerpo || "Es hora de volver a hacerte las uñas ♡",
            icon: "imagenes/app/icono-192.png",
            badge: "imagenes/app/insignia-96.png",
            tag: datos.etiqueta || "claws-recordatorio",
            renotify: true,
            requireInteraction: datos.urgente === true,
            vibrate: datos.urgente ? [120, 60, 120, 60, 240] : [80],
            data: { url: datos.url || "registrar-turno.html" },
        })
    );
});

self.addEventListener("notificationclick", (e) => {
    e.notification.close();
    const destino = new URL(e.notification.data?.url || "registrar-turno.html", self.registration.scope).href;
    e.waitUntil(
        self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
            for (const v of ventanas) {
                if (v.url.startsWith(self.registration.scope) && "focus" in v) {
                    v.navigate(destino);
                    return v.focus();
                }
            }
            return self.clients.openWindow(destino);
        })
    );
});
