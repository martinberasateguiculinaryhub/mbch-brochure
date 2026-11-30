# Informe de auditoría y optimización · MBCH Interactive Brochure

**Alcance:** `index.html`, `css/tokens.css`, `css/styles.css`, `js/app.js`, `js/data.js` (5 archivos recibidos).
**Regla aplicada:** no rediseñar. Aspecto y comportamiento deben ser idénticos; lo que es inconsistente pero visible se documenta (apartado 7) y **no** se cambia.
**Resultado:** mismo brochure, con código más corto, sin duplicados y sin errores de consola. Validado en navegador contra el original (apartado 6), con las limitaciones que se indican.

---

## 1. Resumen en cifras

| | Original | Refactorizado |
|---|---|---|
| `index.html` | 1.206 líneas | 1.145 líneas |
| `styles.css` | 3.058 líneas · 61,6 KB · 394 reglas · 1.591 declaraciones | 2.410 líneas · 47,5 KB · 314 reglas · 1.249 declaraciones |
| Selectores CSS duplicados | 30 | **0** |
| Literales de color hex en CSS | 179 | 24 (el resto usa tokens) |
| Usos de `var(--token)` | 193 | 284 |
| JavaScript de interfaz | `app.js` monolítico de 1.333 líneas | 7 módulos (816 líneas en total, `app.js` = 52) |
| `data.js` | 856 líneas (con código sin uso) | 755 líneas (solo contenido + búsqueda) |
| Errores en consola | 1 (`ReferenceError`, en cada carga) | **0** |
| Listeners duplicados | Sí (popups y lightbox ligados 2–3 veces) | No |
| IDs duplicados | 0 | 0 |

Total HTML + CSS + JS: 6.691 → 5.369 líneas (−20 %).

---

## 2. Problemas detectados (por prioridad)

### Prioridad alta · funcionamiento, accesibilidad, despliegue

| # | Área | Problema | Estado |
|---|---|---|---|
| A1 | JS | `ReferenceError: lightboxCloseButton is not defined` al final de `init()` (variables `lightbox`, `lightboxCloseButton`, `closeButton` nunca declaradas, en un bloque que duplicaba el del lightbox). Saltaba en cada carga. | Corregido |
| A2 | Rutas | URLs absolutas `/assets/…` en CSS (fondo de Carreras Profesionales) y en JS (diplomas). En GitHub Pages de proyecto (`usuario.github.io/repo/`) apuntan a la raíz del dominio y no cargan. (Las `assets/…` relativas del HTML sí funcionaban; solo se normalizaron a `./assets/…`.) | Corregido: todo relativo (`./assets/…` en HTML/JS, `../assets/…` en CSS) |
| A3 | HTML | `<main id="app">` nunca se cerraba: el footer y el diálogo de ficha quedaban anidados dentro de `main`. | Corregido |
| A4 | HTML / a11y | En el popup "Respaldo académico": `<h2>…</h3>` (etiquetas cruzadas) y `aria-labelledby` apuntando a un id inexistente → diálogo sin nombre accesible. | Corregido |
| A5 | JS | Listeners duplicados: popups de Escuela y Titulaciones ligados dos veces (script inline + `app.js`); clic, teclado y Esc del lightbox ligados 2–3 veces. | Corregido (un manejador delegado por tipo) |
| A6 | HTML / JS | Cadena de código huérfana: `<dialog id="career-dialog">` genérico sin ningún disparador y ~100 líneas de JS (`renderCareerContent`, selector de categoría) + `careerContent` en `data.js` que solo servían a ese diálogo. | Eliminado (apartado 4) |

### Prioridad media · mantenibilidad y cascada

| # | Área | Problema | Estado |
|---|---|---|---|
| M1 | CSS | La ficha de programa estaba definida en **tres capas superpuestas** (genérica `.program-detail-*` + dos bloques `#program-dialog …`) con valores contradictorios (título 48 px → 44 px, paddings 48/36/40 px, bordes `#E4E0D8` → `#E5E1DA`…). Solo la última capa se veía. | Unificada en una capa; 23 reglas genéricas totalmente sombreadas eliminadas |
| M2 | CSS | 30 selectores repetidos en la misma hoja (`.formation-value` ×3, `.program-detail-pdf` ×2, `.catalog-section` ×2, `.professional-section` ×2, `.experience-content>p` ×2…) que se pisaban entre sí. | Fusionados (gana el valor efectivo original) |
| M3 | CSS | 25 reglas muertas: clases sin marcado ni JS (columna "Estamos contigo", placeholders de diploma, selector de categoría del popup antiguo…). | Eliminadas y archivadas |
| M4 | CSS | 179 colores literales; `var(--color-background, #050505)` y `var(--color-red, #C4052A)` usaban variables **que no existen** (funcionaban solo por el valor de reserva). | Tokens reales (apartado 5) |
| M5 | CSS | `.button-secondary` repetía 11 declaraciones de `.button`; `.program-grid` (3 col.) y `#program-grid` (5 col.) se pisaban sobre el mismo elemento; `.institution-dialog-close` repetía `display`, `place-items` y `line-height`; punto y coma sueltos. | Agrupado / fusionado / limpiado |
| M6 | JS | Monolito de 1.333 líneas: ~35 `querySelector` globales al cargar, lógica de popups, catálogo, admisión, titulaciones y navegación mezcladas; `degreesContent` (datos) dentro de `app.js`. | Modularizado (apartado 3) |
| M7 | JS / datos | `data.js` con `createProgram()` + `defaultRequirements` (nunca se llaman), `getCategory()` y `careerContent` sin uso, dos bloques de programas comentados dentro del array; `isSafeVideoUrl` era un alias de `isSafeExternalUrl`. El texto buscable de cada programa se recalculaba en cada pulsación. | Limpiado; índice de búsqueda cacheado |
| M8 | HTML | IDs `open-*`/`close-*` creados solo para enlazar JS; un `id` sin ninguna referencia; numeración de comentarios de sección repetida. | Sustituidos por `data-dialog-target` y selectores de clase; comentarios renumerados |

### Prioridad baja · observaciones

Los puntos de baja prioridad que **no** se han tocado por la regla de no rediseñar están en el apartado 7.

---

## 3. Archivos modificados

| Archivo | Cambio |
|---|---|
| `index.html` | Favicon antes del script; popups con `data-dialog-target`; ids `open-*`/`close-*` y un id sin uso retirados; `<h2>` del popup de respaldo corregido y con `id`; script inline y `#career-dialog` muerto eliminados; `</main>` cerrado tras Admisión; footer y diálogo de ficha fuera de `main`; rutas `./assets/…`; comentarios de sección renumerados. Contenido editorial intacto. |
| `css/tokens.css` | +8 tokens (`--color-bg-deep`, `--color-bg-dark`, `--color-ink`, `--color-ink-soft`, `--color-ink-muted`, `--color-paper`, `--color-line`, `--color-border-ui`); `--focus-outline` usa `--color-brand-primary` (mismo valor); sangría de los tamaños de fuente corregida. El resto de tokens, sin cambios. |
| `css/styles.css` | Reconstruido en 15 bloques siguiendo el orden de la página (apartado 4 y 5). |
| `js/app.js` | Ahora es solo el punto de entrada (52 líneas). |
| `js/data.js` | Solo contenido (`categories`, `degreesContent`, `programs`, `admissionsContent`) + `getProgram` y `filterPrograms`. Contenido editorial sin cambios (verificado, apartado 6). |
| `js/utils.js` · `dialogs.js` · `navigation.js` · `catalog.js` · `admissions.js` · `degrees.js` | **Nuevos**: lógica extraída de `app.js`. |
| `README.md` | **Nuevo**: estructura y convenciones. |

Arquitectura JS: `app.js` → `catalog` (buscador, filtros, tarjetas, ficha) · `dialogs` (todos los `<dialog>`) · `navigation` (menú y enlace activo) · `admissions` · `degrees` (titulaciones y lightbox) · `utils` (escape HTML, validación de URL) · `data` (contenido).

---

## 4. Código eliminado y justificación

Todo lo eliminado está archivado literalmente en `archivado/`. Los archivos originales recibidos siguen siendo la copia íntegra.

### CSS (`archivado/css-archivado.css.txt`, con línea de origen de cada regla)

| Qué | Reglas | Por qué es seguro |
|---|---|---|
| `.program-detail-*` genéricas (contenido, media, imagen, cabecera, categoría, título, resumen, meta, etiquetas, sección, eyebrow, h3, p, ul, li, li::before, cta, cta-copy p/span, cta .button) | 23 | Cada una declara solo propiedades que la regla equivalente `#program-dialog …` (mayor especificidad) también declara, y esos elementos solo existen dentro de `#program-dialog` (comprobado en `catalog.js` y en el HTML). Nunca se aplicaban. |
| `margin`, `padding` y `background` de `.program-detail-pdf-section` | 3 declaraciones | El elemento lleva además `.program-detail-section`, cuya regla `#program-dialog …` las sobrescribe. |
| `.admissions-placeholder`, `.admissions-support*` (columna "Estamos contigo") | 12 | Ninguna de esas clases existe en el HTML ni se genera desde JS. |
| `.degree-document-placeholder`, `-label`, `-name`, `-line`, `-caption`, `-placeholder-mbch` | 6 | Ídem. |
| `.career-category-selector`, `-select`, `-arrow` (+ hover/focus) | 5 | Pertenecían al selector del popup de empleabilidad antiguo, cuyo JS/HTML ya no existe. |
| `.program-card-description` | 1 | Clase inexistente en HTML y JS. |
| `@keyframes backdrop-reveal` | 1 | Ninguna regla la usa en `animation`. |
| `.institution-network>p:not(.eyebrow)` (de la lista `.timeline-content p, …`) | 1 selector | Clase inexistente. |

Conservado a propósito: `.sr-only` (utilidad genérica, hoy sin uso), `body.menu-open` y `body.modal-open` (los añade JS), y las clases del HTML que no tienen CSS (`career-dialog-*`, `degrees-preview-section`, `experience-video-caption`, `fp-access-*`, `timeline-kicker`), por si son ganchos de maquetación.

### JavaScript

| Qué | Por qué |
|---|---|
| Bloque duplicado del lightbox con variables sin declarar (causa del `ReferenceError`) | Las funciones reales ya estaban ligadas más arriba; el bloque solo duplicaba y fallaba. |
| Script inline de `index.html` (`popupBindings`) | Duplicaba el cableado de los popups que ya hacía `app.js`; ahora lo hace `dialogs.js` una sola vez. |
| Cadena del popup de empleabilidad genérico (`renderCareerContent`, selector de categoría, `open-career-popup`) | Su `<dialog id="career-dialog">` no tenía ningún disparador. Los tres popups de carreras reales siguen funcionando (probado). |
| `isSafeVideoUrl` | Alias de `isSafeExternalUrl`; el vídeo sigue validándose igual. |
| `closeMenu`/`toggleMenu`, cierres de diálogo repetidos, `style.overflow` inline del lightbox | Unificados en `setMenuOpen`, `closeDialog` y la clase `modal-open` (que ya bloqueaba el scroll). |

### Datos (`archivado/data-codigo-archivado.js.txt`)

`defaultRequirements` y `createProgram()` (nunca se llamaban), `getCategory()`, `careerContent`, y dos programas comentados dentro del array. Los 14 programas activos, las categorías y `admissionsContent` son idénticos al original (comparados con `JSON.stringify`).

### HTML

`<dialog id="career-dialog">` y su contenido, script inline, ids `open-*`/`close-*`, un `id` sin uso.

---

## 5. Mejoras de rendimiento y mantenibilidad

**Rendimiento**
- CSS −23 % de peso, −80 reglas y −342 declaraciones: menos que analizar y menos reglas que evaluar en cada recálculo de estilos.
- El texto buscable de cada programa se calcula una vez y se cachea (`WeakMap`); antes se reconstruía en cada pulsación.
- Los módulos ya no consultan el DOM al importarse; cada `init*()` resuelve sus elementos.
- Un único cableado por delegación para popups, tarjetas y lightbox, en vez de bloques repetidos.
- Sin `style.overflow` inline: el bloqueo de scroll es una clase.

**Mantenibilidad**
- Tokens como fuente única: colores, pesos, tamaños de fuente y radios con coincidencia exacta pasan a `var(--…)`. No se han convertido valores `px` a tokens `rem`: no son equivalentes si el usuario cambia el tamaño de fuente del navegador.
- CSS ordenado como la página: Reset → Componentes compartidos → Header → Secciones 01–07 → Footer → Popups → Ficha de programa → Animaciones → Responsive.
- Datos separados de estructura y lógica; esquema de un programa documentado en la cabecera de `data.js`.
- Añadir un programa = editar `data.js`; tarjeta, ficha y filtro se generan solos.
- Nombres y estructura coherentes entre HTML, CSS y JS; código legible, sin minificar.

No se ha hecho (decisión consciente): empaquetar/minificar JS. Son 8 peticiones de módulo; en HTTP/2 (GitHub Pages) es asumible y mantiene el proyecto sin paso de build.

---

## 6. Informe de validación

**Método.** Chrome (Chrome for Testing 153, headless) controlado con `puppeteer-core`. Original y refactorizado se sirven desde servidores locales con las mismas imágenes de prueba, y se comparan estado por estado: estilo computado completo de **todos** los elementos, posición y tamaño (±0,5 px), pseudo-elementos `::before`/`::after`/`::backdrop`, textos y comportamiento.

| Viewport | Estados de estilo | Elementos comparados | Comprobaciones de comportamiento |
|---|---|---|---|
| Escritorio 1440×900 + móvil 390×844 | 104 | 4.510 | 162 |
| Tablet 900×1100 (cubre el breakpoint de 1100 px) | 52 | 2.255 | 81 |
| Escritorio con `ctaUrl` inyectado en 4 programas | 52 | 2.287 | — |

**Resultado:** ninguna diferencia de estilo ni de maquetación salvo las listadas abajo. Textos idénticos (54 + 27 + 27). Cada diferencia restante es esperada o ruido de transición en curso.

**Diferencias esperadas (ninguna visible)**
- `main#app` mide 115 px menos: el footer ya no está dentro de `main` (A3).
- Ya no existe `dialog#career-dialog`; el popup de respaldo tiene ahora `id` en su `<h2>`.
- `background-position: center, center, center` → `center` (una sola capa de fondo: mismo resultado).
- URLs relativas en vez de absolutas (`src` del lightbox, fondo de Carreras).
- El lightbox ya no escribe `overflow:hidden` inline en `body`; el scroll sigue bloqueado por `.modal-open` (comprobado).
- Valores de `transform` a medio transitar en algunos hover/foco (p. ej. `2.996` vs `3`): temporización del muestreo.

**Checklist de la auditoría**

| # | Comprobación | Resultado |
|---|---|---|
| 1 | Todas las secciones funcionan | ✅ |
| 2 | Navegación: menú, anclas, enlace activo (scroll-spy) en las 7 secciones | ✅ (el botón de menú está oculto en todos los anchos desde el original, ver 7) |
| 3 | Filtros del catálogo (todos / máster / grado / FP) | ✅ mismas tarjetas que el original |
| 4 | Buscador (con resultados, sin resultados, mayúsculas/espacios) | ✅ |
| 5 | Tarjetas dinámicas (14) | ✅ |
| 6 | Modales de programa: abrir, cerrar con botón, fondo y Esc, bloqueo de scroll — los 14 programas | ✅ |
| 7 | Destinos CTA | ⚠️ Ningún programa define `ctaUrl`, así que el CTA no se pinta. Con URL inyectada: render, estilos y barra fija idénticos. Los destinos reales no se pueden verificar. |
| 8 | Elementos sticky (header, barra CTA de la ficha, barra PDF) | ✅ |
| 9 | Vídeo y recursos externos | ⚠️ No probado en vivo (red externa bloqueada en el entorno): YouTube, Google Fonts, `storage.net-fs.com`, PDFs. Sí verificado que todos los `src`/`href` del HTML son idénticos al original salvo los cambios listados. |
| 10 | Sin errores de consola | ✅ 0 (el original tenía 1) |
| 11 | Sin referencias rotas | ✅ ids, clases, anclas y `var()` cruzados con script: 0 rotas. ⚠️ Los archivos de `assets/` y `documents/` no se recibieron: ver `ASSETS-REFERENCIADOS.txt` (54 rutas). |
| 12 | Responsive conservado | ✅ 1440, 900 y 390 px |
| 13 | Estilos de elementos dinámicos conservados | ✅ tarjetas, ficha, pasos de admisión, titulaciones y diplomas, en todos los estados |

**Comprobaciones adicionales**
- Datos: `programs`, `categories`, `admissionsContent` idénticos; `filterPrograms` devuelve lo mismo en 6 consultas; `getProgram` idéntico en los 14.
- CSS, comprobación estática: para cada propiedad, el valor efectivo por selector coincide con el original salvo los cambios deliberados; ningún par de reglas de igual especificidad con propiedades relacionadas cambia de orden sobre elementos que coincidan en el DOM (en los estados recorridos: carga, 14 fichas, filtros, admisión, titulaciones, lightbox).
- `node --check` en los 8 módulos; HTML sin etiquetas sin cerrar.

**Lo que NO se pudo comprobar**
- Imágenes, PDFs y **fuentes reales**: se usaron marcadores generados y las `.ttf` locales no existen en el entorno, así que ambos lados cayeron a la fuente del sistema. Las métricas con Plus Jakarta Sans y con las proporciones reales de cada imagen no están contrastadas.
- Firefox, Safari, dispositivos táctiles reales; anchos menores de 390 px o mayores de 1440 px.
- Lectores de pantalla y recorrido de teclado completo (solo se probó Enter/Espacio/Esc en los componentes interactivos).
- Hover y foco: cubiertos en 12 y 9 componentes representativos, no en todos. `::selection` y `::placeholder` no se midieron.
- Carga en un GitHub Pages real (subruta): se comprobó que no queda ninguna ruta absoluta, no el despliegue.

---

## 7. Pendientes que requieren revisión manual

Aspectos que se han **documentado sin cambiar** para no alterar el diseño.

**Responsive y navegación**
1. No hay CSS responsive real: solo Admisión tiene `@media` (1100 y 768 px). Paddings de sección (64/140/150 px), diálogos de 1200 px y rejillas de 3–5 columnas son fijos.
2. `.menu-button` tiene `display:none` en todos los anchos y `.main-nav.is-open` no tiene estilos: el menú móvil no existe visualmente aunque el JS lo gestiona.
3. El primer enlace de la navegación está vacío (sin texto, ancho 0) pero es enfocable y añade un hueco de 42 px.
4. `hashchange` a `#program-browser` puede dejar la navegación sin enlace activo hasta el siguiente scroll.
5. `section[id] { scroll-margin-top: -100px }`: valor negativo, probablemente un ajuste manual.

**Contenido y datos**
6. El PDF de `2704_P_MFB` apunta a `75057_P_MFP.pdf` (el mismo que otro programa): posible error de copia.
7. Todos los `ctaUrl` son `null`: los botones "Solicitar información" nunca aparecen.
8. Ningún programa aplica el texto de requisitos por defecto (`defaultRequirements`, archivado): algunos no muestran esa sección.
9. Quedan referencias de assets solo en el código archivado (`fnbp.png`, PDFs 71025, 71065 y 75025): si no se van a reactivar, se pueden borrar de la carpeta.
10. Textos `alt` repetidos (value-equipo / value-disciplina; carrera-especializacion / emprendimiento).
11. Los pasos y accesos de Admisión se pintan como HTML de confianza: seguro mientras el contenido lo escriba el equipo, no si algún día viniera de usuarios.

**Accesibilidad**
12. Contraste: `#degrees-category-description` usa texto `rgba(255,255,255,.68)` sobre el fondo blanco del popup de titulaciones (casi ilegible).
13. Tarjetas de programa: `<button>` que contiene `<div>`/`<h4>` (contenido no válido) y `aria-label` en un `div` sin rol, con `aria-live` que re-anuncia el listado.
14. Esc en el lightbox de diplomas cierra también el popup de titulaciones (comportamiento del original, conservado).
15. `scroll-behavior: smooth` sin `prefers-reduced-motion`.
16. Anillo de foco: 3 px en general, 2 px en tarjetas de Carreras.

**Estilos y tokens**
17. Quedan 18 colores sueltos sin token: `#b5b5b5`, `#454545`, `#303030`, `#1a1a1a`, `#101010`, `#c9c3b5`, `#b7b5b0`, `#afafaf`, `#aaa8a3`, `#a7a197`, `#555555`, `#444`, `#333333`, `#292929`, `#222222`, `#1b1b1b`, y dos casi duplicados de tokens: `#990320` (hover del PDF, distinto de `--color-brand-primary-hover`) y `#77736e` (frente a `--color-ink-muted` `#77726B`). Unificarlos es decisión de diseño.
18. Duraciones de transición literales (`0.25s`, `180ms`, `220ms`) frente a los tokens de 160/280/500 ms.
19. 28 tokens definidos sin uso (escala de espaciado, `--content-width`, `--shadow-modal`…): se conservan como escala de diseño.
20. `#program-detail .program-detail-content { height: 95vh }` contradice su comentario original ("debe crecer según su contenido"); se mantiene tal cual.
21. `z-index: 99999` en el lightbox (valor mágico; `--z-modal` es 300).
22. La ficha mantiene el ámbito `#program-dialog` (ID): bajarlo a clase cambiaría la cascada frente a `.button`, `h3`, etc.
23. Dos fuentes para la misma tipografía: enlace a Google Fonts **y** `@font-face` local `.ttf` (sin `woff2`). Conviene quedarse con una.
24. El enlace de Google Fonts pide el peso 500 y la cursiva 400; la hoja no declara ningún `font-weight: 500`. Comprobar si hacen falta.

---

## 8. Reproducir la validación

`herramientas/` contiene los scripts usados (Node + `puppeteer-core` + `postcss`):
`build-css.js` (reconstrucción del CSS con plan explícito por regla), `verify-css.js` + `cooccur.js` (cascada), `snapshot.js` + `diff-snap.js` (comparación en navegador), `audit.js` (referencias cruzadas), `mkassets.js` (marcadores de imágenes).
