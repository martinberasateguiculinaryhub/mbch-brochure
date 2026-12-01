/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Interactive brochure
   Punto de entrada: arranca cada módulo

   js/
   ├─ app.js         → este archivo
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

import { categories, loadPrograms, applyDataOverrides } from "./data.js";
import { loadContent, applyContent, revealPage } from "./content.js";
import { initNavigation } from "./navigation.js";
import { initDialogs } from "./dialogs.js";
import { initCatalog } from "./catalog.js";
import { initDegrees } from "./degrees.js";
import { updateAdmissionsContent } from "./admissions.js";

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

async function init() {
  // El catálogo y los ajustes del panel se piden a la vez.
  const [programsResult, contentResult] = await Promise.allSettled([loadPrograms(), loadContent()]);

  if (programsResult.status === "rejected") {
    // La web sigue funcionando sin catálogo: se muestra el estado vacío.
    console.error(programsResult.reason);
  }

  const content = contentResult.status === "fulfilled" ? contentResult.value : {};

  applyDataOverrides(content);
  applyContent(content);
  revealPage();

  const catalog = initCatalog();

  initCategoryCards(catalog);
  updateAdmissionsContent("master");
  initDegrees();
  initDialogs();
  initNavigation();
}

init();
