/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Interactive brochure
   Punto de entrada: arranca cada módulo

   js/
   ├─ app.js         → este archivo
   ├─ data.js        → contenido (titulaciones, admisión) y carga de data/programs.json
   ├─ utils.js       → escapeHTML, validación de URLs, listas
   ├─ dialogs.js     → apertura/cierre de todos los popups
   ├─ navigation.js  → menú móvil y enlace activo
   ├─ catalog.js     → buscador, filtros, tarjetas y ficha de programa
   ├─ admissions.js  → proceso, requisitos y documentación
   └─ degrees.js     → popup de titulaciones y lightbox
   ========================================================= */

import { categories, loadPrograms } from "./data.js";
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
  try {
    await loadPrograms();
  } catch (error) {
    // La web sigue funcionando sin catálogo: se muestra el estado vacío.
    console.error(error);
  }

  const catalog = initCatalog();

  initCategoryCards(catalog);
  updateAdmissionsContent("master");
  initDegrees();
  initDialogs();
  initNavigation();
}

init();
