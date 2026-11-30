# Cómo activar la app de Claws Bby (tarjeta de sellos + avisos)

La página ya funciona como app instalable (PWA). Para que las clientas puedan crear su cuenta, juntar sellos y recibir los avisos de los 20 y 25 días, hay que conectar una base de datos gratis. Son unos 20 minutos y no hace falta tarjeta de crédito.

## Qué usamos y por qué

| Pieza | Servicio | Plan |
| --- | --- | --- |
| Cuentas de clientas (email o Google) | Firebase Authentication | Spark (gratis) |
| Base de datos (sellos, visitas) | Cloud Firestore | Spark (gratis): 50.000 lecturas y 20.000 escrituras por día |
| Avisos programados (20 y 25 días) | GitHub Actions, una vez por día | Gratis (en repos privados hay 2.000 min/mes y esto usa ~1 por día) |
| Notificaciones push | Web Push estándar (claves VAPID) | Gratis |
| Hosting con HTTPS (obligatorio para PWA) | Vercel (el que ya usás) | Gratis |

No usamos Supabase (para no llenar tu cuenta). Firebase tiene funciones programadas, pero solo en el plan pago (Blaze), así que el "reloj" de los avisos lo corre GitHub Actions gratis.

---

## Paso 1 · Sitio publicado con HTTPS

El sitio ya está en **Vercel**, que da HTTPS solo: no hay que cambiar nada. Cuando se mergee este PR, Vercel publica la versión nueva como siempre.

Anotá el dominio con el que entran las clientas (por ejemplo `claws-bby.vercel.app`, o tu dominio propio si conectaste uno). Lo vas a usar en el paso 3.

## Paso 2 · Crear el proyecto de Firebase

1. Entrá a <https://console.firebase.google.com> con tu cuenta de Google.
2. **Crear un proyecto** › nombre `claws-bby` › podés desactivar Google Analytics › **Crear**.
3. En la pantalla del proyecto tocá el ícono **`</>`** (Web) para registrar una app web. Nombre: `Claws Bby`. **No** marques Firebase Hosting.
4. Te muestra un bloque `const firebaseConfig = { ... }`. Copiá esos valores en **`js/config.js`**, dentro de `firebase: { ... }` (reemplazá los `PEGAR_...`).

> Estos valores son públicos, es normal que estén en la página. La seguridad la dan las reglas del paso 4.

## Paso 3 · Activar el inicio de sesión

1. Menú izquierdo › **Compilación / Build** › **Authentication** › **Comenzar**.
2. Pestaña **Método de acceso** › activá **Correo electrónico/contraseña**.
3. Activá también **Google** (elegí tu email como correo de asistencia).
4. Pestaña **Configuración** › **Dominios autorizados** › **Agregar dominio** › tu dominio de Vercel (ej. `claws-bby.vercel.app`, sin `https://`). Si además tenés dominio propio, agregalo también.

## Paso 4 · Crear la base de datos y sus reglas

1. Menú › **Firestore Database** › **Crear base de datos**.
2. Ubicación: **southamerica-east1 (São Paulo)**, que es la más cercana. Modo: **producción**.
3. Pestaña **Reglas**: borrá todo, pegá el contenido completo de **`firestore.rules`** (está en el repo) y tocá **Publicar**.

## Paso 5 · Hacer administradora a Evi

1. Abrí `mi-tarjeta.html` en el sitio publicado y creá la cuenta de Evi (como si fuera una clienta).
2. En Firebase › **Authentication** › **Usuarios**, copiá el **UID** de esa cuenta.
3. En **Firestore Database** › **Iniciar colección** › ID de colección: `admins`.
4. ID del documento: pegá el **UID**. Agregá un campo `rol` (string) con valor `admin` › **Guardar**.
5. Recargá **Mi tarjeta**: aparece el panel **Modo Evi**, que abre `admin.html` para escanear los QR.

## Paso 6 · Claves para las notificaciones (VAPID)

Necesitás Node.js instalado en tu compu (<https://nodejs.org>). En una terminal:

```bash
npx web-push generate-vapid-keys
```

Te devuelve una **Public Key** y una **Private Key**.

- La **Public Key** va en `js/config.js`, en `vapidPublica`.
- La **Private Key** NO va en ningún archivo: solo en los secrets de GitHub (paso 8).

## Paso 7 · Cuenta de servicio de Firebase (para el robot de avisos)

1. Firebase › ⚙️ **Configuración del proyecto** › **Cuentas de servicio**.
2. **Generar nueva clave privada** › se descarga un archivo `.json`.
3. Guardalo en un lugar seguro y **nunca lo subas al repo**.

## Paso 8 · Cargar los secrets en GitHub

Repo **ClawsBby** › **Settings** › **Secrets and variables** › **Actions** › **New repository secret**. Creá estos cuatro:

| Nombre | Valor |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | Todo el contenido del `.json` del paso 7 (abrilo con el Bloc de notas y copiá todo) |
| `VAPID_PUBLICA` | La Public Key del paso 6 |
| `VAPID_PRIVADA` | La Private Key del paso 6 |
| `VAPID_CONTACTO` | `mailto:` + tu email, por ejemplo `mailto:tuemail@gmail.com` |

## Paso 9 · Subir los cambios y probar

1. Subí a `main` los cambios de `js/config.js`.
2. Desde el celu, abrí el sitio › **Mi tarjeta** › creá una cuenta › **Instalar** la app › en la app, tocá **Activar** en "Avisos para volver".
3. En GitHub › pestaña **Actions** › **Recordatorios 20 y 25 días** › **Run workflow**. En `prueba_uid` pegá el UID de esa cuenta y ejecutalo: tiene que llegarte "Aviso de prueba 💅".

Listo. Desde ahí, todos los días a las 11:00 (hora de Argentina) el robot revisa quién cumplió 20 o 25 días desde su último sello y le manda el aviso. Cada vez que Evi escanea el QR, el reloj de esa clienta vuelve a cero.

---

## Bueno saber

- **iPhone:** las notificaciones web funcionan desde iOS 16.4 y **solo si la app está instalada** (Compartir › Agregar a inicio). La tarjeta muestra esa indicación sola.
- **GitHub pausa los workflows programados** si el repo pasa 60 días sin ningún cambio. Si pasa, te llega un mail; entrás a Actions y tocás *Enable workflow*.
- **Cambiar la cantidad de sellos:** está en `js/config.js` (`sellosPorTarjeta`) y en `firestore.rules` (el `<= 10`). Cambiá los dos.
- **Cambiar los textos de los avisos:** están en `recordatorios/enviar.mjs`, en `MENSAJES`.
- **Cuando cambies archivos del sitio**, subí el número de `VERSION` en `sw.js` para que la app instalada se actualice.
- **Escaneo doble:** si Evi escanea a la misma clienta dos veces en menos de 6 horas, el modo Evi pide confirmar antes de pintar otra uña.
- **El premio:** cuando la clienta completa las 10 uñas, el modo Evi muestra **Canjear 50% off**: al tocarlo la tarjeta vuelve a cero. Esa sesión con descuento no suma sello.
