/* =========================================================
   MBCH · Gestor de contenidos
   Pestaña «Inglés»: edita las traducciones de la web.

   Escribe en dos archivos del repositorio:
     data/content.en.json   → textos de la web, accesibilidad, titulaciones y admisión
     data/programs.en.json  → programas (por id)

   - Cada campo muestra el texto en español como referencia.
   - Un campo vacío no se guarda: la web muestra el español en su lugar.
   - Las imágenes, URLs y PDFs no se traducen: se copian del español al guardar,
     así nunca quedan desfasados.
   - El módulo mantiene su propio estado y avisa a admin.js con onChange().
   ========================================================= */

import * as site from "./site-content.js";
import { htmlToPlainText } from "../js/sanitize.js";
import { htmlToMarkup, markupToHtml } from "./markup.js";

export const CONTENT_PATH = "data/content.en.json";
export const PROGRAMS_PATH = "data/programs.en.json";
const DRAFT_KEY = "mbch-cms-en-draft-v1";

const PROGRAM_TEXT_FIELDS = [
  ["title", "Nombre del programa", "line"],
  ["area", "Área", "line"],
  ["fecha", "Fecha de inicio", "line"],
  ["duration", "Duración", "line"],
  ["summary", "Descripción", "area"],
  ["modality", "Modalidad (una por línea)", "list"],
  ["highlights", "Puntos destacados (uno por línea)", "list"],
  ["careerPaths", "Salidas profesionales (una por línea)", "list"],
  ["requirements", "Requisitos", "area"]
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
const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);
const escapeText = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const autoRows = (text, min = 2) =>
  Math.max(min, Math.min(12, Math.ceil(String(text).length / 70) + (String(text).match(/\n/g)?.length ?? 0)));

/* ---------------------------------------------------------
   Estado
   --------------------------------------------------------- */

const emptyContent = () => ({ fields: {}, attrs: {}, degrees: {}, admissions: {} });

const model = {
  content: emptyContent(),
  programs: {},
  baseline: { content: "", programs: "" },
  sha: { content: null, programs: null },
  selected: "hero",
  deps: null
};

function normalizeContent(raw) {
  const content = emptyContent();

  if (!isObject(raw)) return content;

  for (const group of Object.keys(content)) {
    if (isObject(raw[group])) content[group] = clone(raw[group]);
  }

  return content;
}

const normalizePrograms = (raw) => (isObject(raw) ? clone(raw) : {});
const spanishPrograms = () => model.deps.getPrograms();
const spanishProgram = (id) => spanishPrograms().find((program) => program.id === id);

/** Texto canónico de data/content.en.json. Las imágenes de los diplomas se toman del español. */
function serializeContent(content = model.content) {
  const order = site.textFields().map((field) => field.key);
  const rank = new Map(order.map((key, index) => [key, index]));
  const fields = Object.fromEntries(
    Object.entries(content.fields)
      .filter(([, value]) => String(value).trim() !== "")
      .sort(([a], [b]) => (rank.get(a) ?? 1e6) - (rank.get(b) ?? 1e6))
  );

  const degrees = {};

  for (const [category, value] of Object.entries(content.degrees)) {
    const spanish = site.spanishDegrees(category);

    degrees[category] = {
      ...value,
      diplomas: (value.diplomas ?? []).map((diploma, index) => ({
        ...diploma,
        image: spanish.diplomas?.[index]?.image ?? diploma.image
      }))
    };
  }

  return `${JSON.stringify({ version: 1, fields, attrs: content.attrs, degrees, admissions: content.admissions }, null, 2)}\n`;
}

/** Texto canónico de data/programs.en.json. Las URLs de los PDFs se toman del español. */
function serializePrograms(programs = model.programs) {
  const order = new Map(spanishPrograms().map((program, index) => [program.id, index]));
  const entries = Object.entries(programs)
    .map(([id, value]) => {
      const entry = { ...value };
      const spanish = spanishProgram(id);

      if (Array.isArray(entry.pdfs)) {
        entry.pdfs = entry.pdfs.map((pdf, index) => ({ ...pdf, url: spanish?.pdfs?.[index]?.url ?? pdf.url }));
      }

      return [id, entry];
    })
    .filter(([, value]) => Object.keys(value).length > 0)
    .sort(([a], [b]) => (order.get(a) ?? 1e6) - (order.get(b) ?? 1e6));

  return `${JSON.stringify(Object.fromEntries(entries), null, 2)}\n`;
}

export const getContentText = () => serializeContent();
export const getProgramsText = () => serializePrograms();

export const isDirty = () =>
  serializeContent() !== model.baseline.content || serializePrograms() !== model.baseline.programs;

/* ---------------------------------------------------------
   Carga y publicación
   --------------------------------------------------------- */

async function readFile({ github, siteBase }, path) {
  const config = github.getConfig();

  if (github.isConfigured(config)) {
    try {
      const file = await github.getFile(config, path);
      return { raw: JSON.parse(file.text), sha: file.sha };
    } catch (error) {
      if (error.status === 404) return { raw: {}, sha: null };
    }
  }

  try {
    const response = await fetch(new URL(path, siteBase), { cache: "no-store" });
    return { raw: response.ok ? await response.json() : {}, sha: null };
  } catch {
    return { raw: {}, sha: null };
  }
}

/** Lee las dos traducciones publicadas. */
export async function load(context) {
  const [content, programs] = await Promise.all([
    readFile(context, CONTENT_PATH),
    readFile(context, PROGRAMS_PATH)
  ]);

  model.content = normalizeContent(content.raw);
  model.programs = normalizePrograms(programs.raw);
  model.sha = { content: content.sha, programs: programs.sha };
}

/** Fija la línea base una vez que el panel ya conoce los programas en español. */
export function markPublished() {
  model.baseline = { content: serializeContent(), programs: serializePrograms() };
}

/** Archivos con cambios, listos para publicar. */
export function pendingFiles() {
  const files = [];

  if (serializeContent() !== model.baseline.content) {
    files.push({
      key: "content",
      path: CONTENT_PATH,
      text: serializeContent(),
      baseSha: model.sha.content,
      unchangedRemotely: (text) => {
        try { return serializeContent(normalizeContent(JSON.parse(text))) === model.baseline.content; } catch { return false; }
      }
    });
  }

  if (serializePrograms() !== model.baseline.programs) {
    files.push({
      key: "programs",
      path: PROGRAMS_PATH,
      text: serializePrograms(),
      baseSha: model.sha.programs,
      unchangedRemotely: (text) => {
        try { return serializePrograms(normalizePrograms(JSON.parse(text))) === model.baseline.programs; } catch { return false; }
      }
    });
  }

  return files;
}

/** Tras publicar un archivo: lo publicado pasa a ser la línea base. */
export function setPublished(key, sha) {
  model.sha[key] = sha;
  model.baseline[key] = key === "content" ? serializeContent() : serializePrograms();
}

/** Número de cambios por grupo, para el diálogo de publicar y la barra de estado. */
export function changeSummary() {
  const before = {
    content: normalizeContent(safeParse(model.baseline.content)),
    programs: normalizePrograms(safeParse(model.baseline.programs))
  };
  const now = {
    content: normalizeContent(safeParse(serializeContent())),
    programs: normalizePrograms(safeParse(serializePrograms()))
  };
  const entries = [];
  const diffKeys = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((key) => !same(a[key], b[key])).length;
  const push = (title, total) => { if (total) entries.push({ title, total }); };

  push("Inglés · textos de la web", diffKeys(before.content.fields, now.content.fields));
  push("Inglés · accesibilidad", diffKeys(before.content.attrs, now.content.attrs));
  push("Inglés · titulaciones", diffKeys(before.content.degrees, now.content.degrees));
  push("Inglés · admisión", diffKeys(before.content.admissions, now.content.admissions));
  push("Inglés · programas", diffKeys(before.programs, now.programs));

  return { entries, total: entries.reduce((sum, entry) => sum + entry.total, 0) };
}

function safeParse(text) {
  try { return JSON.parse(text || "{}"); } catch { return {}; }
}

/* ---------------------------------------------------------
   Borrador local
   --------------------------------------------------------- */

export function saveDraft() {
  try {
    if (isDirty()) {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        savedAt: new Date().toISOString(), content: model.content, programs: model.programs
      }));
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
    const programs = normalizePrograms(draft.programs);

    return serializeContent(content) === model.baseline.content && serializePrograms(programs) === model.baseline.programs
      ? null
      : { savedAt: draft.savedAt, content, programs };
  } catch {
    return null;
  }
}

export function restoreDraft(draft) {
  model.content = normalizeContent(draft.content);
  model.programs = normalizePrograms(draft.programs);
  render();
}

export const clearDraft = () => localStorage.removeItem(DRAFT_KEY);

/* ---------------------------------------------------------
   Interfaz
   --------------------------------------------------------- */

/** deps: { nav, editor, onChange, getPrograms } */
export function mount(deps) {
  model.deps = deps;
  render();
}

function changed() {
  model.deps.onChange();
  refreshNav();
}

function sectionList() {
  const groups = site.textSectionIds().map((id) => ({ id, title: site.sectionTitle(id) }));
  const programs = spanishPrograms().map((program) => ({
    id: `p:${program.id}`,
    title: program.title || program.id,
    group: "Programas"
  }));

  return [
    ...groups,
    { id: "@attrs", title: "Accesibilidad (alt, aria-label…)" },
    { id: "@degrees", title: "Popup · Titulaciones (diplomas)" },
    { id: "@admissions", title: "Admisión (proceso, requisitos, documentos)" },
    ...programs
  ];
}

function missingCount(id) {
  if (id === "@attrs") return Object.values(model.content.attrs).filter((value) => !String(value).trim()).length;
  if (id === "@degrees") return site.CATEGORY_NAMES.filter(([category]) => !(category in model.content.degrees)).length;
  if (id === "@admissions") return site.CATEGORY_NAMES.filter(([category]) => !(category in model.content.admissions)).length;

  if (id.startsWith("p:")) {
    const entry = model.programs[id.slice(2)];

    return entry && entry.title ? 0 : 1;
  }

  return site.textFields().filter((field) => field.section === id && !String(model.content.fields[field.key] ?? "").trim()).length;
}

function refreshNav() {
  model.deps.nav.querySelectorAll("[data-section]").forEach((button) => {
    const total = missingCount(button.dataset.section);
    const badge = button.querySelector(".badge");

    badge.hidden = total === 0;
    badge.textContent = total ? "sin traducir" : "";

    if (!button.dataset.section.startsWith("p:") && total) badge.textContent = `${total} sin traducir`;
  });
}

function renderNav() {
  let lastGroup = "";
  const items = [];

  for (const section of sectionList()) {
    if (section.group && section.group !== lastGroup) {
      lastGroup = section.group;
      items.push(el("li", { class: "nav-group" }, section.group));
    }

    items.push(el(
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
    ));
  }

  model.deps.nav.replaceChildren(...items);
  refreshNav();
}

function renderEditor() {
  const { editor } = model.deps;
  const sections = sectionList();
  const section = sections.find((item) => item.id === model.selected) ?? sections[0];
  const head = el(
    "div",
    { class: "editor-head" },
    el("div", {}, el("p", { class: "eyebrow" }, "Inglés · English"), el("h1", {}, section.title))
  );

  let cards;

  if (section.id === "@attrs") cards = attrCards();
  else if (section.id === "@degrees") cards = degreeCards();
  else if (section.id === "@admissions") cards = admissionCards();
  else if (section.id.startsWith("p:")) cards = programCards(section.id.slice(2));
  else cards = fieldCards(section.id);

  editor.replaceChildren(
    head,
    el("p", { class: "hint site-hint" },
      "Escribe la traducción debajo de cada texto en español. Si dejas un campo vacío, la web mostrará el español. Formato: ",
      el("code", {}, "**negrita**"), " ", el("code", {}, "*cursiva*"), " · Intro = salto de línea."),
    ...cards
  );
}

export function render() {
  if (!model.deps) return;
  if (!sectionList().some((section) => section.id === model.selected)) model.selected = sectionList()[0]?.id;
  renderNav();
  renderEditor();
}

/* ---------- Controles ---------- */

/** Campo con el original en español y el control de traducción debajo. */
function pair(label, reference, control, { empty } = {}) {
  const shell = el(
    "div",
    { class: `field site-field${empty ? " is-untranslated" : ""}` },
    el("span", { class: "label" }, label, el("span", { class: "badge badge-changed", hidden: !empty }, "sin traducir")),
    el("p", { class: "en-ref", lang: "es" }, reference || el("em", {}, "(vacío en español)")),
    control
  );

  control.addEventListener("input", () => {
    const isEmpty = !control.value.trim();

    shell.classList.toggle("is-untranslated", isEmpty);
    shell.querySelector(".label .badge").hidden = !isEmpty;
  });

  return shell;
}

function line(value, onInput, { multi = false } = {}) {
  const input = multi
    ? el("textarea", { rows: autoRows(value, 2), value, lang: "en" })
    : el("input", { type: "text", value, lang: "en" });

  input.addEventListener("input", () => onInput(input.value));

  return input;
}

/** Lista editable: un elemento por línea. */
function lines(items, onInput) {
  const value = items.join("\n");
  const input = el("textarea", { rows: autoRows(value, 2), value, lang: "en" });

  input.addEventListener("input", () => onInput(input.value.split("\n").map((item) => item.trim()).filter(Boolean)));

  return input;
}

/* ---------- Textos de la web ---------- */

function fieldCards(sectionId) {
  const fields = site.textFields().filter((field) => field.section === sectionId);
  const blocks = new Map();

  fields.forEach((field) => {
    if (!blocks.has(field.block)) blocks.set(field.block, []);
    blocks.get(field.block).push(field);
  });

  return [...blocks].map(([block, items]) =>
    el(
      "fieldset",
      { class: "card" },
      el("legend", {}, block),
      ...items.map((field) => {
        const plain = field.type === "plain";
        const current = model.content.fields[field.key] ?? "";
        const initial = plain ? htmlToPlainText(current) : htmlToMarkup(current);
        const reference = plain ? htmlToPlainText(field.es) : htmlToMarkup(field.es);
        const control = line(initial, (text) => {
          if (!text.trim()) delete model.content.fields[field.key];
          else model.content.fields[field.key] = plain ? escapeText(text.replace(/\s+/g, " ").trim()) : markupToHtml(text);

          changed();
        }, { multi: true });

        if (plain) control.rows = 1;

        return pair(field.label, reference, control, { empty: !initial.trim() });
      })
    )
  );
}

/* ---------- Accesibilidad ---------- */

function attrCards() {
  const entries = Object.entries(model.content.attrs);

  if (!entries.length) return [el("p", { class: "hint" }, "No hay textos de accesibilidad que traducir.")];

  return [
    el(
      "fieldset",
      { class: "card" },
      el("legend", {}, "Textos para lectores de pantalla y descripciones de imágenes"),
      ...entries.map(([spanish, english]) =>
        pair("Texto", spanish, line(english, (text) => {
          model.content.attrs[spanish] = text;
          changed();
        }), { empty: !english.trim() })
      )
    )
  ];
}

/* ---------- Titulaciones ---------- */

const degreeOf = (category) => model.content.degrees[category] ?? clone(site.spanishDegrees(category));

function degreeCards() {
  return site.CATEGORY_NAMES.map(([category, name]) => {
    const spanish = site.spanishDegrees(category);
    const edit = (apply) => {
      const value = degreeOf(category);

      apply(value);
      model.content.degrees[category] = value;
      changed();
    };
    const english = degreeOf(category);
    const translated = category in model.content.degrees;

    return el(
      "fieldset",
      { class: "card" },
      el("legend", {}, `Titulaciones · ${name}`),
      pair("Título del popup", spanish.title, line(translated ? english.title : "", (text) => edit((v) => { v.title = text; })), { empty: !translated }),
      pair("Descripción", spanish.description, line(translated ? english.description : "", (text) => edit((v) => { v.description = text; }), { multi: true }), { empty: !translated }),
      ...spanish.diplomas.map((diploma, index) =>
        el(
          "div",
          { class: "site-group" },
          el("p", { class: "label" }, `Diploma ${index + 1}`),
          pair("Título", diploma.title, line(translated ? english.diplomas?.[index]?.title ?? "" : "", (text) => edit((v) => { v.diplomas[index].title = text; })), { empty: !translated }),
          pair("Descripción", diploma.description, line(translated ? english.diplomas?.[index]?.description ?? "" : "", (text) => edit((v) => { v.diplomas[index].description = text; }), { multi: true }), { empty: !translated }),
          pair("Texto alternativo de la imagen", diploma.alt, line(translated ? english.diplomas?.[index]?.alt ?? "" : "", (text) => edit((v) => { v.diplomas[index].alt = text; })), { empty: !translated })
        )
      )
    );
  });
}

/* ---------- Admisión ---------- */

const ADMISSION_LISTS = [
  ["steps", "Proceso de admisión (un paso por línea)"],
  ["access", "Requisitos de acceso"],
  ["documents", "Documentación necesaria"]
];

function admissionOf(category) {
  const spanish = site.spanishAdmissions(category);

  return model.content.admissions[category] ?? clone({ steps: spanish.steps, access: spanish.access, documents: spanish.documents });
}

const toMarkupLines = (items) => items.map((item) => htmlToMarkup(item));
const fromMarkupLines = (items) => items.map((item) => markupToHtml(item));

function admissionCards() {
  return site.CATEGORY_NAMES.map(([category, name]) => {
    const spanish = site.spanishAdmissions(category);
    const translated = category in model.content.admissions;
    const english = admissionOf(category);
    const edit = (apply) => {
      const value = admissionOf(category);

      apply(value);
      model.content.admissions[category] = value;
      changed();
    };

    const listPair = (label, spanishItems, englishItems, onInput) =>
      pair(
        label,
        toMarkupLines(spanishItems).join("\n"),
        lines(translated ? toMarkupLines(englishItems) : [], (items) => onInput(fromMarkupLines(items))),
        { empty: !translated }
      );

    return el(
      "fieldset",
      { class: "card" },
      el("legend", {}, `Admisión · ${name}`),
      ...ADMISSION_LISTS.map(([listKey, label]) => {
        const list = spanish[listKey] ?? [];
        const grouped = list.length > 0 && typeof list[0] === "object";

        if (!grouped) {
          return listPair(label, list, english[listKey] ?? [], (items) => edit((v) => { v[listKey] = items; }));
        }

        return el(
          "div",
          { class: "site-subcard" },
          el("p", { class: "label" }, label),
          ...list.map((group, index) =>
            el(
              "div",
              { class: "site-group" },
              pair(
                "Título del grupo",
                htmlToPlainText(group.title ?? ""),
                line(translated ? htmlToMarkup(english[listKey]?.[index]?.title ?? "") : "", (text) => edit((v) => { v[listKey][index].title = markupToHtml(text); })),
                { empty: !translated }
              ),
              listPair("Elementos", group.items ?? [], english[listKey]?.[index]?.items ?? [], (items) => edit((v) => { v[listKey][index].items = items; }))
            )
          )
        );
      })
    );
  });
}

/* ---------- Programas ---------- */

function programCards(id) {
  const spanish = spanishProgram(id);

  if (!spanish) return [el("p", { class: "hint" }, "Este programa ya no existe.")];

  const english = model.programs[id] ?? {};
  const edit = (apply) => {
    const entry = clone(model.programs[id] ?? {});

    apply(entry);

    for (const key of Object.keys(entry)) {
      const value = entry[key];

      if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) delete entry[key];
    }

    if (Object.keys(entry).length) model.programs[id] = entry;
    else delete model.programs[id];

    changed();
  };

  const cards = PROGRAM_TEXT_FIELDS.map(([key, label, kind]) => {
    const original = spanish[key];

    if (original == null || original === "" || (Array.isArray(original) && !original.length)) return null;

    if (kind === "list") {
      return pair(label, original.join("\n"), lines(english[key] ?? [], (items) => edit((entry) => { entry[key] = items; })), { empty: !(english[key]?.length) });
    }

    return pair(label, original, line(english[key] ?? "", (text) => edit((entry) => { entry[key] = text.trim(); }), { multi: kind === "area" }), { empty: !english[key] });
  }).filter(Boolean);

  const pdfRows = Array.isArray(spanish.pdfs) && spanish.pdfs.length
    ? [el(
      "fieldset",
      { class: "card" },
      el("legend", {}, "Botones de PDF (el archivo no se traduce, solo el rótulo)"),
      ...spanish.pdfs.map((pdf, index) =>
        pair(`PDF ${index + 1}`, pdf.label, line(english.pdfs?.[index]?.label ?? "", (text) => edit((entry) => {
          const typed = spanish.pdfs.map((item, position) =>
            position === index ? text.trim() : (entry.pdfs?.[position]?.label ?? ""));

          entry.pdfs = typed.some(Boolean)
            ? spanish.pdfs.map((item, position) => ({ label: typed[position] || item.label, url: item.url }))
            : [];
        })), { empty: !english.pdfs?.[index]?.label })
      )
    )]
    : [];

  const visible = el("input", { type: "checkbox", checked: !english.hidden });

  visible.addEventListener("change", () => edit((entry) => { entry.hidden = visible.checked ? null : true; }));

  const visibility = el(
    "fieldset",
    { class: "card" },
    el("legend", {}, "Visibilidad en inglés"),
    el("label", { class: "check" }, visible, " Mostrar este programa en la versión en inglés"),
    el("small", { class: "hint" }, "Si lo desmarcas, la web en inglés no muestra este programa (en español sigue apareciendo).")
  );

  return [
    visibility,
    el("fieldset", { class: "card" }, el("legend", {}, spanish.title || id), ...cards),
    ...pdfRows
  ];
}
