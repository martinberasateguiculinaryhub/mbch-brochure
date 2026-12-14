# MBCH · Interactive Brochure

Brochure interactivo de **Martín Berasategui Culinary Hub**. Sitio estático (HTML5 + CSS3 + JavaScript vanilla con módulos ES), sin frameworks ni paso de build. Compatible con GitHub Pages (todas las rutas son relativas).

## Estructura

```
index.html          Estructura y contenido editorial de la página
data/
  programs.json     Catálogo de programas (lo edita el panel admin/; también se puede editar a mano)
  content.en.json   Traducción al inglés: textos (mismas claves data-cms), atributos de accesibilidad, titulaciones y admisión
  programs.en.json  Traducción al inglés del catálogo, por id de programa
  content.json      Ajustes de textos, imágenes, enlaces, fondos, diplomas y admisión (lo escribe el panel; solo guarda lo que cambia)
admin/
  index.html        Gestor de contenidos (CMS) → https://TU-USUARIO.github.io/TU-REPO/admin/
  admin.css · admin.js · schema.js · github.js
  site-content.js · markup.js    Pestaña «Textos y bloques»
css/
  tokens.css        Fuente central de diseño: fuentes locales, colores, tipografía, espaciado, radios, z-index…
  styles.css        Estilos, organizados en bloques numerados que siguen el orden de la página
js/
  app.js            Punto de entrada: arranca cada módulo
  data.js           Contenido por defecto: categorías, titulaciones, admisión + carga de data/programs.json
  i18n.js           Idioma (ES/EN), cadenas de la interfaz que genera JavaScript y carga de las traducciones
  content.js        Aplica data/content.json (textos, imágenes, enlaces, fondos) al cargar la página
  sanitize.js       Saneado del HTML de los textos (solo strong, em y br)
  utils.js          escapeHTML, validación de URLs, renderList
  dialogs.js        Apertura/cierre de TODOS los popups (<dialog>) y bloqueo de scroll
  navigation.js     Menú móvil y enlace activo (IntersectionObserver)
  catalog.js        Buscador, filtros, tarjetas y ficha de programa
  admissions.js     Proceso, requisitos y documentación de la sección Admisión
  degrees.js        Popup de titulaciones y lightbox de diplomas
assets/             (no incluido en la entrega) images/, fonts/
documents/          (no incluido en la entrega) PDFs de los programas
```

> `assets/` y `documents/` no formaban parte de los archivos recibidos: copia aquí tus carpetas originales con los mismos nombres.

## Convenciones

- **Tokens primero.** Colores, pesos y tamaños de fuente, radios y transiciones se leen de `tokens.css`. Si un valor se repite, se añade un token en vez de repetir el literal.
- **Orden del CSS = orden de la página.** `styles.css` va de lo general (reset, componentes compartidos, header) a cada sección (`SECTION 01…07`), footer, popups, ficha de programa, animaciones y responsive.
- **Tamaños fluidos.** Los márgenes de sección (`--section-pad-*`, `--section-min-height`) y los títulos grandes (`--font-size-display`, `4xl`–`6xl`) usan `clamp()` en `tokens.css`: se ajustan solos al ancho de pantalla. Para hacer toda la web más grande o pequeña, empieza por esos tokens.
- **Cascada.** No hay selectores duplicados: cada selector aparece una sola vez por contexto. La ficha de programa conserva el ámbito `#program-dialog` (ID) para mantener su especificidad.
- **Popups.** Cualquier elemento con `data-dialog-target="id-del-dialog"` abre ese `<dialog>`. Cierre por botón (`.institution-dialog-close` / `.dialog-close`), clic en el fondo y Esc se gestionan en `dialogs.js`.
- **Contenido.** Los textos editoriales viven en `index.html` y `data.js`. Los **programas** viven en `data/programs.json` y se gestionan desde el panel `admin/` (ver más abajo); la tarjeta, la ficha y el filtrado se generan solos. El esquema de un programa está documentado en la cabecera de `data.js`.
- **Rutas.** Siempre relativas: `./assets/…` en HTML y JS, `../assets/…` en CSS.

## Probar en local

Los módulos ES requieren servir los archivos por HTTP (no vale abrir `index.html` con doble clic):

```bash
python3 -m http.server 8000
# → http://localhost:8000
```

Más detalle de la auditoría, el código eliminado y los puntos pendientes: `../mbch-audit/INFORME-AUDITORIA.md`.

## Gestor de contenidos (CMS)

`/admin/` es un panel estático (sin servidor ni build) para crear, editar, ordenar, duplicar y eliminar programas sin tocar código.

**Cómo funciona.** El panel carga `data/programs.json`, lo edita en memoria (con borrador automático en el navegador) y, al pulsar **Publicar cambios**, hace un commit de ese archivo en tu repositorio mediante la API de GitHub. GitHub Pages republica la web en ~1 minuto. Las imágenes y los PDFs se suben al repositorio (`assets/images/programs/` y `documents/`) desde el propio formulario.

**Configuración (una vez por navegador).**
1. GitHub → *Settings → Developer settings → Fine-grained tokens → Generate new token*.
2. *Repository access*: solo este repositorio. *Permissions → Contents*: **Read and write**.
3. Abre `/admin/`, pulsa **GitHub: sin conectar**, rellena propietario, repositorio, rama y token, y pulsa *Guardar*.

El token se guarda solo en el `localStorage` de ese navegador; «Desconectar» lo borra. Quien no tenga un token con permiso de escritura puede abrir el panel pero no publicar nada.

**Sin GitHub.** *Exportar JSON* descarga `programs.json` para sustituir `data/programs.json` a mano; *Importar* carga uno existente.

**Validación.** Bloquea la publicación (errores): código vacío o repetido, título vacío, categoría inválida, URLs que no sean `http(s)`, PDFs que no terminen en `.pdf`. Avisa sin bloquear (avisos): falta imagen, resumen, «¿Qué aprenderás?», salidas, fecha o duración.

**Añadir un campo nuevo a los programas.** Añádelo en `admin/schema.js` (`KEY_ORDER`, validación), en el formulario de `admin/index.html` con `data-field="nombre"` y úsalo en `js/catalog.js`. El panel conserva sin tocar cualquier clave que no conozca.

**Pruebas locales.** `python3 -m http.server 8000` y abre `http://localhost:8000/admin/` (sin token solo se puede editar, importar y exportar).


### Textos y bloques de la web

La pestaña **Textos y bloques** del panel edita todos los textos, imágenes y enlaces de la web (menú, portada, instituciones, cultura, carreras, Barcelona, popups, pie…), los fondos de portada y de Carreras Profesionales, los diplomas de «Titulaciones» y las listas de Admisión. No añade, quita ni reordena secciones.

**Cómo funciona.** Cada elemento editable de `index.html` lleva una marca (`data-cms="hero.02"`, `data-cms-img`, `data-cms-href`, `data-cms-src`, `data-cms-content`; los bloques, `data-cms-block`). El HTML sigue siendo el contenido por defecto: el panel lo lee y solo guarda en `data/content.json` lo que cambias. Al cargar, `js/content.js` aplica ese archivo; si no existe o falla, la web se ve como siempre. «↺ Restaurar» vuelve al original (y lo quita del JSON).

**Formato de los textos.** `**negrita**`, `*cursiva*` e Intro para un salto de línea. Solo se admiten esas tres cosas: cualquier otro HTML se elimina al guardar y al mostrar.

**Imágenes.** Cada imagen tiene ruta y texto alternativo; «Subir imagen…» la sube a `assets/images/` del repositorio. Las rutas deben ser `./assets/…` o una URL `https`.

**Publicar.** Un solo botón publica lo que haya cambiado: `data/programs.json`, `data/content.json` o ambos (un commit por archivo). Hay borrador automático por separado para programas y para textos.

**Añadir un texto nuevo editable.** Añade `data-cms="seccion.NN" data-cms-label="Etiqueta"` al elemento (solo texto, con `strong`/`em`/`br` como mucho, más una flecha `<span aria-hidden="true">` opcional al final). Aparece solo en el panel. Para agrupar campos, marca el contenedor con `data-cms-block="Nombre"`.

**Anti-parpadeo.** Un script mínimo en `<head>` oculta los textos marcados hasta que se aplican los ajustes (máximo 2,5 s).


## Idiomas (ES / EN)

El selector **ES | EN** del header cambia toda la web al instante, sin recargar. El idioma elegido se guarda en el navegador (`mbch-lang`); la primera vez se usa el del navegador (inglés si empieza por «en», español en cualquier otro caso).

**Cómo funciona.** El español (index.html, data.js, programs.json) es el contenido por defecto y no se toca. El inglés se superpone con dos archivos:

- `data/content.en.json`: `fields` (mismas claves `data-cms` que el panel), `attrs` (aria-label, alt, placeholder y title, indexados por su texto en español), `degrees` y `admissions` (por categoría).
- `data/programs.en.json`: por id de programa, los campos traducidos (título, área, fecha, duración, modalidad, resumen, listas, requisitos y etiquetas de los PDFs).

Lo que falte en inglés se muestra en español. Las cadenas fijas de la interfaz que genera JavaScript («Descubrir», «¿Qué aprenderás?», etc.) están en `js/i18n.js`.

**Los PDFs de los programas no se traducen** (siguen siendo los mismos archivos en español); solo cambia la etiqueta del botón.

**Cambios en el panel.** Los ajustes de `data/content.json` (español) se aplican también en inglés cuando ese texto no tiene traducción en `content.en.json`; si la tiene, manda la traducción. El panel todavía edita solo el español: los textos en inglés se editan en los dos JSON de arriba.

**Añadir un idioma.** Crea sus dos JSON, añade el código en `LANGUAGES`, `FILES` y `UI` de `js/i18n.js` y un botón con `data-lang` en el header.

### Pestaña «Inglés» del panel

En `/admin/` la pestaña **Inglés · EN** edita las traducciones (`data/content.en.json` y
`data/programs.en.json`). Cada campo muestra el texto en español como referencia; un campo
vacío hace que la web muestre el español. Las imágenes, URLs y PDFs no se traducen: se copian
del español al guardar. Se publica junto con el resto de cambios con «Publicar cambios».
