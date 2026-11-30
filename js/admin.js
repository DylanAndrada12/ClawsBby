/* Claws Bby · Modo Evi: escanear el QR de la clienta y pintar el próximo sello. */
import { conectar, estaConfigurada, TOTAL_SELLOS, diasDesde, fechaLinda, mensajeError } from "./nube.js";
import { dibujarManos } from "./manos.js";

const $ = (s, r = document) => r.querySelector(s);

const vistas = ["cargando", "bloqueo", "panel"];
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

const bloquear = (titulo, texto) => {
    $("#bloqueo-titulo").textContent = titulo;
    $("#bloqueo-texto").textContent = texto;
    mostrar("bloqueo");
};

const hace = (dias) => (dias === 0 ? "hoy" : dias === 1 ? "hace 1 día" : `hace ${dias} días`);
/* ---------- Aviso por WhatsApp (llega aunque no tenga la app) ---------- */
const MENSAJE_20 = (n) => `¡Hola ${n}! 💅 Pasaron 20 días desde tu último turno en Claws Bby y ya se debe notar el crecimiento. Cuando quieras, avisame y te reservo un turno ♡`;
const MENSAJE_25 = (n) => `¡Hola ${n}! ⏰ Ya van 25 días desde tu último turno: el crecimiento se nota y el esmalte puede empezar a levantarse. ¿Te reservo un turno esta semana para cuidar tu diseño? ♡`;
const MENSAJE_GENERAL = (n) => `¡Hola ${n}! Te escribo de Claws Bby 💅`;

/** Pasa el teléfono a formato internacional de Argentina (549 + área + número). */
const telefonoWhatsApp = (tel) => {
    let d = String(tel || "").replace(/\D/g, "");
    if (!d) return "";
    if (d.startsWith("54")) d = d.slice(2);
    if (d.startsWith("9")) d = d.slice(1);
    if (d.startsWith("0")) d = d.slice(1);
    if (d.length === 10 && d.startsWith("15")) d = `11${d.slice(2)}`; // "15 xxxx xxxx" sin característica: se asume AMBA
    d = d.replace(/^(\d{2,4}?)15(\d{6,8})$/, (m, area, num) => (area.length + num.length === 10 ? area + num : m));
    return d.length >= 8 ? `549${d}` : "";
};

const linkWhatsApp = (c) => {
    const tel = telefonoWhatsApp(c.telefono);
    if (!tel) return "";
    const nombre = (c.nombre || "").split(" ")[0] || "linda";
    const dias = diasDesde(c.ultimaVisita);
    const texto = dias >= 25 ? MENSAJE_25(nombre) : dias >= 20 ? MENSAJE_20(nombre) : MENSAJE_GENERAL(nombre);
    return `https://wa.me/${tel}?text=${encodeURIComponent(texto)}`;
};

const HORAS_MINIMAS = 6; // si se escanea de nuevo antes de esto, avisa antes de sumar

const iniciarPanel = (nube) => {
    let clientas = [];
    let actual = null;

    /* ---------- Resultado del escaneo ---------- */
    const pintarResultado = (c) => {
        actual = c;
        const sellos = Math.min(c.sellos || 0, TOTAL_SELLOS);
        const dias = diasDesde(c.ultimaVisita);
        $("#res-nombre").textContent = c.nombre || "Clienta";
        $("#res-dato").textContent = `${sellos} de ${TOTAL_SELLOS} uñas · ${dias === null ? "primera visita" : `último turno ${hace(dias)}`}`;
        dibujarManos($("#res-manos"), sellos, TOTAL_SELLOS);

        const alerta = $("#res-alerta");
        const horas = c.ultimaVisita ? (Date.now() - c.ultimaVisita.toMillis()) / 3600000 : Infinity;
        alerta.hidden = true;
        const accion = $("#res-accion");
        accion.disabled = false;
        if (sellos >= TOTAL_SELLOS) {
            accion.textContent = "Canjear 50% off";
            accion.dataset.tipo = "canje";
        } else {
            accion.textContent = `Pintar la uña ${sellos + 1}`;
            accion.dataset.tipo = "sello";
            if (horas < HORAS_MINIMAS) {
                alerta.hidden = false;
                alerta.textContent = `Ojo: ya le sumaste un sello ${horas < 1 ? "hace menos de una hora" : `hace ${Math.floor(horas)} h`}. ¿Seguro que es otra visita?`;
                accion.textContent = `Sí, pintar igual la uña ${sellos + 1}`;
            }
        }
        const wa = $("#res-whatsapp");
        const link = linkWhatsApp(c);
        wa.hidden = !link;
        if (link) {
            wa.href = link;
            $("span", wa).textContent = dias >= 25 ? "Avisar por WhatsApp (25 días)" : dias >= 20 ? "Avisar por WhatsApp (20 días)" : "Escribirle por WhatsApp";
        }
        $("#resultado").hidden = false;
        $("#resultado").scrollIntoView({ behavior: "smooth", block: "nearest" });
    };

    const abrirClienta = async (uid) => {
        try {
            const c = await nube.leerClienta(uid);
            if (!c) { tostada(mensajeError({ message: "no-existe" })); return; }
            pintarResultado(c);
        } catch (err) { tostada(mensajeError(err)); }
    };

    $("#res-cerrar").addEventListener("click", () => { $("#resultado").hidden = true; actual = null; });

    $("#res-accion").addEventListener("click", async (e) => {
        if (!actual) return;
        const b = e.currentTarget;
        b.disabled = true;
        try {
            if (b.dataset.tipo === "canje") {
                await nube.canjearPremio(actual.id);
                tostada(`Premio canjeado para ${actual.nombre}. ¡Tarjeta nueva!`);
            } else {
                const n = await nube.sumarSello(actual.id);
                tostada(n >= TOTAL_SELLOS ? `¡${actual.nombre} completó la tarjeta! 🎉` : `Uña ${n} pintada para ${actual.nombre} 💅`);
            }
            navigator.vibrate?.(60);
            await abrirClienta(actual.id);
            cargarLista();
        } catch (err) {
            tostada(mensajeError(err));
            b.disabled = false;
        }
    });

    /* ---------- Cámara ---------- */
    let lector = null;
    let prendida = false;
    const botonCamara = $("#camara");

    const apagar = async () => {
        if (lector && prendida) await lector.stop().catch(() => null);
        prendida = false;
        $("#lector-marco").classList.remove("activo");
        $("span", botonCamara).textContent = "Escanear QR";
    };

    const leido = async (texto) => {
        const m = /^clawsbby:([A-Za-z0-9_-]{6,128})$/.exec(texto.trim());
        if (!m) { tostada("Ese QR no es de una tarjeta Claws Bby."); return; }
        await apagar();
        navigator.vibrate?.(40);
        abrirClienta(m[1]);
    };

    botonCamara.addEventListener("click", async () => {
        if (prendida) { apagar(); return; }
        if (!window.Html5Qrcode) { tostada("No se pudo cargar el lector de QR."); return; }
        try {
            lector ??= new window.Html5Qrcode("lector", { formatsToSupport: [window.Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
            $("#lector-marco").classList.add("activo");
            await lector.start(
                { facingMode: "environment" },
                { fps: 10, qrbox: (w, h) => { const l = Math.floor(Math.min(w, h) * 0.72); return { width: l, height: l }; } },
                leido,
                () => {}
            );
            prendida = true;
            $("span", botonCamara).textContent = "Apagar cámara";
        } catch (_) {
            $("#lector-marco").classList.remove("activo");
            tostada("No pude abrir la cámara. Revisá el permiso o elegí la clienta de la lista.");
        }
    });

    /* ---------- Lista de clientas ---------- */
    const pintarLista = () => {
        const q = $("#buscar").value.trim().toLowerCase();
        const ul = $("#clientas");
        ul.textContent = "";
        const filtradas = clientas
            .filter((c) => !q || `${c.nombre} ${c.email} ${c.telefono}`.toLowerCase().includes(q))
            .sort((a, b) => (diasDesde(b.ultimaVisita) ?? -1) - (diasDesde(a.ultimaVisita) ?? -1));

        if (!filtradas.length) {
            const li = document.createElement("li");
            li.className = "clientas-vacio";
            li.textContent = clientas.length ? "No encontré a nadie con ese nombre." : "Todavía no hay clientas. Cuando creen su cuenta en “Mi tarjeta” van a aparecer acá.";
            ul.appendChild(li);
            return;
        }

        filtradas.forEach((c) => {
            const dias = diasDesde(c.ultimaVisita);
            const li = document.createElement("li");
            const b = document.createElement("button");
            b.type = "button";
            b.className = "clienta";
            const chip = dias === null ? "" : dias >= 25 ? "chip-25" : dias >= 20 ? "chip-20" : "";
            b.innerHTML = `
                <span class="clienta-nombre"></span>
                <span class="clienta-dato"></span>
                <span class="clienta-sellos"><b>${Math.min(c.sellos || 0, TOTAL_SELLOS)}</b>/${TOTAL_SELLOS}</span>
                ${chip ? `<span class="chip ${chip}">${dias} días</span>` : ""}`;
            b.querySelector(".clienta-nombre").textContent = c.nombre || "Sin nombre";
            b.querySelector(".clienta-dato").textContent = dias === null ? "Sin visitas todavía" : `Último turno: ${fechaLinda(c.ultimaVisita)} (${hace(dias)})`;
            b.addEventListener("click", () => pintarResultado(c));
            li.appendChild(b);
            ul.appendChild(li);
        });
    };

    const cargarLista = async () => {
        try { clientas = await nube.listarClientas(); pintarLista(); }
        catch (err) { tostada(mensajeError(err)); }
    };

    $("#buscar").addEventListener("input", pintarLista);
    $("#refrescar").addEventListener("click", cargarLista);
    document.addEventListener("visibilitychange", () => { if (document.hidden) apagar(); });

    cargarLista();
};

/* ---------- Arranque ---------- */
if (!estaConfigurada()) {
    bloquear("Falta conectar la base de datos", "Seguí los pasos de CONFIGURAR-APP.md para activar la tarjeta de sellos.");
} else {
    conectar().then((nube) => {
        let iniciado = false;
        nube.escucharSesion(async (user) => {
            if (!user) { bloquear("Ingresá con tu cuenta", "Esta pantalla es solo para Evi. Ingresá con la cuenta administradora desde “Mi tarjeta” y volvé."); return; }
            mostrar("cargando");
            if (!(await nube.esAdmin(user.uid))) {
                bloquear("Esta cuenta no es administradora", "Si sos Evi, agregá tu usuario en la colección “admins” de Firestore (ver CONFIGURAR-APP.md).");
                return;
            }
            mostrar("panel");
            if (!iniciado) { iniciado = true; iniciarPanel(nube); }
        });
    }).catch((err) => bloquear("No se pudo conectar", mensajeError(err)));
}
