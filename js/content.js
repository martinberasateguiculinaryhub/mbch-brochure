/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Textos, imágenes y enlaces editables desde el panel (admin/)

   El HTML de index.html es el contenido por defecto. Cada elemento
   editable lleva una marca (data-cms, data-cms-img, data-cms-href,
   data-cms-src, data-cms-content). Lo que se cambia desde el panel
   se guarda en data/content.json y se aplica aquí al cargar:

   {
     "version": 1,
     "fields":      { "hero.02": "Texto con <strong>negrita</strong>",
                      "culture.img01": { "src": "./assets/images/x.jpg", "alt": "…" },
                      "experience.link01": "https://…" },
     "backgrounds": { "hero": "./assets/images/x.jpg", "careers": "…" },
     "degrees":     { "master": { title, description, diplomas: […] } },
     "admissions":  { "master": { steps, access, documents } }
   }

   Si el archivo no existe o falla, la web se muestra con el
   contenido por defecto.
   ========================================================= */

import { sanitizeToFragment, htmlToPlainText } from "./sanitize.js";
import { isSafeExternalUrl } from "./utils.js";

const CONTENT_URL = "./data/content.json";
const PLAIN_TEXT_TAGS = new Set(["TITLE", "OPTION"]);

export async function loadContent() {
  try {
    const response = await fetch(CONTENT_URL, { cache: "no-cache" });

    if (!response.ok) return {};

    const data = await response.json();

    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

/** Ruta de imagen propia (./assets/…) o URL https; nunca javascript: ni data:. */
export function isSafeImagePath(value) {
  if (typeof value !== "string") return false;

  const path = value.trim();

  if (!path || /[\s"'()\\<>]/.test(path)) return false;

  return isSafeExternalUrl(path) || /^(\.\/|\/)?[\w./%-]+$/.test(path);
}

function setText(element, html) {
  if (PLAIN_TEXT_TAGS.has(element.tagName)) {
    element.textContent = htmlToPlainText(html);
    return;
  }

  // Se conserva la flecha decorativa final (↗) de enlaces y botones.
  const arrow = [...element.children].find(
    (child) => child.tagName === "SPAN" && child.getAttribute("aria-hidden") === "true"
  );

  [...element.childNodes].forEach((node) => {
    if (node !== arrow) node.remove();
  });

  element.insertBefore(sanitizeToFragment(html), arrow ?? null);
}

function applyImage(element, value) {
  if (!value || typeof value !== "object") return;

  if (isSafeImagePath(value.src)) {
    element.removeAttribute("srcset");
    element.setAttribute("src", value.src);
  }

  if (typeof value.alt === "string") element.setAttribute("alt", value.alt);
}

function applyBackground(name, path) {
  if (!isSafeImagePath(path)) return;

  const url = new URL(path, document.baseURI).href;

  document.documentElement.style.setProperty(`--cms-${name}-image`, `url("${url}")`);
}

export function applyContent(content = {}) {
  const fields = content.fields && typeof content.fields === "object" ? content.fields : {};

  document.querySelectorAll("[data-cms]").forEach((element) => {
    const value = fields[element.dataset.cms];

    if (typeof value === "string") setText(element, value);
  });

  document.querySelectorAll("[data-cms-img]").forEach((element) => {
    applyImage(element, fields[element.dataset.cmsImg]);
  });

  document.querySelectorAll("[data-cms-href]").forEach((element) => {
    const value = fields[element.dataset.cmsHref];

    if (isSafeExternalUrl(value)) element.setAttribute("href", value);
  });

  document.querySelectorAll("[data-cms-src]").forEach((element) => {
    const value = fields[element.dataset.cmsSrc];

    if (isSafeExternalUrl(value) && value.startsWith("https://")) element.setAttribute("src", value);
  });

  document.querySelectorAll("[data-cms-content]").forEach((element) => {
    const value = fields[element.dataset.cmsContent];

    if (typeof value === "string") element.setAttribute("content", value);
  });

  if (content.backgrounds && typeof content.backgrounds === "object") {
    applyBackground("hero", content.backgrounds.hero);
    applyBackground("careers", content.backgrounds.careers);
  }
}

/** Quita la ocultación temporal del primer pintado (ver <head>). */
export function revealPage() {
  document.documentElement.classList.remove("cms-pending");
}
