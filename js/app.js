/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Interactive brochure
   Punto de entrada: arranca cada módulo

   js/
   ├─ app.js         → este archivo
   ├─ i18n.js        → idioma (ES/EN), cadenas de la interfaz y carga de traducciones
   ├─ content.js     → textos, imágenes y enlaces editados desde admin/ (data/content.json)
   ├─ sanitize.js    → saneado del HTML de los textos
   ├─ data.js        → contenido (titulaciones, admisión) y carga de data/programs.json
   ├─ utils.js       → escapeHTML, validación de URLs, listas
   ├─ dialogs.js     → apertura/cierre de todos los popups
   ├─ navigation.js  → menú móvil y enlace activo
   ├─ catalog.js     → buscador, filtros, tarjetas y ficha de programa
   ├─ admissions.js  → proceso, requisitos y documentación
   └─ degrees.js     → popup de titulaciones y lightbox
   ========================================================= */

import { categories, loadPrograms, applyDataOverrides, setProgramTranslations, setCategoryLabels, getAvailableCategories } from "./data.js";
import { loadContent, applyContent, mergeContent, revealPage } from "./content.js";
import {
  LANGUAGES,
  detectLanguage,
  rememberLanguage,
  setCurrentLanguage,
  loadTranslations,
  t
} from "./i18n.js";
import { initNavigation } from "./navigation.js";
import { initDialogs } from "./dialogs.js";
import { initCatalog } from "./catalog.js";
import { initDegrees } from "./degrees.js";
import { updateAdmissionsContent, refreshAdmissions } from "./admissions.js";

/**
 * Tarjetas "Másteres / Grado / Ciclos formativos" de la sección Formación:
 * filtran el catálogo y adaptan el contenido de la sección de admisión.
 * El enlace sigue desplazando la página hasta #program-browser.
 */
function initCategoryCards(catalog) {
  document.querySelectorAll(".category-card[data-category]").forEach((card) => {
    card.addEventListener("click", () => {
      const category = card.dataset.category;

      if (!categories.some((item) => item.id === category)) return;

      catalog.setCategory(category);
      updateAdmissionsContent(category);
    });
  });
}

/* ---------------------------------------------------------
   Idioma
   --------------------------------------------------------- */

const modules = { catalog: null, degrees: null };
let spanishContent = {};

/**
 * Oculta las categorías sin programas en el idioma actual (filtros, tarjetas y
 * selector de titulaciones) y reajusta lo que estuviera seleccionado.
 */
function syncCategoryAvailability() {
  const available = getAvailableCategories();
  const isAvailable = (category) => !category || category === "all" || available.has(category);

  document.querySelectorAll("[data-filter], .category-card[data-category]").forEach((node) => {
    node.hidden = !isAvailable(node.dataset.filter ?? node.dataset.category);
  });

  const select = document.querySelector("#degrees-category-select");

  if (select) {
    select.querySelectorAll("option").forEach((option) => {
      option.hidden = !isAvailable(option.value);
      option.disabled = !isAvailable(option.value);
    });

    if (!isAvailable(select.value)) select.value = [...available][0] ?? "master";
  }

  if (modules.catalog && !isAvailable(modules.catalog.getCategory())) modules.catalog.setCategory("all");
}

/**
 * Aplica un idioma sin recargar: textos marcados, catálogo, titulaciones,
 * admisión y etiquetas. El español es el contenido por defecto; el inglés
 * se superpone con data/content.en.json y data/programs.en.json.
 */
async function applyLanguage(lang) {
  const translations = await loadTranslations(lang);

  setCurrentLanguage(lang);
  setCategoryLabels(t);
  setProgramTranslations(translations?.programs ?? null);

  const content = mergeContent(spanishContent, translations?.content ?? null);

  applyDataOverrides(content);
  applyContent(content);

  document.querySelectorAll("[data-lang]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.lang === lang));
  });

  syncCategoryAvailability();

  modules.catalog?.refresh();
  modules.degrees?.refresh();
  refreshAdmissions();

  document.dispatchEvent(new CustomEvent("langchange", { detail: { lang } }));
}

function initLanguageSwitch() {
  document.querySelectorAll("[data-lang]").forEach((button) => {
    button.addEventListener("click", async () => {
      const lang = button.dataset.lang;

      if (!LANGUAGES.includes(lang) || button.getAttribute("aria-pressed") === "true") return;

      rememberLanguage(lang);
      await applyLanguage(lang);
    });
  });
}

async function init() {
  // El catálogo y los ajustes del panel se piden a la vez.
  const [programsResult, contentResult] = await Promise.allSettled([loadPrograms(), loadContent()]);

  if (programsResult.status === "rejected") {
    // La web sigue funcionando sin catálogo: se muestra el estado vacío.
    console.error(programsResult.reason);
  }

  spanishContent = contentResult.status === "fulfilled" ? contentResult.value : {};

  const catalog = initCatalog();

  modules.catalog = catalog;
  initCategoryCards(catalog);
  modules.degrees = initDegrees();
  initDialogs();
  initNavigation();
  initLanguageSwitch();

  await applyLanguage(detectLanguage());
  revealPage();
}

init();
