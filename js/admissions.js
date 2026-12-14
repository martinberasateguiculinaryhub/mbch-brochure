/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Sección de admisión: contenido según el tipo de formación
   ========================================================= */

import { admissionsContent } from "./data.js";
import { renderList } from "./utils.js";

function createAdmissionSteps(steps = []) {
  return steps
    .map((step, index) => `
      <div class="admissions-step">
        <span class="admissions-step-number">
          ${String(index + 1).padStart(2, "0")}
        </span>
        <h4>${step}</h4>
      </div>
    `)
    .join("");
}

/**
 * Bloque de requisitos o de documentación.
 * - Lista simple, ["texto", …]: una única <ul>.
 * - Lista dividida, [{ title?, items }, …]: un grupo por entrada, con su
 *   título (<h4>) opcional y su <ul> (p. ej. Nacional / Internacional).
 */
function createListBlock(block = []) {
  if (block.every((entry) => typeof entry === "string")) {
    return renderList(block);
  }

  return block
    .map((entry) => (typeof entry === "string" ? { items: [entry] } : entry))
    .map(({ title = "", items = [] }) =>
      `<div class="admissions-group">${title ? `<h4>${title}</h4>` : ""}${renderList(items)}</div>`
    )
    .join("");
}

/** Requisitos en columnas (Formación Profesional: Grado Medio / Grado Superior). */
function createColumns(groups = []) {
  const columns = groups
    .map(({ title = "", items = [] }) =>
      `<div class="fp-access-column">${title ? `<h4>${title}</h4>` : ""}${renderList(items)}</div>`
    )
    .join("");

  return `<div class="fp-access-grid">${columns}</div>`;
}

let currentCategory = "master";

/** Vuelve a pintar la categoría visible (al cambiar de idioma). */
export function refreshAdmissions() {
  updateAdmissionsContent(currentCategory);
}

export function updateAdmissionsContent(category) {
  currentCategory = category;
  const stepsContainer = document.querySelector("#admissions-steps-content");
  const accessContainer = document.querySelector("#admissions-access-content");
  const documentsContainer = document.querySelector("#admissions-documents-content");
  const content = admissionsContent[category];

  if (!stepsContainer || !accessContainer || !documentsContainer || !content) {
    return;
  }

  // wrapLists: Formación Profesional se pintó siempre dentro de una lista (<ul><li>…); se mantiene.
  const wrap = (html) => (content.wrapLists ? renderList([html]) : html);

  stepsContainer.innerHTML = createAdmissionSteps(content.steps);
  accessContainer.innerHTML = wrap(
    content.accessLayout === "columns"
      ? createColumns(content.access)
      : createListBlock(content.access)
  );
  documentsContainer.innerHTML = wrap(createListBlock(content.documents));
}
