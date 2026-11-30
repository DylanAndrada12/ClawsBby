/* =========================================================
   Claws Bby · Configuración de la app (tarjeta de sellos)
   ---------------------------------------------------------
   Completá estos datos siguiendo CONFIGURAR-APP.md.
   Estos valores son PÚBLICOS (van en la página igual que en
   cualquier app web): no pongas acá claves privadas.
   ========================================================= */
window.CLAWS_CONFIG = {
    // Firebase › Configuración del proyecto › Tus apps › SDK setup and configuration
    firebase: {
        apiKey: "PEGAR_API_KEY",
        authDomain: "PEGAR_PROYECTO.firebaseapp.com",
        projectId: "PEGAR_PROYECTO",
        storageBucket: "PEGAR_PROYECTO.appspot.com",
        messagingSenderId: "PEGAR_SENDER_ID",
        appId: "PEGAR_APP_ID",
    },

    // Clave PÚBLICA de notificaciones (VAPID). La privada va SOLO en los secrets de GitHub.
    vapidPublica: "PEGAR_VAPID_PUBLICA",

    // Cantidad de sellos para ganar el premio (una uña por visita: dos manos = 10)
    sellosPorTarjeta: 10,
    premio: "50% de descuento",
};
