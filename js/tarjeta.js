/* Claws Bby · Mi tarjeta: ingreso, tarjeta de sellos con QR y avisos. */
import { conectar, estaConfigurada, pushConfigurado, config, TOTAL_SELLOS, diasDesde, fechaLinda, mensajeError } from "./nube.js";
import { dibujarManos } from "./manos.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const vistas = ["cargando", "config", "ingreso", "tarjeta"];
const mostrar = (nombre) => vistas.forEach((v) => { $(`#vista-${v}`).hidden = v !== nombre; });

const tostada = (texto) => {
    const t = $("#tostada");
    t.textContent = texto;
    t.classList.remove("visible");
    void t.offsetWidth;
    t.classList.add("visible");
    clearTimeout(tostada.timer);
    tostada.timer = setTimeout(() => t.classList.remove("visible"), 3600);
};

/* ---------- Tarjeta ---------- */
let sellosPrevios = null;

const pintarTarjeta = (ficha) => {
    const sellos = Math.min(ficha.sellos || 0, TOTAL_SELLOS);
    const faltan = TOTAL_SELLOS - sellos;
    const nueva = sellosPrevios !== null && sellos > sellosPrevios ? sellos - 1 : -1;

    $("#nombre-clienta").textContent = (ficha.nombre || "linda").split(" ")[0];
    $("#sellos-num").textContent = sellos;
    $("#sellos-total").textContent = TOTAL_SELLOS;
    dibujarManos($("#manos"), sellos, TOTAL_SELLOS, { nueva });

    const completa = faltan <= 0;
    $("#tarjeta-sellos").classList.toggle("completa", completa);
    $("#estado-tarjeta").innerHTML = completa
        ? `¡Completaste las dos manos! Tu próxima sesión tiene <strong>${config.premio || "50% de descuento"}</strong>. Mostrale tu QR a Evi para usarlo.`
        : sellos === 0
            ? "Tu tarjeta está en blanco. En tu próximo turno mostrá el QR y se pinta la primera uña."
            : `Te ${faltan === 1 ? "falta 1 uña" : `faltan ${faltan} uñas`} para tu 50% off.`;
    $("#ts-premio").innerHTML = completa
        ? "Premio listo: <strong>50% off</strong> en tu próxima sesión"
        : `La uña ${TOTAL_SELLOS} es tu <strong>50% off</strong>`;

    const dias = diasDesde(ficha.ultimaVisita);
    $("#ultima-visita").textContent = dias === null
        ? "Todavía no tenés sellos."
        : `${fechaLinda(ficha.ultimaVisita)} · ${dias === 0 ? "hoy" : dias === 1 ? "hace 1 día" : `hace ${dias} días`}`;

    if (nueva >= 0) {
        girar(false);
        tostada(sellos >= TOTAL_SELLOS ? "¡Tarjeta completa! Ganaste tu 50% off 💅" : "¡Se pintó una uña nueva! 💅");
        navigator.vibrate?.(60);
    } else if (sellosPrevios !== null && sellos < sellosPrevios) {
        tostada("Usaste tu premio. ¡Arrancamos una tarjeta nueva!");
    }
    sellosPrevios = sellos;
};

const pintarQR = (uid) => {
    const texto = `clawsbby:${uid}`;
    const qr = window.qrcode(0, "M");
    qr.addData(texto);
    qr.make();
    $("#qr").innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true, alt: "Tu código QR de Claws Bby" });
    $("#qr-codigo").textContent = `Código ${uid.slice(0, 6).toUpperCase()}`;
};

/* ---------- Girar la tarjeta (frente ↔ QR) ---------- */
const boton = $("#girar");
const girar = (aQR) => {
    $("#tarjeta-sellos").classList.toggle("girada", aQR);
    boton.setAttribute("aria-pressed", String(aQR));
    $("span", boton).textContent = aQR ? "Ver mis uñas" : "Mostrar mi QR";
    $("i", boton).className = aQR ? "fa-regular fa-hand" : "fa-solid fa-qrcode";
    $("#ts-frente").setAttribute("aria-hidden", String(aQR));
    $("#ts-dorso").setAttribute("aria-hidden", String(!aQR));
};
boton.addEventListener("click", () => girar(!$("#tarjeta-sellos").classList.contains("girada")));
$("#tarjeta-sellos").addEventListener("click", () => girar(!$("#tarjeta-sellos").classList.contains("girada")));

/* ---------- Avisos (push) ---------- */
const base64AUint8 = (b64) => {
    const relleno = "=".repeat((4 - (b64.length % 4)) % 4);
    const crudo = atob((b64 + relleno).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(crudo, (c) => c.charCodeAt(0));
};

let uidActual = null;

const prepararAvisos = (nube) => {
    const btn = $("#avisos-boton");
    const texto = $("#avisos-texto");
    const soporta = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    const enIOSsinInstalar = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone;

    const estado = async () => {
        if (!soporta) {
            btn.hidden = true;
            texto.textContent = enIOSsinInstalar
                ? "En iPhone, primero instalá la app (Agregar a inicio) y abrila desde ahí para activar los avisos."
                : "Este navegador no permite avisos. Probá desde Chrome en el celu.";
            return;
        }
        if (!pushConfigurado()) { btn.hidden = true; texto.textContent = "Los avisos se activan muy pronto."; return; }
        if (Notification.permission === "denied") {
            btn.hidden = true;
            texto.textContent = "Bloqueaste los avisos. Podés habilitarlos desde los permisos del sitio en tu navegador.";
            return;
        }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        btn.hidden = false;
        btn.textContent = sub ? "Desactivar" : "Activar";
        btn.dataset.activo = sub ? "1" : "";
        texto.textContent = sub
            ? "Activados. Te aviso a los 20 y a los 25 días de tu último turno."
            : "Te aviso a los 20 y a los 25 días de tu último turno.";
    };

    btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
            const reg = await navigator.serviceWorker.ready;
            const actual = await reg.pushManager.getSubscription();
            if (actual) {
                await nube.borrarSuscripcion(uidActual, actual.endpoint).catch(() => null);
                await actual.unsubscribe();
                tostada("Listo, no te mando más avisos.");
            } else {
                const permiso = await Notification.requestPermission();
                if (permiso !== "granted") { tostada("Sin permiso no puedo avisarte."); return; }
                const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64AUint8(config.vapidPublica) });
                await nube.guardarSuscripcion(uidActual, sub);
                tostada("¡Avisos activados! 🔔");
            }
        } catch (err) {
            tostada(mensajeError(err));
        } finally {
            btn.disabled = false;
            estado();
        }
    });

    estado();
};

/* ---------- Ingreso ---------- */
const prepararIngreso = (nube) => {
    const pestanas = { ingresar: $("#tab-ingresar"), registrar: $("#tab-registrar") };
    const forms = { ingresar: $("#form-ingresar"), registrar: $("#form-registrar") };

    const elegir = (cual) => {
        Object.keys(forms).forEach((k) => {
            forms[k].hidden = k !== cual;
            pestanas[k].setAttribute("aria-selected", String(k === cual));
        });
    };
    pestanas.ingresar.addEventListener("click", () => elegir("ingresar"));
    pestanas.registrar.addEventListener("click", () => elegir("registrar"));

    const enviar = (form, accion) => form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const error = $(".form-error", form);
        const b = $("button[type=submit]", form);
        error.textContent = "";
        if (!form.checkValidity()) {
            const malo = $(":invalid", form);
            error.textContent = malo.validity.valueMissing ? `Completá ${malo.labels[0].textContent.replace(/\(.*\)/, "").trim().toLowerCase()}.` : malo.validationMessage;
            malo.focus();
            return;
        }
        b.disabled = true;
        try { await accion(Object.fromEntries(new FormData(form))); }
        catch (err) { error.textContent = mensajeError(err); }
        finally { b.disabled = false; }
    });

    enviar(forms.ingresar, ({ email, clave }) => nube.ingresar(email, clave));
    enviar(forms.registrar, (d) => nube.registrar(d));

    $("#con-google").addEventListener("click", async () => {
        try { await nube.ingresarConGoogle(); }
        catch (err) { $(".form-error", forms.ingresar.hidden ? forms.registrar : forms.ingresar).textContent = mensajeError(err); }
    });

    $("#olvide").addEventListener("click", async () => {
        const email = $("#ing-email").value;
        const error = $(".form-error", forms.ingresar);
        if (!email) { error.textContent = "Escribí tu email arriba y tocá de nuevo acá."; $("#ing-email").focus(); return; }
        try { await nube.recuperarClave(email); tostada("Te mandé un email para crear una contraseña nueva."); }
        catch (err) { error.textContent = mensajeError(err); }
    });
};

/* ---------- Arranque ---------- */
const muestra = $("#manos-muestra");
if (muestra) dibujarManos(muestra, 6, TOTAL_SELLOS);

const parametros = new URLSearchParams(location.search);

if (parametros.has("demo")) {
    // Vista de prueba sin base de datos (sirve para ver el diseño)
    const n = Math.max(0, Math.min(TOTAL_SELLOS, Number(parametros.get("demo")) || 0));
    $("#aviso-demo").hidden = false;
    pintarQR("demo-clienta");
    pintarTarjeta({ nombre: "Clienta", sellos: n, ultimaVisita: n ? Date.now() - 12 * 86400000 : null });
    $("#avisos-boton").addEventListener("click", () => tostada("En la vista de prueba los avisos no se activan."));
    $("#salir").hidden = true;
    mostrar("tarjeta");
} else if (!estaConfigurada()) {
    mostrar("config");
} else {
    conectar().then((nube) => {
        prepararIngreso(nube);
        let cortarFicha = null;
        let avisosListos = false;

        $("#salir").addEventListener("click", () => nube.salir());

        nube.escucharSesion(async (user) => {
            cortarFicha?.();
            cortarFicha = null;
            sellosPrevios = null;
            if (!user) { mostrar("ingreso"); return; }

            mostrar("cargando");
            try {
                await nube.asegurarFicha(user);
            } catch (err) {
                mostrar("ingreso");
                $(".form-error").textContent = mensajeError(err);
                return;
            }
            uidActual = user.uid;
            pintarQR(user.uid);
            cortarFicha = nube.escucharFicha(user.uid, (ficha) => {
                if (ficha) pintarTarjeta(ficha);
                mostrar("tarjeta");
            }, (err) => tostada(mensajeError(err)));

            if (!avisosListos) { prepararAvisos(nube); avisosListos = true; }
            $("#panel-admin").hidden = !(await nube.esAdmin(user.uid));
        });
    }).catch((err) => {
        mostrar("config");
        $("#vista-config p").textContent = mensajeError(err);
    });
}

$$("[data-instalar-ios]").forEach((el) => {
    const otra = el.parentElement.querySelector(".solo-sin-ios");
    new MutationObserver(() => { if (otra) otra.hidden = !el.hidden; }).observe(el, { attributes: true });
});
