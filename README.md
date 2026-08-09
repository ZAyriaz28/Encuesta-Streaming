# Encuesta: Hábitos de Consumo de Contenido en Streaming

Sitio estático (HTML/CSS/JS, sin build ni frameworks) con:

- `index.html` — formulario público que la gente responde desde su propio celular/computadora vía un link.
- `admin.html` — panel privado (solo con login) para ver respuestas, gráficas y exportar Excel.
- Backend: **Firebase Firestore** (base de datos) + **Firebase Authentication** (login del admin). Es gratis en el nivel de uso de una encuesta académica.

## Arquitectura

```
Encuestado (celular/PC) ──POST──> Firestore colección "respuestas"
                                       │
                          reglas: create público, read solo admin
                                       │
Admin (login) ──GET todas las respuestas──> tabla + gráficas + Excel
```

## 1. Crear el proyecto de Firebase (una sola vez)

1. Ve a [console.firebase.google.com](https://console.firebase.google.com) → **Crear proyecto**.
2. Dentro del proyecto, ve a **Compilación → Firestore Database → Crear base de datos**.
   - Modo: **producción** (usaremos las reglas de `firestore.rules`, no el modo de prueba).
   - Ubicación: la más cercana a Nicaragua (ej. `us-central`).
3. Ve a **Compilación → Authentication → Comenzar** → habilita el proveedor **Correo electrónico/Contraseña**.
4. En **Authentication → Users → Agregar usuario**, crea la cuenta del administrador (tu correo + contraseña). Esta es la única cuenta que podrá entrar a `admin.html`.
5. Ve a **⚙️ Configuración del proyecto → Tus apps → Web (`</>`)** → registra una app (no necesitas Firebase Hosting). Copia el objeto `firebaseConfig` que te muestra.
6. Pega ese objeto en `js/firebase-config.js`, reemplazando los valores `"TU_..."`.

## 2. Publicar las reglas de seguridad

En la consola de Firebase → **Firestore Database → Reglas**, pega el contenido de `firestore.rules` (de este proyecto) y publica. Esto es lo que realmente protege los datos — sin esto, cualquiera podría leer o borrar las respuestas.

## 3. Probar en local

No necesitas servidor especial, pero los módulos ES (`type="module"`) requieren servirse por HTTP (no `file://`). Opciones rápidas:

```bash
# Python
python3 -m http.server 8080

# Node
npx serve .
```

Abre `http://localhost:8080`.

## 4. Desplegar

### Opción A — Netlify (arrastrar y soltar)
1. Ve a [app.netlify.com](https://app.netlify.com) → **Add new site → Deploy manually**.
2. Arrastra la carpeta completa del proyecto.
3. Netlify te da una URL pública (`https://tu-encuesta.netlify.app`). Compártela con los encuestados.

### Opción B — GitHub Pages
1. Crea un repositorio y sube todo el contenido de esta carpeta a la raíz (o a `/docs`).
2. En el repo → **Settings → Pages** → selecciona la rama y carpeta.
3. GitHub te da la URL pública (`https://tu-usuario.github.io/tu-repo/`).

En ambos casos: comparte el link de `index.html` (la raíz del sitio) con los encuestados, y guarda para ti el link de `admin.html`.

## 5. Uso del panel admin

1. Abre `admin.html`, inicia sesión con la cuenta creada en el paso 1.4.
2. Verás: total de respuestas, cuántas tomaron la ruta "usuario de streaming" vs "no usuario", una tabla con todas las respuestas, y un selector para graficar la distribución de cualquier pregunta.
3. **Descargar Excel** genera un `.xlsx` con dos hojas:
   - **Respuestas**: una fila por persona, con las respuestas en texto legible.
   - **Matriz_Binaria**: codificación tipo SPSS — una columna por cada combinación pregunta+opción (ej. `P1_Sí`, `P1_No`), con `1` si la persona marcó esa opción y `0` si no. Las preguntas numéricas (edad, horas, etc.) van en una sola columna con su valor.

## Estructura de archivos

```
├── index.html              # formulario público
├── admin.html               # panel de administración
├── firestore.rules          # reglas de seguridad (pegar en Firebase Console)
├── css/
│   └── styles.css
└── js/
    ├── questions.js          # las 33 preguntas + lógica condicional (fuente única de verdad)
    ├── firebase-config.js    # conexión a Firebase (PEGA TUS CREDENCIALES AQUÍ)
    ├── survey.js              # motor del formulario (wizard, validación, envío)
    └── admin.js               # login, tabla, gráficas, exportación a Excel
```

## Notas técnicas importantes

- **Cambiar/agregar preguntas**: todo vive en `js/questions.js`. El formulario y el admin leen de ahí — no hay que tocar nada más.
- **La lógica condicional de la P2/P3**: seguí el texto explícito del Word ("Sí → sección 2, No → P3"), que difiere de cómo lo agrupa el diagrama visualmente. Si necesitas el orden inverso, es un solo cambio en el `showIf` de `P3` en `questions.js`.
- **Seguridad real** está en `firestore.rules`, no en el JavaScript del navegador — cualquier "contraseña" puesta directamente en el código HTML/JS es visible para cualquiera con F12, por eso se usa Firebase Authentication de verdad.
- **Límite gratuito de Firebase (Spark plan)**: 50,000 lecturas y 20,000 escrituras por día — más que suficiente para una encuesta académica.
