/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Idioma de la web (español por defecto, inglés)

   - El HTML y data.js están en español: son el contenido por defecto.
   - La traducción al inglés vive en archivos aparte (no toca el español):
       data/content.en.json   textos, atributos, titulaciones y admisión
       data/programs.en.json  catálogo de programas, por id
   - Aquí: idioma elegido, cadenas de la interfaz que genera JavaScript
     y carga de las traducciones.
   ========================================================= */

export const LANGUAGES = ["es", "en"];
export const DEFAULT_LANGUAGE = "es";

const STORAGE_KEY = "mbch-lang";

/** Idioma guardado; si no hay, el del navegador (inglés si empieza por «en»). */
export function detectLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (LANGUAGES.includes(saved)) return saved;
  } catch {
    /* almacenamiento bloqueado: se usa el del navegador */
  }

  return (navigator.language || "").toLowerCase().startsWith("en") ? "en" : DEFAULT_LANGUAGE;
}

export function rememberLanguage(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* solo es una comodidad */
  }
}

let current = DEFAULT_LANGUAGE;

export const getLanguage = () => current;

export function setCurrentLanguage(lang) {
  current = LANGUAGES.includes(lang) ? lang : DEFAULT_LANGUAGE;
  document.documentElement.lang = current;

  return current;
}

/* ---------------------------------------------------------
   Cadenas de la interfaz que genera JavaScript
   --------------------------------------------------------- */

const UI = {
  es: {
    "category.master": "Másteres",
    "category.grado": "Grado universitario",
    "category.fp": "Formación profesional",
    "category.fallback": "Programa",
    "modality.ask": "Consultar modalidad",
    "card.logo": "Martín Berasategui<br>Culinary Hub",
    "card.discover": "Descubrir",
    "card.aria": "Ver detalles de {title}",
    "grid.count": "{count} programas encontrados",
    "cta.default": "Solicitar información",
    "pdf.label": "Ficha completa · {label}",
    "pdf.open": "Abrir ficha completa",
    "pdf.aria.label": "Abrir ficha completa de {title}, modalidad {label}, en PDF",
    "pdf.aria": "Abrir ficha completa de {title} en PDF",
    "detail.start": "Fecha de Inicio",
    "detail.duration": "Duración",
    "detail.modality": "Modalidad",
    "detail.area": "Área de conocimiento",
    "detail.tbd": "Por definir",
    "detail.learn.eyebrow": "01 / Formación",
    "detail.learn": "¿Qué aprenderás?",
    "detail.careers.eyebrow": "02 / Desarrollo profesional",
    "detail.careers": "Salidas profesionales",
    "detail.requirements.eyebrow": "03 / Admisión",
    "detail.requirements": "Requisitos de acceso",
    "detail.video.eyebrow": "Descubre el programa",
    "detail.video": "Ver vídeo",
    "detail.next": "Da el siguiente paso",
    "detail.next.text": "Descubre más sobre este programa.",
    "diploma.zoom": "Ampliar diploma",
    "menu.open": "Abrir menú",
    "menu.close": "Cerrar menú"
  },
  en: {
    "category.master": "Master's degrees",
    "category.grado": "Bachelor's degree",
    "category.fp": "Vocational training",
    "category.fallback": "Program",
    "modality.ask": "Ask about format",
    "card.logo": "Martín Berasategui<br>Culinary Hub",
    "card.discover": "Discover",
    "card.aria": "View details of {title}",
    "grid.count": "{count} programs found",
    "cta.default": "Request information",
    "pdf.label": "Full brochure · {label}",
    "pdf.open": "Open full brochure",
    "pdf.aria.label": "Open the full brochure of {title}, {label} format, as a PDF",
    "pdf.aria": "Open the full brochure of {title} as a PDF",
    "detail.start": "Start date",
    "detail.duration": "Duration",
    "detail.modality": "Format",
    "detail.area": "Area of knowledge",
    "detail.tbd": "To be confirmed",
    "detail.learn.eyebrow": "01 / Training",
    "detail.learn": "What will you learn?",
    "detail.careers.eyebrow": "02 / Professional development",
    "detail.careers": "Career paths",
    "detail.requirements.eyebrow": "03 / Admissions",
    "detail.requirements": "Entry requirements",
    "detail.video.eyebrow": "Discover the program",
    "detail.video": "Watch video",
    "detail.next": "Take the next step",
    "detail.next.text": "Find out more about this program.",
    "diploma.zoom": "Enlarge diploma",
    "menu.open": "Open menu",
    "menu.close": "Close menu"
  }
};

/** Cadena de la interfaz en el idioma actual: t("card.aria", { title }). */
export function t(key, vars = {}) {
  const text = UI[current]?.[key] ?? UI[DEFAULT_LANGUAGE][key] ?? key;

  return text.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? "");
}

/* ---------------------------------------------------------
   Traducciones (archivos JSON)
   --------------------------------------------------------- */

const FILES = {
  en: { content: "./data/content.en.json", programs: "./data/programs.en.json" }
};

const cache = new Map();

async function fetchJson(url) {
  try {
    const response = await fetch(url, { cache: "no-cache" });

    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/** Devuelve { content, programs } del idioma pedido, o null para el español. */
export async function loadTranslations(lang) {
  const files = FILES[lang];

  if (!files) return null;

  if (!cache.has(lang)) {
    const [content, programs] = await Promise.all([fetchJson(files.content), fetchJson(files.programs)]);

    cache.set(lang, { content: content ?? {}, programs: programs ?? {} });
  }

  return cache.get(lang);
}
