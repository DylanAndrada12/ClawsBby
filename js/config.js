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
        apiKey: "AIzaSyDOkHF4q_EyGi9GGHXdK6WH7iHs3l7SMcA",
        authDomain: "claws-bby.firebaseapp.com",
        projectId: "claws-bby",
        storageBucket: "claws-bby.firebasestorage.app",
        messagingSenderId: "903920549650",
        appId: "1:903920549650:web:3e1b1f4ab0ced6814efdcb",
    },

    // Clave PÚBLICA de notificaciones (VAPID). La privada va SOLO en los secrets de GitHub.
    vapidPublica: "PEGAR_VAPID_PUBLICA",

    // Cantidad de sellos para ganar el premio (una uña por visita: dos manos = 10)
    sellosPorTarjeta: 10,
    premio: "50% de descuento",
};
