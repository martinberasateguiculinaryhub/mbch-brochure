/* =========================================================
   MBCH · Gestor de programas
   Esquema: valores por defecto, limpieza, validación y diferencias.

   Es la única parte del panel que "conoce" la forma de un programa.
   Debe mantenerse alineado con la cabecera de js/data.js.
   ========================================================= */

import { categories } from "../js/data.js";

export const CATEGORIES = categories;
export const CATEGORY_IDS = categories.map((category) => category.id);

/** Orden canónico de claves: así los cambios en Git se ven limpios. */
const KEY_ORDER = [
  "id", "title", "category", "fecha", "area", "duration", "modality",
  "image", "pdf", "pdfs", "summary", "highlights", "careerPaths",
  "requirements", "ctaLabel", "ctaUrl", "video"
];

/** Texto opcional: si queda vacío, la clave no se guarda. */
const OPTIONAL_TEXT = ["image", "pdf", "ctaLabel", "ctaUrl", "video", "requirements"];
const LIST_FIELDS = ["highlights", "careerPaths"];

export const categoryLabel = (id) =>
  categories.find((category) => category.id === id)?.label ?? id ?? "";

export function emptyProgram(category = CATEGORY_IDS[0]) {
  return {
    id: "",
    title: "",
    category,
    fecha: "",
    area: "",
    duration: "",
    modality: ["Presencial"],
    image: "",
    pdf: "",
    summary: "",
    highlights: [],
    careerPaths: [],
    requirements: ""
  };
}

const text = (value) => (typeof value === "string" ? value.trim() : "");

const cleanList = (value) =>
  (Array.isArray(value) ? value : [])
    .map((item) => String(item ?? "").trim())
    .filter(Boolean);

/** Copia lista para guardar: sin vacíos, sin espacios sobrantes, en orden canónico. */
export function cleanProgram(program) {
  const source = { ...program };
  const out = {};

  for (const key of ["id", "title", "category", "fecha", "area", "duration"]) {
    out[key] = text(source[key]);
  }

  out.modality = cleanList(source.modality);

  for (const key of OPTIONAL_TEXT) {
    const value = text(source[key]);
    if (value) out[key] = value;
  }

  const pdfs = (Array.isArray(source.pdfs) ? source.pdfs : [])
    .map((pdf) => ({ label: text(pdf?.label), url: text(pdf?.url) }))
    .filter((pdf) => pdf.label || pdf.url);

  if (pdfs.length) {
    out.pdfs = pdfs;
    delete out.pdf; // con `pdfs`, `pdf` no se usa (ver cabecera de data.js)
  }

  out.summary = text(source.summary);

  for (const key of LIST_FIELDS) {
    out[key] = cleanList(source[key]);
  }

  // Claves que este panel no conoce: se conservan tal cual.
  const extras = {};
  for (const [key, value] of Object.entries(source)) {
    if (!KEY_ORDER.includes(key)) extras[key] = value;
  }

  const ordered = {};
  for (const key of KEY_ORDER) {
    if (key in out) ordered[key] = out[key];
  }

  return { ...ordered, ...extras };
}

export function serialize(programs) {
  return JSON.stringify(programs.map(cleanProgram), null, 2) + "\n";
}

/* ---------------------------------------------------------
   Validación
   Error  → bloquea la publicación (la web lo ignoraría o fallaría).
   Aviso  → se publica, pero la ficha quedará incompleta.
   --------------------------------------------------------- */

export const isHttpUrl = (value) => {
  try {
    const { protocol } = new URL(value);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
};

const isPdf = (value) => value.toLowerCase().endsWith(".pdf");

export function validateProgram(program, allPrograms) {
  const p = cleanProgram(program);
  const issues = [];
  const error = (field, message) => issues.push({ level: "error", field, message });
  const warn = (field, message) => issues.push({ level: "warn", field, message });

  if (!p.id) {
    error("id", "El identificador es obligatorio.");
  } else if (allPrograms.filter((other) => text(other.id) === p.id).length > 1) {
    error("id", "Ya existe otro programa con este identificador.");
  }

  if (!p.title) error("title", "El título es obligatorio.");

  if (!CATEGORY_IDS.includes(p.category)) {
    error("category", "Elige una categoría válida.");
  }

  if (p.ctaUrl && !isHttpUrl(p.ctaUrl)) {
    error("ctaUrl", "Debe ser una URL completa que empiece por https://");
  }

  if (p.video && !isHttpUrl(p.video)) {
    error("video", "Debe ser una URL completa que empiece por https://");
  }

  if (p.pdf && !isPdf(p.pdf)) {
    error("pdf", "La ruta debe terminar en .pdf (si no, la web no muestra el botón).");
  }

  (p.pdfs ?? []).forEach((pdf, index) => {
    if (!pdf.url || !isPdf(pdf.url)) {
      error("pdfs", `PDF ${index + 1}: la ruta debe terminar en .pdf.`);
    }
  });

  if ((p.pdfs ?? []).length > 1 && p.pdfs.some((pdf) => !pdf.label)) {
    warn("pdfs", "Con varios PDFs conviene ponerle nombre a cada uno (p. ej. Presencial / Online).");
  }

  if (p.ctaLabel && !p.ctaUrl) {
    warn("ctaLabel", "Sin URL, el botón «Solicitar información» no se mostrará.");
  }

  if (!p.image) warn("image", "Sin imagen se mostrará el marcador de Martín Berasategui Culinary Hub.");
  if (!p.summary) warn("summary", "La ficha no tiene resumen.");
  if (!p.highlights.length) warn("highlights", "No hay «¿Qué aprenderás?»: ese bloque no se mostrará.");
  if (!p.careerPaths.length) warn("careerPaths", "No hay salidas profesionales: ese bloque no se mostrará.");
  if (!p.fecha) warn("fecha", "Sin fecha, la ficha mostrará «Por definir».");
  if (!p.duration) warn("duration", "Sin duración, la ficha mostrará «Por definir».");

  return issues;
}

/* ---------------------------------------------------------
   Diferencias entre la versión publicada y la actual
   --------------------------------------------------------- */

export function diffPrograms(before, after) {
  const a = before.map(cleanProgram);
  const b = after.map(cleanProgram);
  const byId = (list) => new Map(list.map((program) => [program.id, program]));
  const oldMap = byId(a);
  const newMap = byId(b);

  const added = b.filter((program) => !oldMap.has(program.id));
  const removed = a.filter((program) => !newMap.has(program.id));
  const changed = b.filter(
    (program) =>
      oldMap.has(program.id) &&
      JSON.stringify(oldMap.get(program.id)) !== JSON.stringify(program)
  );

  const commonOld = a.filter((program) => newMap.has(program.id)).map((program) => program.id);
  const commonNew = b.filter((program) => oldMap.has(program.id)).map((program) => program.id);
  const reordered = commonOld.join("\n") !== commonNew.join("\n");

  return {
    added,
    removed,
    changed,
    reordered,
    total: added.length + removed.length + changed.length + (reordered ? 1 : 0)
  };
}

/** Nombre de archivo seguro para subir: sin tildes, espacios ni símbolos. */
export function slugifyFilename(name) {
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";

  const slug = base
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "archivo";

  return ext ? `${slug}.${ext}` : slug;
}
