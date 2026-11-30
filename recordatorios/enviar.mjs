/* Claws Bby · Recordatorios para volver
   Lo corre GitHub Actions todos los días (.github/workflows/recordatorios.yml).
   - A los 20 días del último sello: aviso tranqui.
   - A los 25 días: aviso urgente.
   Cada vez que Evi escanea el QR, la app pone aviso20/aviso25 en false y el reloj arranca de nuevo.

   Variables (secrets de GitHub):
     FIREBASE_SERVICE_ACCOUNT  JSON completo de la cuenta de servicio de Firebase
     VAPID_PUBLICA / VAPID_PRIVADA  claves de notificaciones
     VAPID_CONTACTO            ej. mailto:tuemail@gmail.com
     PRUEBA_UID (opcional)     manda un aviso de prueba solo a esa clienta y no toca nada más */
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import webpush from "web-push";

const DIA = 86400000;

const MENSAJES = {
    20: {
        titulo: "¿Ya se nota el crecimiento? 💅",
        cuerpo: "Pasaron 20 días desde tu último turno. Cuando quieras, reservá y las dejamos divinas de nuevo.",
        etiqueta: "claws-20",
        urgente: false,
    },
    25: {
        titulo: "¡Tus uñas piden turno ya! ⏰",
        cuerpo: "Van 25 días: el crecimiento se nota y el esmalte puede empezar a levantarse. Reservá hoy y cuidá tu diseño.",
        etiqueta: "claws-25",
        urgente: true,
    },
};

const falta = ["FIREBASE_SERVICE_ACCOUNT", "VAPID_PUBLICA", "VAPID_PRIVADA"].filter((k) => !process.env[k]);
if (falta.length) {
    console.error(`Faltan estos secrets en GitHub: ${falta.join(", ")}. Ver CONFIGURAR-APP.md.`);
    process.exit(1);
}

initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
webpush.setVapidDetails(process.env.VAPID_CONTACTO || "mailto:admin@example.com", process.env.VAPID_PUBLICA, process.env.VAPID_PRIVADA);

/** Manda un aviso a todos los dispositivos de una clienta. Devuelve cuántos llegaron. */
const enviarA = async (clientaRef, mensaje) => {
    const subs = await clientaRef.collection("suscripciones").get();
    let ok = 0;
    for (const s of subs.docs) {
        const { endpoint, keys } = s.data();
        try {
            await webpush.sendNotification({ endpoint, keys }, JSON.stringify({ ...mensaje, url: "registrar-turno.html" }), { TTL: 60 * 60 * 24, urgency: mensaje.urgente ? "high" : "normal" });
            ok++;
        } catch (err) {
            if (err.statusCode === 404 || err.statusCode === 410) {
                await s.ref.delete(); // el dispositivo ya no existe o desactivó los avisos
            } else {
                console.warn(`  · no se pudo enviar a un dispositivo (${err.statusCode || err.message})`);
            }
        }
    }
    return ok;
};

const prueba = process.env.PRUEBA_UID?.trim();
if (prueba) {
    const ref = db.collection("clientas").doc(prueba);
    if (!(await ref.get()).exists) { console.error(`No existe la clienta ${prueba}`); process.exit(1); }
    const n = await enviarA(ref, { ...MENSAJES[20], titulo: "Aviso de prueba 💅", etiqueta: "claws-prueba" });
    console.log(`Prueba enviada a ${n} dispositivo(s).`);
    process.exit(0);
}

const ahora = Date.now();
const clientas = await db.collection("clientas").get();
let enviados = 0;

for (const doc of clientas.docs) {
    const c = doc.data();
    if (!c.ultimaVisita) continue;
    const dias = Math.floor((ahora - c.ultimaVisita.toMillis()) / DIA);

    let cual = null;
    if (dias >= 25 && !c.aviso25) cual = 25;
    else if (dias >= 20 && !c.aviso20) cual = 20;
    if (!cual) continue;

    const n = await enviarA(doc.ref, MENSAJES[cual]);
    // Se marca aunque no tenga avisos activados, así no se reintenta todos los días
    await doc.ref.update(cual === 25 ? { aviso20: true, aviso25: true } : { aviso20: true });
    console.log(`${c.nombre || doc.id}: ${dias} días → aviso de ${cual} (${n} dispositivo/s)`);
    enviados += n;
}

console.log(`Listo. ${clientas.size} clientas revisadas, ${enviados} avisos enviados.`);
