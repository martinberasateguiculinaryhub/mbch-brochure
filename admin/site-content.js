/* =========================================================
   MBCH · Gestor de contenidos
   Pestaña «Textos y bloques»: edita los textos, imágenes y enlaces de
   la web (index.html), los fondos, los diplomas de «Titulaciones» y
   las listas de admisión.

   - El contenido por defecto se lee de ../index.html (marcas data-cms*)
     y de js/data.js. Solo se guarda lo que cambia, en data/content.json.
   - Este módulo mantiene su propio estado (cambios, borrador, validación)
     y avisa a admin.js con onChange() para actualizar estado y borrador.
   ========================================================= */

import { degreesContent, admissionsContent } from "../js/data.js";
import { htmlToPlainText } from "../js/sanitize.js";
import { isSafeImagePath } from "../js/content.js";
import { htmlToMarkup, markupToHtml, normalizeHtml } from "./markup.js";
import { isHttpUrl } from "./schema.js";

export const CONTENT_PATH = "data/content.json";
const DRAFT_KEY = "mbch-cms-content-draft-v1";
const SITE_IMAGE_DIR = "assets/images";

const SECTION_TITLES = {
  nav: "Menú superior",
  hero: "Portada",
  institution: "La Institución",
  history: "Popup · Historia de la escuela",
  support: "Popup · Respaldo institucional",
  degreesDialog: "Popup · Titulaciones (cabecera)",
  culture: "Cultura y Formación",
  catalog: "Oferta académica (cabecera)",
  careers: "Carreras Profesionales",
  careerStart: "Popup · Inicio de carrera",
  careerEvolution: "Popup · Especialización y evolución",
  careerEntrepreneurship: "Popup · Emprendimiento",
  experience: "Barcelona",
  admissions: "Admisión (cabeceras)",
  footer: "Pie de página",
  meta: "Pestaña del navegador y buscadores"
};

const SECTION_ORDER = [
  "meta", "nav", "hero", "institution", "history", "support", "degreesDialog", "culture", "catalog",
  "careers", "careerStart", "careerEvolution", "careerEntrepreneurship", "experience", "admissions", "footer"
];

const BACKGROUNDS = [
  { id: "hero", label: "Imagen de fondo de la portada", defaultSrc: "./assets/images/hero-culinary.jpg" },
  { id: "careers", label: "Imagen de fondo de Carreras Profesionales", defaultSrc: "./assets/images/carreras-profesionales.png" }
];

const DEGREE_CATEGORIES = [
  ["master", "Másteres"], ["grado", "Grado universitario"], ["fp", "Formación Profesional"]
];

const ADMISSION_LISTS = [
  ["steps", "Proceso de admisión (un paso por línea)"],
  ["access", "Requisitos de acceso"],
  ["documents", "Documentación necesaria"]
];

/* ---------------------------------------------------------
   Utilidades
   --------------------------------------------------------- */

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;

    if (key === "class") node.className = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value === true ? "" : value);
  }

  node.append(...children.flat().filter((child) => child != null && child !== false));
  return node;
}

const clone = (value) => JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const escapeText = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const emptyContent = () => ({ fields: {}, backgrounds: {}, degrees: {}, admissions: {} });

/** Deja solo la estructura conocida; ignora cualquier otra cosa. */
function normalizeContent(raw) {
  const content = emptyContent();
  const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);

  if (!isObject(raw)) return content;

  for (const group of ["fields", "backgrounds", "degrees", "admissions"]) {
    if (isObject(raw[group])) content[group] = clone(raw[group]);
  }

  return content;
}

export function serializeContent(content, order = []) {
  const rank = new Map(order.map((key, index) => [key, index]));
  const fields = Object.fromEntries(
    Object.entries(content.fields).sort(([a], [b]) => (rank.get(a) ?? 1e6) - (rank.get(b) ?? 1e6))
  );

  return `${JSON.stringify({ version: 1, fields, backgrounds: content.backgrounds, degrees: content.degrees, admissions: content.admissions }, null, 2)}\n`;
}

/* ---------------------------------------------------------
   Estado
   --------------------------------------------------------- */

const model = {
  fields: [],            // campos descubiertos en index.html (en orden)
  byKey: new Map(),
  content: emptyContent(),
  baselineText: "",
  baseSha: null,
  selected: "hero",
  deps: null,
  root: null
};

const keyOrder = () => model.fields.map((field) => field.key);

export const isDirty = () => serializeContent(model.content, keyOrder()) !== model.baselineText;
export const getText = () => serializeContent(model.content, keyOrder());
export const getBaseSha = () => model.baseSha;
export const getBaselineText = () => model.baselineText;

/** Texto de un content.json remoto en su forma canónica (para detectar cambios ajenos). */
export function normalizeText(text) {
  try {
    return serializeContent(normalizeContent(JSON.parse(text)), keyOrder());
  } catch {
    return text;
  }
}

/** Reemplaza el estado con el contenido publicado (tras cargar o publicar). */
export function setPublished(raw, { sha = null } = {}) {
  model.content = normalizeContent(raw);
  model.baselineText = serializeContent(model.content, keyOrder());
  model.baseSha = sha;
}

/* ---------------------------------------------------------
   Descubrimiento de campos en index.html
   --------------------------------------------------------- */

export async function discoverFields(siteBase) {
  const response = await fetch(new URL("index.html", siteBase), { cache: "no-store" });

  if (!response.ok) throw new Error(`No se pudo leer index.html (HTTP ${response.status}).`);

  const doc = new DOMParser().parseFromString(await response.text(), "text/html");
  const fields = [];

  const blockOf = (node) => node.closest("[data-cms-block]")?.dataset.cmsBlock ?? "General";
  const labelOf = (node, fallback) => node.dataset.cmsLabel || fallback;
  const prefixOf = (key) => key.split(".")[0];

  doc.querySelectorAll("[data-cms],[data-cms-img],[data-cms-href],[data-cms-src],[data-cms-content]").forEach((node) => {
    const base = { block: blockOf(node), label: labelOf(node, "Texto") };

    if (node.dataset.cms) {
      const plain = ["TITLE", "OPTION"].includes(node.tagName);
      const copy = node.cloneNode(true);

      copy.querySelectorAll(':scope > span[aria-hidden="true"]').forEach((arrow) => arrow.remove());

      fields.push({
        ...base,
        key: node.dataset.cms,
        type: plain ? "plain" : "text",
        default: plain ? escapeText(copy.textContent.replace(/\s+/g, " ").trim()) : normalizeHtml(copy.innerHTML)
      });
    }

    if (node.dataset.cmsImg) {
      fields.push({
        ...base,
        key: node.dataset.cmsImg,
        type: "image",
        default: { src: node.getAttribute("src") ?? "", alt: node.getAttribute("alt") ?? "" }
      });
    }

    if (node.dataset.cmsHref) {
      fields.push({
        ...base, block: "Enlace", key: node.dataset.cmsHref, type: "url",
        label: "URL del botón", default: node.getAttribute("href") ?? ""
      });
    }

    if (node.dataset.cmsSrc) {
      fields.push({
        ...base, block: "Vídeo", key: node.dataset.cmsSrc, type: "url",
        label: "URL del vídeo (embed de YouTube)", default: node.getAttribute("src") ?? ""
      });
    }

    if (node.dataset.cmsContent) {
      fields.push({
        ...base, block: "Buscadores", key: node.dataset.cmsContent, type: "plain",
        label: "Descripción para buscadores (meta description)",
        default: escapeText(node.getAttribute("content") ?? "")
      });
    }
  });

  fields.forEach((field) => { field.section = field.key.split(".")[0]; });

  model.fields = fields;
  model.byKey = new Map(fields.map((field) => [field.key, field]));
}

/* ---------------------------------------------------------
   Lectura y escritura de valores
   --------------------------------------------------------- */

const getValue = (field) => model.content.fields[field.key] ?? field.default;
const isModified = (field) => field.key in model.content.fields;

function setValue(field, value) {
  if (same(value, field.default)) delete model.content.fields[field.key];
  else model.content.fields[field.key] = value;
}

function getDegrees(category) {
  return clone(model.content.degrees[category] ?? degreesContent[category]);
}

function setDegrees(category, value) {
  if (same(value, degreesContent[category])) delete model.content.degrees[category];
  else model.content.degrees[category] = value;
}

function getAdmissions(category) {
  return clone(model.content.admissions[category] ?? admissionsContent[category]);
}

function setAdmissions(category, value) {
  if (same(value, admissionsContent[category])) delete model.content.admissions[category];
  else model.content.admissions[category] = value;
}

function getBackground(id) {
  return model.content.backgrounds[id] ?? BACKGROUNDS.find((item) => item.id === id).defaultSrc;
}

function setBackground(id, src) {
  if (src === BACKGROUNDS.find((item) => item.id === id).defaultSrc) delete model.content.backgrounds[id];
  else model.content.backgrounds[id] = src;
}

/* ---------------------------------------------------------
   Lectura para otros módulos (pestaña «Inglés»)
   --------------------------------------------------------- */

export const sectionTitle = (id) => SECTION_TITLES[id] ?? id;

/** Secciones con texto, en el orden de la web. */
export function textSectionIds() {
  const used = new Set(model.fields.filter((field) => field.type === "text" || field.type === "plain").map((field) => field.section));

  return [...SECTION_ORDER.filter((id) => used.has(id)), ...[...used].filter((id) => !SECTION_ORDER.includes(id))];
}

/** Campos de texto con su valor español vigente (el publicado, con los cambios del panel). */
export function textFields() {
  return model.fields
    .filter((field) => field.type === "text" || field.type === "plain")
    .map((field) => ({ key: field.key, label: field.label, block: field.block, section: field.section, type: field.type, es: getValue(field) }));
}

export const spanishDegrees = (category) => getDegrees(category);
export const spanishAdmissions = (category) => getAdmissions(category);
export const CATEGORY_NAMES = DEGREE_CATEGORIES;

/* ---------------------------------------------------------
   Validación
   --------------------------------------------------------- */

export function validate() {
  const issues = [];
  const add = (where, message) => issues.push({ where, message });

  for (const field of model.fields) {
    if (!isModified(field)) continue;

    const value = getValue(field);
    const title = `${SECTION_TITLES[field.section] ?? field.section} · ${field.label}`;

    if (field.type === "image") {
      if (!isSafeImagePath(value.src)) add(title, "La ruta de la imagen no es válida (usa ./assets/… o una URL https).");
      if (!value.alt?.trim()) add(title, "La imagen necesita un texto alternativo (accesibilidad).");
    }

    if (field.type === "url" && !isHttpUrl(value)) add(title, "Debe ser una URL completa que empiece por https://");

    if (field.key.endsWith(".video") && isHttpUrl(value) && !value.startsWith("https://")) {
      add(title, "El vídeo debe cargarse por https://");
    }
  }

  for (const [id, src] of Object.entries(model.content.backgrounds)) {
    if (!isSafeImagePath(src)) add(`Fondos · ${id}`, "La ruta de la imagen no es válida.");
  }

  for (const [category, value] of Object.entries(model.content.degrees)) {
    value.diplomas.forEach((diploma, index) => {
      if (!isSafeImagePath(diploma.image)) add(`Titulaciones · ${category} · diploma ${index + 1}`, "La ruta de la imagen no es válida.");
    });
  }

  return issues;
}

/* ---------------------------------------------------------
   Resumen de cambios (para la barra de estado y el diálogo de publicar)
   --------------------------------------------------------- */

export function changeSummary() {
  const before = normalizeContent(JSON.parse(model.baselineText || "{}"));
  const after = model.content;
  const groups = new Map();
  const count = (title) => groups.set(title, (groups.get(title) ?? 0) + 1);

  const keys = new Set([...Object.keys(before.fields), ...Object.keys(after.fields)]);

  for (const key of keys) {
    if (!same(before.fields[key], after.fields[key])) {
      const field = model.byKey.get(key);
      count(SECTION_TITLES[field?.section] ?? "Otros");
    }
  }

  for (const id of new Set([...Object.keys(before.backgrounds), ...Object.keys(after.backgrounds)])) {
    if (!same(before.backgrounds[id], after.backgrounds[id])) count("Fondos");
  }

  for (const category of new Set([...Object.keys(before.degrees), ...Object.keys(after.degrees)])) {
    if (!same(before.degrees[category], after.degrees[category])) count("Titulaciones (diplomas)");
  }

  for (const category of new Set([...Object.keys(before.admissions), ...Object.keys(after.admissions)])) {
    if (!same(before.admissions[category], after.admissions[category])) count("Admisión (listas)");
  }

  const entries = [...groups].map(([title, total]) => ({ title, total }));

  return { entries, total: entries.reduce((sum, entry) => sum + entry.total, 0) };
}

/* ---------------------------------------------------------
   Borrador local
   --------------------------------------------------------- */

export function saveDraft() {
  try {
    if (isDirty()) {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: new Date().toISOString(), content: model.content }));
    } else {
      localStorage.removeItem(DRAFT_KEY);
    }
  } catch {
    /* el borrador es solo una comodidad */
  }
}

export function readDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");

    if (!draft?.content) return null;

    const content = normalizeContent(draft.content);

    return serializeContent(content, keyOrder()) === model.baselineText ? null : { savedAt: draft.savedAt, content };
  } catch {
    return null;
  }
}

export function restoreDraft(draft) {
  model.content = normalizeContent(draft.content);
  render();
}

export const clearDraft = () => localStorage.removeItem(DRAFT_KEY);

/* ---------------------------------------------------------
   Interfaz
   --------------------------------------------------------- */

/**
 * deps: { nav, editor, onChange, requestUpload, resolveAsset }
 *   nav / editor → contenedores de la barra lateral y del editor
 *   requestUpload(kind, apply, dir) → sube un archivo al repositorio
 */
export function mount(deps) {
  model.deps = deps;
  render();
}

function changed() {
  model.deps.onChange();
  refreshNav();
}

function sectionList() {
  const used = new Set(model.fields.map((field) => field.section));
  const fromPage = SECTION_ORDER.filter((id) => used.has(id)).map((id) => ({ id, title: SECTION_TITLES[id] }));
  const extra = [...used].filter((id) => !SECTION_ORDER.includes(id)).map((id) => ({ id, title: id }));

  return [
    ...fromPage,
    ...extra,
    { id: "@backgrounds", title: "Fondos de pantalla" },
    { id: "@degrees", title: "Popup · Titulaciones (diplomas)" },
    { id: "@admissions", title: "Admisión (proceso, requisitos, documentos)" }
  ];
}

function sectionChangeCount(id) {
  if (id === "@backgrounds") return Object.keys(model.content.backgrounds).length;
  if (id === "@degrees") return Object.keys(model.content.degrees).length;
  if (id === "@admissions") return Object.keys(model.content.admissions).length;

  return model.fields.filter((field) => field.section === id && isModified(field)).length;
}

function refreshNav() {
  model.deps.nav.querySelectorAll("[data-section]").forEach((button) => {
    const total = sectionChangeCount(button.dataset.section);
    const badge = button.querySelector(".badge");

    badge.hidden = total === 0;
    badge.textContent = total ? `${total} editado${total === 1 ? "" : "s"}` : "";
  });
}

function renderNav() {
  model.deps.nav.replaceChildren(
    ...sectionList().map((section) =>
      el(
        "li",
        { class: `program-item${section.id === model.selected ? " is-selected" : ""}` },
        el(
          "button",
          {
            class: "program-select",
            type: "button",
            "data-section": section.id,
            onclick: () => { model.selected = section.id; render(); }
          },
          el("span", { class: "program-name" }, section.title, el("span", { class: "badge badge-changed", hidden: true }))
        )
      )
    )
  );

  refreshNav();
}

function renderEditor() {
  const { editor } = model.deps;
  const section = sectionList().find((item) => item.id === model.selected) ?? sectionList()[0];
  const head = el(
    "div",
    { class: "editor-head" },
    el("div", {}, el("p", { class: "eyebrow" }, "Textos y bloques"), el("h1", {}, section.title))
  );

  let cards;

  if (section.id === "@backgrounds") cards = backgroundsCards();
  else if (section.id === "@degrees") cards = degreesCards();
  else if (section.id === "@admissions") cards = admissionsCards();
  else cards = fieldCards(section.id);

  editor.replaceChildren(
    head,
    el("p", { class: "hint site-hint" },
      "Solo se guarda lo que cambias; lo demás sigue como está en la web. Formato: ",
      el("code", {}, "**negrita**"), " ", el("code", {}, "*cursiva*"), " · Intro = salto de línea."),
    ...cards
  );
}

export function render() {
  if (!model.deps) return;
  renderNav();
  renderEditor();
}

/* ---------- Controles ---------- */

function restoreButton(onclick) {
  return el("button", { class: "btn btn-ghost btn-small field-restore", type: "button", title: "Volver al valor original", onclick }, "↺ Restaurar");
}

function fieldShell(label, control, { modified, onRestore, hint } = {}) {
  const shell = el(
    "div",
    { class: `field site-field${modified ? " is-modified" : ""}` },
    el("span", { class: "label" }, label, modified && el("span", { class: "badge badge-changed" }, "editado")),
    control,
    hint && el("small", { class: "hint" }, hint),
    el("small", { class: "msg" })
  );

  if (onRestore) shell.append(restoreButton(onRestore));
  shell.querySelector(".field-restore")?.toggleAttribute("hidden", !modified);

  return shell;
}

function autoRows(text, min = 2) {
  return Math.max(min, Math.min(12, Math.ceil(text.length / 70) + (text.match(/\n/g)?.length ?? 0)));
}

function textControl(field) {
  const plain = field.type === "plain";
  const current = getValue(field);
  const initial = plain ? htmlToPlainText(current) : htmlToMarkup(current);
  // Los textos con formato son siempre <textarea>: así se puede escribir un salto de línea (Intro).
  const input = plain
    ? el("input", { type: "text", value: initial })
    : el("textarea", { rows: autoRows(initial, 1), value: initial });

  const shell = fieldShell(field.label, input, {
    modified: isModified(field),
    onRestore: () => {
      setValue(field, field.default);
      input.value = plain ? htmlToPlainText(field.default) : htmlToMarkup(field.default);
      sync();
      changed();
    }
  });

  const sync = () => {
    const modified = isModified(field);

    shell.classList.toggle("is-modified", modified);
    shell.querySelector(".field-restore").hidden = !modified;
    shell.querySelector(".label .badge")?.remove();
    if (modified) shell.querySelector(".label").append(el("span", { class: "badge badge-changed" }, "editado"));
  };

  input.addEventListener("input", () => {
    setValue(field, plain ? escapeText(input.value.replace(/\s+/g, " ").trim()) : markupToHtml(input.value));
    sync();
    changed();
  });

  return shell;
}

function imageControl({ label, src, alt, defaultSrc, hasAlt, modified, onSrc, onAlt, onRestore }) {
  const { resolveAsset, requestUpload } = model.deps;
  const preview = el("img", { alt: "" });
  const thumb = el("div", { class: "thumb" }, preview);
  const srcInput = el("input", { type: "text", value: src });
  const altInput = hasAlt ? el("input", { type: "text", value: alt ?? "" }) : null;

  const refresh = () => {
    preview.hidden = false;
    preview.onerror = () => { preview.hidden = true; thumb.dataset.missing = "1"; };
    preview.onload = () => { delete thumb.dataset.missing; };
    if (isSafeImagePath(srcInput.value)) preview.src = resolveAsset(srcInput.value);
    else preview.removeAttribute("src");
  };

  const msg = el("small", { class: "msg" });
  const validateSrc = () => {
    const ok = isSafeImagePath(srcInput.value);

    msg.textContent = ok ? "" : "Ruta no válida: usa ./assets/… o una URL https.";
    msg.dataset.level = ok ? "" : "error";
  };

  srcInput.addEventListener("input", () => { onSrc(srcInput.value.trim()); refresh(); validateSrc(); changed(); });
  altInput?.addEventListener("input", () => { onAlt(altInput.value); changed(); });

  refresh();

  return el(
    "div",
    { class: `site-field site-image${modified ? " is-modified" : ""}` },
    el("span", { class: "label" }, label, modified && el("span", { class: "badge badge-changed" }, "editado")),
    el(
      "div",
      { class: "media-row" },
      thumb,
      el(
        "div",
        { class: "media-fields" },
        el("label", { class: "field" }, el("span", { class: "label" }, "Ruta de la imagen"), srcInput, msg),
        altInput && el("label", { class: "field" }, el("span", { class: "label" }, "Texto alternativo"), altInput),
        el(
          "div",
          { class: "inline" },
          el("button", {
            class: "btn btn-ghost btn-small",
            type: "button",
            onclick: () => requestUpload("image", (path) => {
              srcInput.value = path;
              onSrc(path);
              refresh();
              validateSrc();
              changed();
            }, SITE_IMAGE_DIR)
          }, "Subir imagen…"),
          modified && el("button", {
            class: "btn btn-ghost btn-small",
            type: "button",
            onclick: () => { onRestore(); changed(); render(); }
          }, "↺ Restaurar original"),
          el("small", { class: "hint" }, `Original: ${defaultSrc}`)
        )
      )
    )
  );
}

function imageField(field) {
  const value = getValue(field);

  return imageControl({
    label: field.label,
    src: value.src,
    alt: value.alt,
    defaultSrc: field.default.src,
    hasAlt: true,
    modified: isModified(field),
    onSrc: (src) => setValue(field, { ...getValue(field), src }),
    onAlt: (alt) => setValue(field, { ...getValue(field), alt }),
    onRestore: () => setValue(field, field.default)
  });
}

function urlControl(field) {
  const input = el("input", { type: "url", value: getValue(field) });
  const shell = fieldShell(field.label, input, {
    modified: isModified(field),
    hint: `Original: ${field.default}`,
    onRestore: () => { setValue(field, field.default); changed(); render(); }
  });
  const msg = shell.querySelector(".msg");

  input.addEventListener("input", () => {
    const value = input.value.trim();

    setValue(field, value);
    msg.textContent = isHttpUrl(value) ? "" : "Debe ser una URL completa que empiece por https://";
    msg.dataset.level = isHttpUrl(value) ? "" : "error";
    shell.classList.toggle("is-modified", isModified(field));
    shell.querySelector(".field-restore").hidden = !isModified(field);
    changed();
  });

  return shell;
}

/* ---------- Secciones de la web ---------- */

function fieldCards(sectionId) {
  const blocks = new Map();

  model.fields.filter((field) => field.section === sectionId).forEach((field) => {
    if (!blocks.has(field.block)) blocks.set(field.block, []);
    blocks.get(field.block).push(field);
  });

  return [...blocks].map(([block, fields]) =>
    el(
      "fieldset",
      { class: "card" },
      el("legend", {}, block),
      ...fields.map((field) => {
        if (field.type === "image") return imageField(field);
        if (field.type === "url") return urlControl(field);

        return textControl(field);
      })
    )
  );
}

/* ---------- Fondos ---------- */

function backgroundsCards() {
  return [
    el(
      "fieldset",
      { class: "card" },
      el("legend", {}, "Fondos"),
      el("p", { class: "hint" }, "Se aplican debajo del degradado oscuro de cada sección."),
      ...BACKGROUNDS.map((item) =>
        imageControl({
          label: item.label,
          src: getBackground(item.id),
          defaultSrc: item.defaultSrc,
          hasAlt: false,
          modified: item.id in model.content.backgrounds,
          onSrc: (src) => setBackground(item.id, src),
          onRestore: () => setBackground(item.id, item.defaultSrc)
        })
      )
    )
  ];
}

/* ---------- Diplomas de «Titulaciones» ---------- */

function plainInput(label, value, onInput, { long = false } = {}) {
  const input = long
    ? el("textarea", { rows: autoRows(value), value })
    : el("input", { type: "text", value });

  input.addEventListener("input", () => { onInput(input.value); changed(); });

  return el("label", { class: "field" }, el("span", { class: "label" }, label), input);
}

function degreesCards() {
  return DEGREE_CATEGORIES.map(([category, name]) => {
    const edit = (apply) => { const value = getDegrees(category); apply(value); setDegrees(category, value); };
    const value = getDegrees(category);
    const modified = category in model.content.degrees;

    return el(
      "fieldset",
      { class: "card" },
      el("legend", {}, `Titulaciones · ${name}`),
      plainInput("Título del bloque", value.title, (text) => edit((v) => { v.title = text; })),
      plainInput("Descripción", value.description, (text) => edit((v) => { v.description = text; }), { long: true }),
      ...value.diplomas.map((diploma, index) =>
        el(
          "div",
          { class: "site-subcard" },
          el("p", { class: "label" }, `Diploma ${index + 1}`),
          plainInput("Título", diploma.title, (text) => edit((v) => { v.diplomas[index].title = text; })),
          plainInput("Descripción", diploma.description, (text) => edit((v) => { v.diplomas[index].description = text; }), { long: true }),
          imageControl({
            label: "Imagen del diploma",
            src: diploma.image,
            alt: diploma.alt,
            defaultSrc: degreesContent[category].diplomas[index]?.image ?? "",
            hasAlt: true,
            modified: false,
            onSrc: (src) => edit((v) => { v.diplomas[index].image = src; }),
            onAlt: (alt) => edit((v) => { v.diplomas[index].alt = alt; })
          })
        )
      ),
      modified && el("div", { class: "inline" },
        el("button", {
          class: "btn btn-ghost btn-small",
          type: "button",
          onclick: () => { setDegrees(category, clone(degreesContent[category])); changed(); render(); }
        }, "↺ Restaurar esta categoría"))
    );
  });
}

/* ---------- Listas de admisión ---------- */

const linesToHtml = (text) =>
  text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => markupToHtml(line));
const htmlToLines = (items) => items.map((item) => htmlToMarkup(item)).join("\n");

function listTextarea(label, items, onInput, hint) {
  const text = htmlToLines(items);
  const area = el("textarea", { rows: autoRows(text, 3), value: text });

  area.addEventListener("input", () => { onInput(linesToHtml(area.value)); changed(); });

  return el("label", { class: "field" }, el("span", { class: "label" }, label), area, hint && el("small", { class: "hint" }, hint));
}

function admissionsCards() {
  return DEGREE_CATEGORIES.map(([category, name]) => {
    const edit = (apply) => { const value = getAdmissions(category); apply(value); setAdmissions(category, value); };
    const value = getAdmissions(category);
    const modified = category in model.content.admissions;

    return el(
      "fieldset",
      { class: "card" },
      el("legend", {}, `Admisión · ${name}`),
      ...ADMISSION_LISTS.map(([listKey, label]) => {
        const list = value[listKey] ?? [];
        const grouped = list.length > 0 && typeof list[0] === "object";

        if (!grouped) {
          return listTextarea(label, list, (items) => edit((v) => { v[listKey] = items; }), "Un elemento por línea.");
        }

        return el(
          "div",
          { class: "site-subcard" },
          el("p", { class: "label" }, label),
          ...list.map((group, index) =>
            el(
              "div",
              { class: "site-group" },
              plainInputMarkup("Título del grupo", group.title ?? "", (html) => edit((v) => { v[listKey][index].title = html; })),
              listTextarea("Elementos", group.items ?? [], (items) => edit((v) => { v[listKey][index].items = items; }), "Un elemento por línea.")
            )
          )
        );
      }),
      modified && el("div", { class: "inline" },
        el("button", {
          class: "btn btn-ghost btn-small",
          type: "button",
          onclick: () => { setAdmissions(category, clone(admissionsContent[category])); changed(); render(); }
        }, "↺ Restaurar esta categoría"))
    );
  });
}

function plainInputMarkup(label, html, onInput) {
  const input = el("input", { type: "text", value: htmlToMarkup(html) });

  input.addEventListener("input", () => { onInput(markupToHtml(input.value)); changed(); });

  return el("label", { class: "field" }, el("span", { class: "label" }, label), input);
}
