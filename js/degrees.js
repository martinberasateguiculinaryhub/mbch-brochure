/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Popup "Explorar titulaciones": selector de categoría,
   diplomas y visor ampliado (lightbox)

   La apertura y el cierre del popup los gestiona dialogs.js.
   ========================================================= */

import { degreesContent } from "./data.js";
import { escapeHTML } from "./utils.js";
import { t } from "./i18n.js";

function createDiplomaCard(diploma) {
  return `
    <article class="degree-preview-card">
      <div class="degree-preview-image">
        <img
          src="${escapeHTML(diploma.image)}"
          alt="${escapeHTML(diploma.alt)}"
          class="degree-document-image"
          data-full-image="${escapeHTML(diploma.image)}"
          data-full-alt="${escapeHTML(diploma.alt)}"
          role="button"
          tabindex="0"
          aria-label="${escapeHTML(t("diploma.zoom"))}"
        >
      </div>

      <div class="degree-preview-info">
        <h4>${escapeHTML(diploma.title)}</h4>
        <p>${escapeHTML(diploma.description)}</p>
      </div>
    </article>
  `;
}

export function initDegrees() {
  const categorySelect = document.querySelector("#degrees-category-select");
  const categoryTitle = document.querySelector("#degrees-category-title");
  const categoryDescription = document.querySelector("#degrees-category-description");
  const previewGrid = document.querySelector("#degrees-preview-grid");

  const lightbox = document.querySelector("#diploma-lightbox");
  const lightboxImage = document.querySelector("#diploma-lightbox-image");
  const lightboxClose = lightbox?.querySelector(".diploma-lightbox-close");

  if (!categorySelect || !previewGrid) return { refresh() {} };

  /* ---- Diplomas ---- */

  function renderDegreesContent(category) {
    const content = degreesContent[category];

    if (!content) return;

    categoryTitle.textContent = content.title;
    categoryDescription.textContent = content.description;
    previewGrid.innerHTML = content.diplomas.map(createDiplomaCard).join("");
  }

  categorySelect.addEventListener("change", (event) => {
    renderDegreesContent(event.target.value);
  });

  renderDegreesContent(categorySelect.value);

  // Al cambiar de idioma se vuelven a pintar los diplomas de la categoría elegida.
  const api = { refresh: () => renderDegreesContent(categorySelect.value) };

  /* ---- Lightbox ---- */

  if (!lightbox || !lightboxImage) return api;

  function openDiploma(image) {
    lightboxImage.src = image.dataset.fullImage || image.src;
    lightboxImage.alt = image.dataset.fullAlt || image.alt;

    lightbox.classList.add("active");
    lightbox.setAttribute("aria-hidden", "false");
    lightboxClose?.focus();
  }

  function closeDiploma() {
    lightbox.classList.remove("active");
    lightbox.setAttribute("aria-hidden", "true");
    lightboxImage.src = "";
  }

  // Delegación de eventos: los diplomas se regeneran al cambiar de categoría.
  previewGrid.addEventListener("click", (event) => {
    const image = event.target.closest(".degree-document-image");

    if (image) {
      openDiploma(image);
    }
  });

  previewGrid.addEventListener("keydown", (event) => {
    const image = event.target.closest(".degree-document-image");

    if (image && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      openDiploma(image);
    }
  });

  lightboxClose?.addEventListener("click", closeDiploma);

  // Clic fuera de la imagen
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) {
      closeDiploma();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && lightbox.classList.contains("active")) {
      closeDiploma();
    }
  });

  return api;
}
