/* Claws Bby · PWA: registra el service worker y maneja el botón "Instalar app".
   Cualquier botón con [data-instalar] aparece solo cuando se puede instalar. */
(() => {
    "use strict";

    if ("serviceWorker" in navigator && location.protocol !== "file:") {
        window.addEventListener("load", () => {
            navigator.serviceWorker.register("sw.js").catch(() => { /* sin SW: la página funciona igual */ });
        });
    }

    const instalada = () =>
        window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    let aviso = null;
    const botones = () => document.querySelectorAll("[data-instalar]");
    const ayudasIOS = () => document.querySelectorAll("[data-instalar-ios]");

    const refrescar = () => {
        const yaEsta = instalada();
        botones().forEach((b) => { b.hidden = yaEsta || !aviso; });
        ayudasIOS().forEach((el) => { el.hidden = yaEsta || !esIOS; });
        document.documentElement.classList.toggle("app-instalada", yaEsta);
    };

    window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        aviso = e;
        refrescar();
    });

    window.addEventListener("appinstalled", () => { aviso = null; refrescar(); });

    document.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-instalar]");
        if (!b || !aviso) return;
        aviso.prompt();
        await aviso.userChoice.catch(() => null);
        aviso = null;
        refrescar();
    });

    document.addEventListener("DOMContentLoaded", refrescar);
    if (document.readyState !== "loading") refrescar();
})();
