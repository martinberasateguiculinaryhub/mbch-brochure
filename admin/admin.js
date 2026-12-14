/* =========================================================
   MBCH · Gestor de programas
   Lógica del panel: programas, textos y bloques de la web, borradores,
   importación/exportación
   y publicación en GitHub.

   Flujo: se carga data/programs.json → se edita en memoria (con borrador
   automático en este navegador) → «Publicar» hace commit del JSON en el
   repositorio y GitHub Pages actualiza la web.
   ========================================================= */

import {
  CATEGORIES,
  categoryLabel,
  cleanProgram,
  diffPrograms,
  emptyProgram,
  serialize,
  slugifyFilename,
  validateProgram
} from "./schema.js";
import * as github from "./github.js";
import * as site from "./site-content.js";
import * as english from "./english.js";

const DATA_PATH = "data/programs.json";
const IMAGE_DIR = "assets/images/programs";
const PDF_DIR = "documents";
const DRAFT_KEY = "mbch-cms-draft-v1";
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const SITE_BASE = new URL("../", window.location.href);

/* ---------------------------------------------------------
   Utilidades de DOM
   --------------------------------------------------------- */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** Crea elementos sin innerHTML: el contenido siempre se inserta como texto. */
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

const els = {
  status: $("#status"),
  statusText: $("#status-text"),
  banner: $("#banner"),
  list: $("#program-list"),
  listSearch: $("#list-search"),
  listCategory: $("#list-category"),
  listCount: $("#list-count"),
  form: $("#program-form"),
  empty: $("#editor-empty"),
  issues: $("#issues"),
  eyebrow: $("#editor-eyebrow"),
  title: $("#editor-title"),
  imagePreview: $("#image-preview"),
  imagePlaceholder: $("#image-placeholder"),
  pdfSingle: $("#pdf-single"),
  pdfMulti: $("#pdf-multi"),
  pdfRows: $("#pdf-rows"),
  filePicker: $("#file-picker"),
  importPicker: $("#import-picker"),
  btnPublish: $("#btn-publish"),
  btnGithub: $("#btn-github"),
  tabPrograms: $("#tab-programs"),
  tabSite: $("#tab-site"),
  tabEn: $("#tab-en"),
  viewPrograms: $("#view-programs"),
  viewSite: $("#view-site"),
  viewEn: $("#view-en"),
  enNav: $("#en-nav"),
  enEditor: $("#en-editor"),
  siteNav: $("#site-nav"),
  siteEditor: $("#site-editor"),
  toast: $("#toast")
};

let toastTimer;

function toast(message, level = "info", duration = 4500) {
  els.toast.textContent = message;
  els.toast.dataset.level = level;
  els.toast.hidden = false;

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.hidden = true; }, duration);
}

/** Diálogo de confirmación propio (devuelve una promesa de true/false). */
function confirmDialog({ title, message, confirmLabel = "Aceptar", danger = false }) {
  const dialog = $("#confirm-dialog");
  const ok = $("#confirm-ok");

  $("#confirm-title").textContent = title;
  $("#confirm-message").textContent = message;
  ok.textContent = confirmLabel;
  ok.className = danger ? "btn btn-danger" : "btn btn-primary";

  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "ok"), { once: true });
    dialog.returnValue = "";
    dialog.showModal();
  });
}

/* ---------------------------------------------------------
   Estado
   --------------------------------------------------------- */

const state = {
  programs: [],          // lista de trabajo (objetos editables)
  baselines: new Map(),  // id original → JSON del programa publicado
  baseline: "",          // serialización publicada (para detectar cambios)
  baseSha: null,         // sha del JSON en GitHub cuando se cargó
  source: "",
  current: null,         // programa que se está editando
  filter: { query: "", category: "all" }
};

const localPreviews = new Map(); // ruta subida → blob local para previsualizar

const isDirty = () => serialize(state.programs) !== state.baseline;

function setPrograms(list, { baselineText, sha, source }) {
  const parsed = list.map((program) => ({ ...program }));

  state.programs = parsed;
  state.baseline = baselineText;
  state.baseSha = sha ?? null;
  state.source = source;
  state.baselines = new Map(
    JSON.parse(baselineText).map((program) => [program.id, JSON.stringify(program)])
  );
  state.current = parsed[0] ?? null;
}

/* ---------------------------------------------------------
   Carga inicial
   --------------------------------------------------------- */

async function fetchPublished() {
  const config = github.getConfig();

  if (github.isConfigured(config)) {
    try {
      const file = await github.getFile(config, DATA_PATH);
      return {
        list: JSON.parse(file.text),
        sha: file.sha,
        source: `GitHub · ${config.owner}/${config.repo} (${config.branch})`
      };
    } catch (error) {
      toast(`No se pudo leer de GitHub (${error.message}). Se usa la web publicada.`, "error", 7000);
    }
  }

  const response = await fetch(new URL(DATA_PATH, SITE_BASE), { cache: "no-store" });

  if (!response.ok) {
    throw new Error(`No se pudo cargar ${DATA_PATH} (HTTP ${response.status}).`);
  }

  return { list: await response.json(), sha: null, source: "Web publicada" };
}

async function loadFromPublished() {
  const { list, sha, source } = await fetchPublished();

  if (!Array.isArray(list)) {
    throw new Error(`${DATA_PATH} debe contener una lista de programas.`);
  }

  setPrograms(list, { baselineText: serialize(list), sha, source });
}

async function fetchPublishedContent() {
  const config = github.getConfig();

  if (github.isConfigured(config)) {
    try {
      const file = await github.getFile(config, site.CONTENT_PATH);
      return { raw: JSON.parse(file.text), sha: file.sha };
    } catch (error) {
      if (error.status === 404) return { raw: {}, sha: null };
      toast(`No se pudo leer ${site.CONTENT_PATH} de GitHub (${error.message}).`, "error", 7000);
    }
  }

  try {
    const response = await fetch(new URL(site.CONTENT_PATH, SITE_BASE), { cache: "no-store" });
    return { raw: response.ok ? await response.json() : {}, sha: null };
  } catch {
    return { raw: {}, sha: null };
  }
}

async function loadSiteContent({ discover = false } = {}) {
  if (discover) await site.discoverFields(SITE_BASE);

  const { raw, sha } = await fetchPublishedContent();

  site.setPublished(raw, { sha });
}

const anyDirty = () => isDirty() || site.isDirty() || (englishReady && english.isDirty());
let englishReady = false;

/* ---------------------------------------------------------
   Borrador automático (localStorage)
   --------------------------------------------------------- */

let draftTimer;

function scheduleDraftSave() {
  clearTimeout(draftTimer);

  draftTimer = setTimeout(() => {
    try {
      if (isDirty()) {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({
          savedAt: new Date().toISOString(),
          programs: state.programs.map(cleanProgram)
        }));
      } else {
        localStorage.removeItem(DRAFT_KEY);
      }
    } catch {
      /* almacenamiento lleno o bloqueado: el borrador es solo una comodidad */
    }

    site.saveDraft();
    if (englishReady) english.saveDraft();
  }, 400);
}

function readDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
    return Array.isArray(draft?.programs) ? draft : null;
  } catch {
    return null;
  }
}

function bannerRow(text, { onRestore, onDiscard }) {
  const row = el(
    "div",
    { class: "banner-row" },
    el("p", {}, text),
    el("button", {
      class: "btn btn-primary btn-small",
      type: "button",
      onclick: () => { onRestore(); closeRow(); toast("Borrador recuperado."); }
    }, "Recuperar borrador"),
    el("button", {
      class: "btn btn-ghost btn-small",
      type: "button",
      onclick: () => { onDiscard(); closeRow(); }
    }, "Descartar")
  );

  function closeRow() {
    row.remove();
    els.banner.hidden = els.banner.children.length === 0;
  }

  return row;
}

const formatWhen = (iso) =>
  new Date(iso).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" });

function showDraftBanners({ programsDraft, contentDraft, englishDraft }) {
  const rows = [];

  if (programsDraft) {
    rows.push(bannerRow(
      `Hay un borrador de programas sin publicar en este navegador (${formatWhen(programsDraft.savedAt)}).`,
      {
        onRestore: () => {
          state.programs = programsDraft.programs.map((program) => ({ ...program }));
          state.current = state.programs[0] ?? null;
          renderAll();
        },
        onDiscard: () => localStorage.removeItem(DRAFT_KEY)
      }
    ));
  }

  if (contentDraft) {
    rows.push(bannerRow(
      `Hay un borrador de textos y bloques sin publicar en este navegador (${formatWhen(contentDraft.savedAt)}).`,
      {
        onRestore: () => { site.restoreDraft(contentDraft); renderStatus(); },
        onDiscard: () => site.clearDraft()
      }
    ));
  }

  if (englishDraft) {
    rows.push(bannerRow(
      `Hay un borrador de traducciones al inglés sin publicar en este navegador (${formatWhen(englishDraft.savedAt)}).`,
      {
        onRestore: () => { english.restoreDraft(englishDraft); renderStatus(); },
        onDiscard: () => english.clearDraft()
      }
    ));
  }

  els.banner.replaceChildren(...rows);
  els.banner.hidden = rows.length === 0;
}

/* ---------------------------------------------------------
   Lista
   --------------------------------------------------------- */

function matchesFilter(program) {
  const { query, category } = state.filter;
  const matchesCategory = category === "all" || program.category === category;
  const haystack = `${program.id} ${program.title} ${program.area}`.toLowerCase();

  return matchesCategory && (!query || haystack.includes(query));
}

function programStatus(program) {
  const id = program.id?.trim();
  const original = state.baselines.get(id);

  if (!original) return "new";
  return JSON.stringify(cleanProgram(program)) === original ? "same" : "changed";
}

function renderList() {
  const visible = state.programs.filter(matchesFilter);

  els.listCount.textContent =
    visible.length === state.programs.length
      ? `${state.programs.length} programas`
      : `${visible.length} de ${state.programs.length} programas`;

  els.list.replaceChildren(
    ...visible.map((program, index) => {
      const hasErrors = validateProgram(program, state.programs).some((issue) => issue.level === "error");
      const status = programStatus(program);

      return el(
        "li",
        { class: `program-item${program === state.current ? " is-selected" : ""}` },
        el(
          "button",
          { class: "program-select", type: "button", onclick: () => selectProgram(program) },
          el(
            "span",
            { class: "program-name" },
            program.title?.trim() || "(Sin título)",
            hasErrors && el("span", { class: "badge badge-error", title: "Tiene errores" }, "!"),
            status === "new" && el("span", { class: "badge badge-new" }, "nuevo"),
            status === "changed" && el("span", { class: "badge badge-changed" }, "editado")
          ),
          el(
            "span",
            { class: "program-meta" },
            `${categoryLabel(program.category)} · ${program.id?.trim() || "sin código"}`
          )
        ),
        el(
          "span",
          { class: "program-move" },
          el("button", {
            type: "button",
            title: "Subir",
            "aria-label": "Subir",
            disabled: index === 0,
            onclick: () => moveProgram(program, visible[index - 1])
          }, "▲"),
          el("button", {
            type: "button",
            title: "Bajar",
            "aria-label": "Bajar",
            disabled: index === visible.length - 1,
            onclick: () => moveProgram(program, visible[index + 1])
          }, "▼")
        )
      );
    })
  );
}

/** Intercambia la posición con el vecino visible (el orden es el de la web). */
function moveProgram(program, neighbour) {
  if (!neighbour) return;

  const a = state.programs.indexOf(program);
  const b = state.programs.indexOf(neighbour);

  [state.programs[a], state.programs[b]] = [state.programs[b], state.programs[a]];
  touch();
}

/* ---------------------------------------------------------
   Estado global (barra superior)
   --------------------------------------------------------- */

function renderStatus() {
  const diff = diffPrograms(parseBaseline(), state.programs);
  const siteChanges = site.changeSummary();
  const enChanges = englishReady ? english.changeSummary() : { entries: [], total: 0 };
  const allIssues = state.programs.flatMap((program) => validateProgram(program, state.programs));
  const errors = allIssues.filter((issue) => issue.level === "error").length + site.validate().length;
  const total = diff.total + siteChanges.total + enChanges.total;

  let stateName = "clean";
  let text = `Sin cambios · ${state.source}`;

  if (total > 0) {
    stateName = "dirty";
    text = `${total} cambio${total === 1 ? "" : "s"} sin publicar`;
  }

  if (errors > 0) {
    stateName = "error";
    text += ` · ${errors} error${errors === 1 ? "" : "es"} por corregir`;
  }

  els.status.dataset.state = stateName;
  els.statusText.textContent = text;
  els.btnPublish.disabled = total === 0;

  const config = github.getConfig();
  els.btnGithub.textContent = github.isConfigured(config)
    ? `GitHub: ${config.owner}/${config.repo}`
    : "GitHub: sin conectar";
}

const parseBaseline = () => JSON.parse(state.baseline);

/* ---------------------------------------------------------
   Editor
   --------------------------------------------------------- */

function selectProgram(program) {
  state.current = program;
  renderList();
  renderEditor();
}

function renderEditor() {
  const program = state.current;

  els.form.hidden = !program;
  els.empty.hidden = Boolean(program);

  if (!program) return;

  els.eyebrow.textContent = `${categoryLabel(program.category)} · ${program.id?.trim() || "sin código"}`;
  els.title.textContent = program.title?.trim() || "Nuevo programa";

  for (const input of $$("[data-field]", els.form)) {
    input.value = readField(program, input);
  }

  const isMulti = Array.isArray(program.pdfs);
  $(`input[name="pdf-mode"][value="${isMulti ? "multi" : "single"}"]`).checked = true;
  syncPdfMode(program);
  renderPdfRows(program);
  renderImagePreview(program);
  renderValidation();
}

function readField(program, input) {
  const value = program[input.dataset.field];

  if (input.dataset.kind === "csv") return (value ?? []).join(", ");
  if (input.dataset.kind === "lines") return (value ?? []).join("\n");

  return value ?? "";
}

function writeField(program, input) {
  const { field, kind } = input.dataset;

  if (kind === "csv") {
    program[field] = input.value.split(",").map((item) => item.trim()).filter(Boolean);
  } else if (kind === "lines") {
    program[field] = input.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  } else {
    program[field] = input.value;
  }
}

function renderValidation() {
  const program = state.current;
  if (!program) return;

  const issues = validateProgram(program, state.programs);

  // Mensajes junto a cada campo
  $$("[data-msg]", els.form).forEach((node) => {
    const own = issues.filter((issue) => issue.field === node.dataset.msg);
    const worst = own.find((issue) => issue.level === "error") ?? own[0];

    node.textContent = worst ? own.map((issue) => issue.message).join(" ") : "";
    node.dataset.level = worst?.level ?? "";
    node.closest(".field")?.classList.toggle("has-error", worst?.level === "error");
  });

  // Resumen superior
  const errors = issues.filter((issue) => issue.level === "error");
  const warnings = issues.filter((issue) => issue.level === "warn");

  if (!issues.length) {
    els.issues.hidden = true;
    return;
  }

  els.issues.hidden = false;
  els.issues.dataset.level = errors.length ? "error" : "warn";
  els.issues.replaceChildren(
    el(
      "strong",
      {},
      errors.length
        ? `${errors.length} error${errors.length === 1 ? "" : "es"} que impiden publicar`
        : `${warnings.length} aviso${warnings.length === 1 ? "" : "s"} (se puede publicar)`
    ),
    el(
      "ul",
      {},
      ...[...errors, ...warnings].map((issue) => el("li", {}, issue.message))
    )
  );
}

/** Se llama tras cualquier cambio de datos. */
function touch() {
  renderList();
  renderStatus();
  renderValidation();
  scheduleDraftSave();

  if (state.current) {
    els.eyebrow.textContent = `${categoryLabel(state.current.category)} · ${state.current.id?.trim() || "sin código"}`;
    els.title.textContent = state.current.title?.trim() || "Nuevo programa";
  }
}

function renderAll() {
  renderList();
  renderEditor();
  renderStatus();
}

/* ---------- Imagen ---------- */

function resolveAsset(path) {
  return localPreviews.get(path) ?? new URL(path, SITE_BASE).href;
}

function renderImagePreview(program) {
  const path = program.image?.trim();

  if (!path) {
    els.imagePreview.hidden = true;
    els.imagePlaceholder.hidden = false;
    els.imagePlaceholder.textContent = "Sin imagen";
    return;
  }

  els.imagePreview.onload = () => {
    els.imagePreview.hidden = false;
    els.imagePlaceholder.hidden = true;
  };

  els.imagePreview.onerror = () => {
    els.imagePreview.hidden = true;
    els.imagePlaceholder.hidden = false;
    els.imagePlaceholder.textContent = "No se encuentra el archivo en la web";
  };

  els.imagePreview.src = resolveAsset(path);
}

/* ---------- PDF ---------- */

function syncPdfMode(program) {
  const isMulti = Array.isArray(program.pdfs);

  els.pdfSingle.hidden = isMulti;
  els.pdfMulti.hidden = !isMulti;
}

function renderPdfRows(program) {
  const rows = program.pdfs ?? [];

  els.pdfRows.replaceChildren(
    ...rows.map((pdf, index) =>
      el(
        "div",
        { class: "pdf-row" },
        el("input", {
          type: "text",
          value: pdf.label ?? "",
          placeholder: "Presencial",
          "aria-label": `Nombre del PDF ${index + 1}`,
          oninput: (event) => { pdf.label = event.target.value; touch(); }
        }),
        el("input", {
          type: "text",
          value: pdf.url ?? "",
          placeholder: "./documents/mi-programa.pdf",
          "aria-label": `Ruta del PDF ${index + 1}`,
          oninput: (event) => { pdf.url = event.target.value; touch(); }
        }),
        el("button", {
          class: "btn btn-ghost btn-small",
          type: "button",
          onclick: () => requestUpload("pdf", (path) => {
            pdf.url = path;
            renderPdfRows(program);
            touch();
          })
        }, "Subir…"),
        el("button", {
          class: "btn btn-danger btn-small",
          type: "button",
          "aria-label": `Quitar PDF ${index + 1}`,
          onclick: () => {
            rows.splice(index, 1);
            renderPdfRows(program);
            touch();
          }
        }, "Quitar")
      )
    )
  );
}

function setPdfMode(mode) {
  const program = state.current;
  if (!program) return;

  if (mode === "multi" && !Array.isArray(program.pdfs)) {
    program.pdfs = [{ label: "", url: program.pdf ?? "" }];
    delete program.pdf;
  }

  if (mode === "single" && Array.isArray(program.pdfs)) {
    program.pdf = program.pdfs[0]?.url ?? "";
    delete program.pdfs;
  }

  syncPdfMode(program);
  renderPdfRows(program);
  $("[data-field='pdf']", els.form).value = program.pdf ?? "";
  touch();
}

/* ---------------------------------------------------------
   Altas, bajas y duplicados
   --------------------------------------------------------- */

function addProgram() {
  const category = state.filter.category === "all" ? undefined : state.filter.category;
  const program = emptyProgram(category);

  state.programs.push(program);
  state.current = program;
  renderAll();
  scheduleDraftSave();

  $("[data-field='id']", els.form).focus();
  els.list.lastElementChild?.scrollIntoView({ block: "nearest" });
}

function duplicateProgram() {
  const source = state.current;
  if (!source) return;

  const copy = structuredClone(source);
  let candidate = `${(source.id || "programa").trim()}_copia`;
  let n = 2;

  while (state.programs.some((program) => program.id === candidate)) {
    candidate = `${(source.id || "programa").trim()}_copia${n++}`;
  }

  copy.id = candidate;
  copy.title = `${source.title ?? ""} (copia)`.trim();

  state.programs.splice(state.programs.indexOf(source) + 1, 0, copy);
  state.current = copy;
  renderAll();
  scheduleDraftSave();
}

async function deleteProgram() {
  const program = state.current;
  if (!program) return;

  const name = program.title?.trim() || program.id?.trim() || "este programa";
  const confirmed = await confirmDialog({
    title: "Eliminar programa",
    message: `Vas a quitar «${name}» del catálogo. Dejará de verse en la web cuando publiques los cambios (hasta entonces puedes recuperarlo recargando).`,
    confirmLabel: "Eliminar",
    danger: true
  });

  if (!confirmed) return;

  const index = state.programs.indexOf(program);
  state.programs.splice(index, 1);
  state.current = state.programs[Math.min(index, state.programs.length - 1)] ?? null;

  renderAll();
  scheduleDraftSave();
}

/* ---------------------------------------------------------
   Subida de imágenes y PDFs (directa al repositorio)
   --------------------------------------------------------- */

let uploadTarget = null;

function requestUpload(kind, apply, dir) {
  if (!github.isConfigured()) {
    toast("Conecta GitHub para subir archivos al repositorio.", "error");
    openGithubDialog("Conecta GitHub para poder subir archivos.");
    return;
  }

  uploadTarget = { kind, apply, dir };
  els.filePicker.accept = kind === "image" ? "image/png,image/jpeg,image/webp,image/avif,image/svg+xml" : "application/pdf";
  els.filePicker.value = "";
  els.filePicker.click();
}

async function handleUpload(file) {
  if (!file || !uploadTarget) return;

  const { kind, apply, dir } = uploadTarget;
  uploadTarget = null;

  if (file.size > MAX_UPLOAD_BYTES) {
    toast("El archivo supera los 50 MB. Redúcelo o súbelo directamente al repositorio.", "error", 7000);
    return;
  }

  const config = github.getConfig();
  const name = slugifyFilename(file.name);
  const path = `${dir ?? (kind === "image" ? IMAGE_DIR : PDF_DIR)}/${name}`;

  try {
    toast(`Subiendo ${name}…`, "info", 60000);

    const existingSha = await github.getSha(config, path);

    if (existingSha) {
      const overwrite = await confirmDialog({
        title: "El archivo ya existe",
        message: `Ya hay un archivo en ${path}. Si continúas, se sustituirá (y cambiará en todos los programas que lo usen).`,
        confirmLabel: "Sustituir"
      });

      if (!overwrite) {
        els.toast.hidden = true;
        return;
      }
    }

    await github.putFile(
      config,
      path,
      await github.fileToBase64(file),
      `CMS: sube ${path}`,
      existingSha
    );

    const value = `./${path}`;

    localPreviews.set(value, URL.createObjectURL(file));
    apply(value);
    toast(`Subido: ${path}. Ya está en el repositorio.`);
  } catch (error) {
    toast(`No se pudo subir el archivo: ${error.message}`, "error", 8000);
  }
}

/* ---------------------------------------------------------
   Exportar e importar
   --------------------------------------------------------- */

function exportJson() {
  const blob = new Blob([serialize(state.programs)], { type: "application/json" });
  const link = el("a", { href: URL.createObjectURL(blob), download: "programs.json" });

  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);

  toast("programs.json descargado. Sustituye data/programs.json en el repositorio.");
}

async function importJson(file) {
  if (!file) return;

  try {
    const list = JSON.parse(await file.text());

    if (!Array.isArray(list) || list.some((item) => typeof item !== "object" || item === null)) {
      throw new Error("El archivo debe contener una lista de programas.");
    }

    const confirmed = await confirmDialog({
      title: "Importar programas",
      message: `Se sustituirán los ${state.programs.length} programas actuales por los ${list.length} del archivo. Nada se publica hasta que pulses «Publicar cambios».`,
      confirmLabel: "Importar"
    });

    if (!confirmed) return;

    state.programs = list.map((program) => ({ ...program }));
    state.current = state.programs[0] ?? null;
    renderAll();
    scheduleDraftSave();
    toast(`${list.length} programas importados.`);
  } catch (error) {
    toast(`No se pudo importar: ${error.message}`, "error", 7000);
  }
}

/* ---------------------------------------------------------
   Conexión con GitHub
   --------------------------------------------------------- */

const ghDialog = $("#github-dialog");
const ghFeedback = $("#gh-feedback");

function setFeedback(node, message, level = "") {
  node.textContent = message;
  node.dataset.level = level;
}

function openGithubDialog(message = "") {
  const config = github.getConfig();

  $("#gh-owner").value = config.owner;
  $("#gh-repo").value = config.repo;
  $("#gh-branch").value = config.branch;
  $("#gh-token").value = config.token;
  setFeedback(ghFeedback, message, message ? "warn" : "");

  ghDialog.showModal();
}

const readGithubForm = () => ({
  owner: $("#gh-owner").value.trim(),
  repo: $("#gh-repo").value.trim(),
  branch: $("#gh-branch").value.trim() || "main",
  token: $("#gh-token").value.trim()
});

async function testGithub() {
  const config = readGithubForm();

  if (!config.owner || !config.repo || !config.token) {
    setFeedback(ghFeedback, "Rellena propietario, repositorio y token.", "error");
    return false;
  }

  setFeedback(ghFeedback, "Comprobando…");

  try {
    const name = await github.verifyConnection(config);
    setFeedback(ghFeedback, `Conexión correcta con ${name} (puedes escribir en «${config.branch}»).`, "ok");
    return true;
  } catch (error) {
    setFeedback(ghFeedback, error.message, "error");
    return false;
  }
}

/* ---------------------------------------------------------
   Publicación
   --------------------------------------------------------- */

const publishDialog = $("#publish-dialog");
const publishFeedback = $("#publish-feedback");

function renderDiffSummary(diff, siteChanges, enChanges = { total: 0, entries: [] }) {
  const section = (title, items) =>
    items.length
      ? [
        el("h3", {}, `${title} (${items.length})`),
        el("ul", {}, ...items.map((program) => el("li", {}, program.title || program.id)))
      ]
      : [];

  $("#publish-summary").replaceChildren(
    ...section("Nuevos", diff.added),
    ...section("Modificados", diff.changed),
    ...section("Eliminados", diff.removed),
    ...(diff.reordered ? [el("h3", {}, "Orden"), el("p", {}, "Ha cambiado el orden del catálogo.")] : []),
    ...(siteChanges.total
      ? [
        el("h3", {}, `Textos y bloques (${siteChanges.total})`),
        el("ul", {}, ...siteChanges.entries.map((entry) =>
          el("li", {}, `${entry.title}: ${entry.total} cambio${entry.total === 1 ? "" : "s"}`)))
      ]
      : []),
    ...(enChanges.total
      ? [
        el("h3", {}, `Traducciones al inglés (${enChanges.total})`),
        el("ul", {}, ...enChanges.entries.map((entry) =>
          el("li", {}, `${entry.title}: ${entry.total} cambio${entry.total === 1 ? "" : "s"}`)))
      ]
      : [])
  );
}

function startPublish() {
  const withErrors = state.programs.filter((program) =>
    validateProgram(program, state.programs).some((issue) => issue.level === "error")
  );

  if (withErrors.length) {
    showTab("programs");
    selectProgram(withErrors[0]);
    toast(
      `Corrige ${withErrors.length} programa${withErrors.length === 1 ? "" : "s"} con errores antes de publicar.`,
      "error",
      6000
    );
    return;
  }

  const siteIssues = site.validate();

  if (siteIssues.length) {
    showTab("site");
    toast(`Corrige «${siteIssues[0].where}»: ${siteIssues[0].message}`, "error", 9000);
    return;
  }

  if (!github.isConfigured()) {
    openGithubDialog("Conecta GitHub para publicar (o usa «Exportar JSON» y súbelo tú).");
    return;
  }

  const config = github.getConfig();
  const diff = diffPrograms(parseBaseline(), state.programs);
  const siteChanges = site.changeSummary();
  const enChanges = englishReady ? english.changeSummary() : { entries: [], total: 0 };
  const files = [];
  const parts = [];

  if (diff.total > 0) {
    files.push(DATA_PATH);
    parts.push(`programas (${[
      diff.added.length && `${diff.added.length} nuevos`,
      diff.changed.length && `${diff.changed.length} editados`,
      diff.removed.length && `${diff.removed.length} eliminados`,
      diff.reordered && "orden"
    ].filter(Boolean).join(", ")})`);
  }

  if (siteChanges.total > 0) {
    files.push(site.CONTENT_PATH);
    parts.push(`textos y bloques (${siteChanges.total} cambio${siteChanges.total === 1 ? "" : "s"})`);
  }

  if (enChanges.total > 0) {
    files.push(...english.pendingFiles().map((file) => file.path));
    parts.push(`traducciones al inglés (${enChanges.total} cambio${enChanges.total === 1 ? "" : "s"})`);
  }

  renderDiffSummary(diff, siteChanges, enChanges);
  $("#publish-message").value = `CMS: actualiza ${parts.join(" y ")}`;
  $("#publish-target").textContent = `Se escribirá en ${config.owner}/${config.repo} · ${config.branch} · ${files.join(" y ")}`;
  setFeedback(publishFeedback, "");
  $("#publish-confirm").disabled = false;

  publishDialog.showModal();
}

/**
 * Escribe un archivo JSON en GitHub, avisando si alguien lo cambió mientras tanto.
 * Devuelve null si el usuario cancela, o el sha nuevo.
 */
async function pushFile(config, { path, text, baseSha, unchangedRemotely, message }) {
  let remote = null;

  try {
    remote = await github.getFile(config, path);
  } catch (error) {
    if (error.status !== 404) throw error;
  }

  if (remote) {
    const changedRemotely = baseSha ? remote.sha !== baseSha : !unchangedRemotely(remote.text);

    if (changedRemotely) {
      const overwrite = await confirmDialog({
        title: "El archivo ha cambiado en GitHub",
        message:
          `Alguien ha publicado cambios en ${path} desde que abriste el panel. Si continúas, se sobrescribirán con tu versión. Para conservarlos, cancela, exporta tu JSON y recarga el panel.`,
        confirmLabel: "Sobrescribir",
        danger: true
      });

      if (!overwrite) return null;
    }
  }

  const result = await github.putFile(config, path, github.textToBase64(text), message, remote?.sha);

  return result.content.sha;
}

async function publish() {
  const config = github.getConfig();
  const confirmButton = $("#publish-confirm");
  const message = $("#publish-message").value.trim() || "CMS: actualiza contenidos";
  const source = `GitHub · ${config.owner}/${config.repo} (${config.branch})`;

  confirmButton.disabled = true;
  setFeedback(publishFeedback, "Publicando…");

  try {
    if (isDirty()) {
      const text = serialize(state.programs);
      const sha = await pushFile(config, {
        path: DATA_PATH,
        text,
        baseSha: state.baseSha,
        unchangedRemotely: (remoteText) => serialize(JSON.parse(remoteText)) === state.baseline,
        message
      });

      if (sha === null) {
        setFeedback(publishFeedback, "Publicación cancelada.");
        confirmButton.disabled = false;
        return;
      }

      const currentId = state.current?.id?.trim();

      setPrograms(JSON.parse(text), { baselineText: text, sha, source });
      state.current = state.programs.find((program) => program.id === currentId) ?? state.programs[0] ?? null;
      localStorage.removeItem(DRAFT_KEY);
    }

    if (site.isDirty()) {
      const text = site.getText();
      const sha = await pushFile(config, {
        path: site.CONTENT_PATH,
        text,
        baseSha: site.getBaseSha(),
        unchangedRemotely: (remoteText) => site.normalizeText(remoteText) === site.getBaselineText(),
        message
      });

      if (sha === null) {
        setFeedback(publishFeedback, "Publicación de textos y bloques cancelada.");
        confirmButton.disabled = false;
        renderAll();
        return;
      }

      site.setPublished(JSON.parse(text), { sha });
      site.clearDraft();
      site.render();
    }

    if (englishReady) {
      for (const file of english.pendingFiles()) {
        const sha = await pushFile(config, {
          path: file.path,
          text: file.text,
          baseSha: file.baseSha,
          unchangedRemotely: file.unchangedRemotely,
          message
        });

        if (sha === null) {
          setFeedback(publishFeedback, `Publicación de ${file.path} cancelada.`);
          confirmButton.disabled = false;
          renderAll();
          return;
        }

        english.setPublished(file.key, sha);
      }

      english.clearDraft();
      english.render();
    }

    publishDialog.close();
    renderAll();
    toast("Publicado. GitHub Pages tardará alrededor de un minuto en mostrarlo en la web.", "info", 9000);
  } catch (error) {
    setFeedback(publishFeedback, error.message, "error");
    confirmButton.disabled = false;
    renderAll();
  }
}

/* ---------------------------------------------------------
   Pestañas
   --------------------------------------------------------- */

function showTab(name) {
  const views = { programs: els.viewPrograms, site: els.viewSite, en: els.viewEn };
  const tabs = { programs: els.tabPrograms, site: els.tabSite, en: els.tabEn };

  for (const key of Object.keys(views)) {
    views[key].hidden = key !== name;
    tabs[key].classList.toggle("is-active", key === name);
    tabs[key].setAttribute("aria-selected", String(key === name));
  }

  if (name === "en" && englishReady) english.render();
}

function touchSite() {
  renderStatus();
  scheduleDraftSave();
}

/* ---------------------------------------------------------
   Eventos
   --------------------------------------------------------- */

function bindEvents() {
  // Campos del formulario (delegación)
  els.form.addEventListener("input", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input || !state.current) return;

    writeField(state.current, input);

    if (input.dataset.field === "image") renderImagePreview(state.current);

    touch();
  });

  els.form.addEventListener("click", (event) => {
    const uploadButton = event.target.closest("[data-upload]");
    if (!uploadButton || !state.current) return;

    const program = state.current;
    const kind = uploadButton.dataset.upload;
    const field = kind === "image" ? "image" : "pdf";

    requestUpload(kind, (path) => {
      program[field] = path;
      $(`[data-field='${field}']`, els.form).value = path;
      if (kind === "image") renderImagePreview(program);
      touch();
    });
  });

  $$("input[name='pdf-mode']").forEach((radio) => {
    radio.addEventListener("change", () => setPdfMode(radio.value));
  });

  $("#btn-add-pdf").addEventListener("click", () => {
    const program = state.current;
    if (!program) return;

    (program.pdfs ??= []).push({ label: "", url: "" });
    renderPdfRows(program);
    touch();
  });

  // Lista
  els.listSearch.addEventListener("input", () => {
    state.filter.query = els.listSearch.value.trim().toLowerCase();
    renderList();
  });

  els.listCategory.addEventListener("change", () => {
    state.filter.category = els.listCategory.value;
    renderList();
  });

  $("#btn-new").addEventListener("click", addProgram);
  $("#btn-duplicate").addEventListener("click", duplicateProgram);
  $("#btn-delete").addEventListener("click", deleteProgram);

  // Barra superior
  $("#btn-export").addEventListener("click", exportJson);
  $("#btn-import").addEventListener("click", () => {
    els.importPicker.value = "";
    els.importPicker.click();
  });
  els.importPicker.addEventListener("change", () => importJson(els.importPicker.files[0]));
  els.filePicker.addEventListener("change", () => handleUpload(els.filePicker.files[0]));
  els.btnPublish.addEventListener("click", startPublish);
  els.tabPrograms.addEventListener("click", () => showTab("programs"));
  els.tabSite.addEventListener("click", () => showTab("site"));
  els.tabEn.addEventListener("click", () => showTab("en"));
  els.btnGithub.addEventListener("click", () => openGithubDialog());

  // Diálogo de GitHub
  $("#gh-cancel").addEventListener("click", () => ghDialog.close());
  $("#gh-test").addEventListener("click", testGithub);

  $("#gh-disconnect").addEventListener("click", () => {
    github.clearToken();
    $("#gh-token").value = "";
    setFeedback(ghFeedback, "Token eliminado de este navegador.", "ok");
    renderStatus();
  });

  $("#github-form").addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!(await testGithub())) return;

    github.saveConfig(readGithubForm());
    ghDialog.close();
    renderStatus();

    if (anyDirty()) {
      toast("Conectado. Tus cambios siguen sin publicar.");
    } else {
      try {
        await loadFromPublished();
        await loadSiteContent();
        site.render();
        renderAll();
        toast("Conectado. Datos cargados desde GitHub.");
      } catch (error) {
        toast(error.message, "error");
      }
    }
  });

  // Diálogo de publicación
  $("#publish-cancel").addEventListener("click", () => publishDialog.close());
  $("#publish-form").addEventListener("submit", (event) => {
    event.preventDefault();
    publish();
  });

  // Evita perder cambios al cerrar la pestaña
  window.addEventListener("beforeunload", (event) => {
    if (anyDirty()) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
}

/* ---------------------------------------------------------
   Arranque
   --------------------------------------------------------- */

function fillCategorySelects() {
  for (const select of [els.listCategory, $("[data-field='category']", els.form)]) {
    const isFilter = select === els.listCategory;

    select.replaceChildren(
      ...(isFilter ? [el("option", { value: "all" }, "Todas las categorías")] : []),
      ...CATEGORIES.map((category) => el("option", { value: category.id }, category.label))
    );
  }
}

async function start() {
  fillCategorySelects();
  bindEvents();

  try {
    await loadFromPublished();
  } catch (error) {
    els.statusText.textContent = "No se pudo cargar el catálogo";
    els.status.dataset.state = "error";
    els.empty.hidden = false;
    els.empty.textContent = error.message;
    return;
  }

  try {
    await loadSiteContent({ discover: true });
    site.mount({
      nav: els.siteNav,
      editor: els.siteEditor,
      onChange: touchSite,
      requestUpload,
      resolveAsset
    });
  } catch (error) {
    els.tabSite.disabled = true;
    toast(`«Textos y bloques» no está disponible: ${error.message}`, "error", 9000);
  }

  if (!els.tabSite.disabled) {
    try {
      await english.load({ github, siteBase: SITE_BASE });
      english.mount({
        nav: els.enNav,
        editor: els.enEditor,
        onChange: touchSite,
        getPrograms: () => state.programs
      });
      english.markPublished();
      englishReady = true;
    } catch (error) {
      toast(`«Inglés» no está disponible: ${error.message}`, "error", 9000);
    }
  }

  if (!englishReady) els.tabEn.disabled = true;

  renderAll();

  const draft = readDraft();
  const programsDraft = draft && serialize(draft.programs) !== state.baseline ? draft : null;
  const contentDraft = els.tabSite.disabled ? null : site.readDraft();

  if (!programsDraft) localStorage.removeItem(DRAFT_KEY);

  const englishDraft = englishReady ? english.readDraft() : null;

  showDraftBanners({ programsDraft, contentDraft, englishDraft });
}

start();
