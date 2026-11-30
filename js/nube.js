/* Claws Bby · Conexión con Firebase (cuentas + base de datos).
   Plan gratis "Spark": Authentication + Cloud Firestore.
   Los datos de conexión están en js/config.js. */

const VERSION_SDK = "10.14.1";
const URL_SDK = `https://www.gstatic.com/firebasejs/${VERSION_SDK}`;

export const config = window.CLAWS_CONFIG || {};
export const TOTAL_SELLOS = Number(config.sellosPorTarjeta) || 10;

export const estaConfigurada = () => {
    const f = config.firebase || {};
    return Boolean(f.apiKey && f.projectId && !String(f.apiKey).startsWith("PEGAR"));
};

export const pushConfigurado = () =>
    Boolean(config.vapidPublica && !String(config.vapidPublica).startsWith("PEGAR"));

let listo = null;

/** Carga Firebase una sola vez y devuelve todas las funciones que usa la app. */
export const conectar = () => {
    if (listo) return listo;
    listo = (async () => {
        if (!estaConfigurada()) throw new Error("sin-config");
        const [appMod, authMod, fs] = await Promise.all([
            import(`${URL_SDK}/firebase-app.js`),
            import(`${URL_SDK}/firebase-auth.js`),
            import(`${URL_SDK}/firebase-firestore.js`),
        ]);

        const app = appMod.initializeApp(config.firebase);
        const auth = authMod.getAuth(app);
        auth.languageCode = "es";
        await authMod.setPersistence(auth, authMod.browserLocalPersistence);
        const db = fs.getFirestore(app);

        const refClienta = (uid) => fs.doc(db, "clientas", uid);

        /* ---------- Sesión ---------- */
        const escucharSesion = (cb) => authMod.onAuthStateChanged(auth, cb);

        const ingresar = (email, clave) => authMod.signInWithEmailAndPassword(auth, email.trim(), clave);

        // Datos del formulario de registro: la ficha la crea escucharSesion apenas entra la cuenta
        let registroPendiente = null;

        const registrar = async ({ nombre, telefono, email, clave }) => {
            registroPendiente = { nombre, telefono };
            try {
                const cred = await authMod.createUserWithEmailAndPassword(auth, email.trim(), clave);
                await authMod.updateProfile(cred.user, { displayName: nombre }).catch(() => null);
                return cred;
            } catch (err) {
                registroPendiente = null;
                throw err;
            }
        };

        const ingresarConGoogle = () => authMod.signInWithPopup(auth, new authMod.GoogleAuthProvider());

        const recuperarClave = (email) => authMod.sendPasswordResetEmail(auth, email.trim());

        const salir = () => authMod.signOut(auth);

        /* ---------- Ficha de la clienta ---------- */
        let creando = null;
        const asegurarFicha = (user) => {
            if (creando?.uid !== user.uid) creando = { uid: user.uid, promesa: crearFichaSiFalta(user) };
            creando.promesa.catch(() => { creando = null; });
            return creando.promesa;
        };

        const crearFichaSiFalta = async (user) => {
            const extras = registroPendiente || {};
            registroPendiente = null;
            const ref = refClienta(user.uid);
            const snap = await fs.getDoc(ref);
            if (snap.exists()) return snap.data();
            const datos = {
                nombre: (extras.nombre || user.displayName || "Clienta").trim().slice(0, 60),
                email: user.email || "",
                telefono: (extras.telefono || "").trim().slice(0, 30),
                sellos: 0,
                ultimaVisita: null,
                aviso20: false,
                aviso25: false,
                premiosCanjeados: 0,
                creada: fs.serverTimestamp(),
            };
            await fs.setDoc(ref, datos);
            return datos;
        };

        const escucharFicha = (uid, cb, alError) =>
            fs.onSnapshot(refClienta(uid), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), alError);

        const actualizarDatos = (uid, { nombre, telefono }) =>
            fs.updateDoc(refClienta(uid), { nombre: nombre.trim().slice(0, 60), telefono: telefono.trim().slice(0, 30) });

        const esAdmin = async (uid) => {
            try { return (await fs.getDoc(fs.doc(db, "admins", uid))).exists(); }
            catch (_) { return false; }
        };

        /* ---------- Avisos (push) ---------- */
        const idSuscripcion = async (endpoint) => {
            const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
            return Array.from(new Uint8Array(bytes)).slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
        };

        const guardarSuscripcion = async (uid, sub) => {
            const json = sub.toJSON();
            await fs.setDoc(fs.doc(db, "clientas", uid, "suscripciones", await idSuscripcion(json.endpoint)), {
                endpoint: json.endpoint,
                keys: json.keys,
                dispositivo: navigator.userAgent.slice(0, 160),
                creada: fs.serverTimestamp(),
            });
        };

        const borrarSuscripcion = async (uid, endpoint) =>
            fs.deleteDoc(fs.doc(db, "clientas", uid, "suscripciones", await idSuscripcion(endpoint)));

        /* ---------- Administración ---------- */
        const leerClienta = async (uid) => {
            const s = await fs.getDoc(refClienta(uid));
            return s.exists() ? { id: s.id, ...s.data() } : null;
        };

        const listarClientas = async () => {
            const s = await fs.getDocs(fs.query(fs.collection(db, "clientas"), fs.orderBy("nombre")));
            return s.docs.map((d) => ({ id: d.id, ...d.data() }));
        };

        /** Pinta el próximo sello y reinicia el reloj de los recordatorios. */
        const sumarSello = (uid) =>
            fs.runTransaction(db, async (tx) => {
                const ref = refClienta(uid);
                const s = await tx.get(ref);
                if (!s.exists()) throw new Error("no-existe");
                const actuales = s.data().sellos || 0;
                if (actuales >= TOTAL_SELLOS) throw new Error("tarjeta-llena");
                const sellos = actuales + 1;
                tx.update(ref, { sellos, ultimaVisita: fs.serverTimestamp(), aviso20: false, aviso25: false });
                tx.set(fs.doc(fs.collection(ref, "visitas")), { tipo: "sello", sellos, fecha: fs.serverTimestamp() });
                return sellos;
            });

        /** Usa el premio (50%) y arranca una tarjeta nueva. También cuenta como visita. */
        const canjearPremio = (uid) =>
            fs.runTransaction(db, async (tx) => {
                const ref = refClienta(uid);
                const s = await tx.get(ref);
                if (!s.exists()) throw new Error("no-existe");
                if ((s.data().sellos || 0) < TOTAL_SELLOS) throw new Error("tarjeta-incompleta");
                tx.update(ref, {
                    sellos: 0,
                    premiosCanjeados: (s.data().premiosCanjeados || 0) + 1,
                    ultimaVisita: fs.serverTimestamp(),
                    aviso20: false,
                    aviso25: false,
                });
                tx.set(fs.doc(fs.collection(ref, "visitas")), { tipo: "canje", sellos: 0, fecha: fs.serverTimestamp() });
                return 0;
            });

        return {
            auth, escucharSesion, ingresar, registrar, ingresarConGoogle, recuperarClave, salir,
            asegurarFicha, escucharFicha, actualizarDatos, esAdmin,
            guardarSuscripcion, borrarSuscripcion,
            leerClienta, listarClientas, sumarSello, canjearPremio,
        };
    })();
    listo.catch(() => { listo = null; });
    return listo;
};

/* ---------- Utilidades compartidas ---------- */

export const diasDesde = (fecha) => {
    if (!fecha) return null;
    const ms = typeof fecha.toMillis === "function" ? fecha.toMillis() : new Date(fecha).getTime();
    return Math.floor((Date.now() - ms) / 86400000);
};

export const fechaLinda = (fecha) => {
    if (!fecha) return "";
    const d = typeof fecha.toDate === "function" ? fecha.toDate() : new Date(fecha);
    return d.toLocaleDateString("es-AR", { day: "numeric", month: "long" });
};

const ERRORES = {
    "auth/invalid-email": "Ese email no parece válido. Revisalo.",
    "auth/missing-password": "Escribí tu contraseña.",
    "auth/weak-password": "La contraseña tiene que tener al menos 6 caracteres.",
    "auth/email-already-in-use": "Ya hay una cuenta con ese email. Probá con \"Ingresar\".",
    "auth/invalid-credential": "El email o la contraseña no coinciden.",
    "auth/wrong-password": "El email o la contraseña no coinciden.",
    "auth/user-not-found": "No hay una cuenta con ese email. Creala en \"Soy nueva\".",
    "auth/too-many-requests": "Hubo muchos intentos seguidos. Esperá unos minutos y probá de nuevo.",
    "auth/network-request-failed": "No hay conexión. Revisá tu internet y probá de nuevo.",
    "auth/popup-closed-by-user": "Se cerró la ventana de Google antes de terminar.",
    "auth/popup-blocked": "El navegador bloqueó la ventana de Google. Ingresá con tu email.",
    "auth/unauthorized-domain": "Este sitio todavía no está autorizado en Firebase (ver CONFIGURAR-APP.md).",
    "permission-denied": "No tenés permiso para hacer eso.",
    "no-existe": "Ese QR no corresponde a ninguna clienta.",
    "tarjeta-llena": "La tarjeta ya está completa: canjeá el premio primero.",
    "tarjeta-incompleta": "Todavía le faltan sellos para el premio.",
    "sin-config": "La app todavía no está conectada a la base de datos.",
};

export const mensajeError = (err) =>
    ERRORES[err?.code] || ERRORES[err?.message] || "Algo no salió bien. Probá de nuevo en un rato.";
