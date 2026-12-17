/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Catálogo académico: buscador, filtros, tarjetas y ficha del programa
   ========================================================= */

import { categories, getProgram, filterPrograms } from "./data.js";
import { escapeHTML, isSafeExternalUrl, renderList } from "./utils.js";
import { openDialog } from "./dialogs.js";
import { t } from "./i18n.js";

const state = {
  category: "all",
  query: ""
};

/* ---------------------------------------------------------
   Helpers
   --------------------------------------------------------- */

function getCategoryLabel(categoryId) {
  return categories.find((item) => item.id === categoryId)?.label ?? t("category.fallback");
}

function getModalityLabel(program) {
  if (!Array.isArray(program.modality)) {
    return program.modality || t("modality.ask");
  }

  return program.modality.length
    ? program.modality.join(" · ")
    : t("modality.ask");
}

function getImageMarkup(program) {
  if (!program.image) {
    return `
      <div class="program-card-image-placeholder">
        <span>${t("card.logo")}</span>
      </div>
    `;
  }

  return `
    <img
      src="${escapeHTML(program.image)}"
      alt="${escapeHTML(program.title)}"
      loading="lazy"
    >
  `;
}

/** Botón de llamada a la acción del programa (ficha y barra fija). */
function createCtaLink(program) {
  return `
    <a
      class="button button-primary"
      href="${escapeHTML(program.ctaUrl)}"
      target="_blank"
      rel="noopener noreferrer"
    >
      ${escapeHTML(program.ctaLabel || t("cta.default"))}
      <span aria-hidden="true">↗</span>
    </a>
  `;
}

const isPdfPath = (value) =>
  typeof value === "string" &&
  value.trim() !== "" &&
  value.toLowerCase().endsWith(".pdf");

/**
 * Lista de PDFs del programa: [{ label, url }].
 * - Con `pdfs` (un PDF por modalidad): un botón por entrada.
 * - Con `pdf` (un único PDF): un solo botón sin etiqueta.
 */
function getPdfLinks(program) {
  if (Array.isArray(program.pdfs)) {
    return program.pdfs.filter((pdf) => isPdfPath(pdf?.url));
  }

  return isPdfPath(program.pdf) ? [{ label: "", url: program.pdf }] : [];
}

/** Botón de descarga de PDF (uno por modalidad cuando hay varias). */
function createPdfLink(program, pdf) {
  const text = pdf.label
    ? t("pdf.label", { label: pdf.label })
    : t("pdf.open");
  const ariaLabel = pdf.label
    ? t("pdf.aria.label", { title: program.title, label: pdf.label })
    : t("pdf.aria", { title: program.title });

  return `
    <a
      class="program-detail-pdf"
      href="${escapeHTML(pdf.url)}"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="${escapeHTML(ariaLabel)}"
    >
      ${escapeHTML(text)}
      <span aria-hidden="true">↗</span>
    </a>
  `;
}

/* ---------------------------------------------------------
   Tarjeta del catálogo
   --------------------------------------------------------- */

function createProgramCard(program) {
  const title = escapeHTML(program.title);
  const category = escapeHTML(getCategoryLabel(program.category));
  const area = escapeHTML(program.area || "");
  const modality = escapeHTML(getModalityLabel(program));

  return `
    <article
      class="program-card"
      data-program-id="${escapeHTML(program.id)}"
    >
      <button
        class="program-card-button"
        type="button"
        data-open-program="${escapeHTML(program.id)}"
        aria-label="${escapeHTML(t("card.aria", { title: program.title }))}"
      >
        <div class="program-card-image">
          ${getImageMarkup(program)}
          <span class="program-card-category">${category}</span>
        </div>

        <div class="program-card-body">
          ${area ? `<span class="program-card-area">${area}</span>` : ""}

          <h4 class="program-card-title">${title}</h4>
          <span class="program-card-footer">
            <span class="program-card-modality">${modality}</span>
            <span class="program-card-link">
              ${t("card.discover")} <span aria-hidden="true">↗</span>
            </span>
          </span>
        </div>
      </button>
    </article>
  `;
}

/* ---------------------------------------------------------
   Ficha de detalle del programa
   --------------------------------------------------------- */

function createProgramDetail(program) {
  const image = program.image
    ? `
      <div class="program-detail-media">
        <img
          class="program-detail-image"
          src="${escapeHTML(program.image)}"
          alt="${escapeHTML(program.title)}"
        >
      </div>
    `
    : "";

  const highlights = renderList(program.highlights);
  const careerPaths = renderList(program.careerPaths);
  const hasCta = isSafeExternalUrl(program.ctaUrl);

  const pdfLinks = getPdfLinks(program);

  return `
    <article class="program-detail-content">

      ${image}

      <header class="program-detail-header">
        <p class="program-detail-category">
          <span class="program-detail-category-dot"></span>
          ${escapeHTML(getCategoryLabel(program.category))}
          ${program.area ? `
            <span class="program-detail-category-separator">/</span>
            ${escapeHTML(program.area)}
          ` : ""}
        </p>

        <h2 class="program-detail-title" id="dialog-title">
          ${escapeHTML(program.title)}
        </h2>

        ${program.summary ? `
          <p class="program-detail-summary">
            ${escapeHTML(program.summary)}
          </p>
        ` : ""}
      </header>

      <div class="program-detail-meta">
        <div class="program-detail-meta-item">
          <span class="program-detail-meta-label">${t("detail.start")}</span>
          <strong>${escapeHTML(program.fecha || t("detail.tbd"))}</strong>
        </div>

        <div class="program-detail-meta-item">
          <span class="program-detail-meta-label">${t("detail.duration")}</span>
          <strong>${escapeHTML(program.duration || t("detail.tbd"))}</strong>
        </div>

        <div class="program-detail-meta-item">
          <span class="program-detail-meta-label">${t("detail.modality")}</span>
          <strong>${escapeHTML(getModalityLabel(program))}</strong>
        </div>

        <div class="program-detail-meta-item">
          <span class="program-detail-meta-label">${t("detail.area")}</span>
          <strong>${escapeHTML(program.area || t("detail.tbd"))}</strong>
        </div>
      </div>

      ${highlights ? `
        <section class="program-detail-section">
          <p class="program-detail-eyebrow">${t("detail.learn.eyebrow")}</p>
          <h3>${t("detail.learn")}</h3>
          ${highlights}
        </section>
      ` : ""}

      ${careerPaths ? `
        <section class="program-detail-section">
          <p class="program-detail-eyebrow">${t("detail.careers.eyebrow")}</p>
          <h3>${t("detail.careers")}</h3>
          ${careerPaths}
        </section>
      ` : ""}

      ${program.requirements ? `
        <section class="program-detail-section">
          <p class="program-detail-eyebrow">${t("detail.requirements.eyebrow")}</p>
          <h3>${t("detail.requirements")}</h3>
          <p>${escapeHTML(program.requirements)}</p>
        </section>
      ` : ""}

      ${isSafeExternalUrl(program.video) ? `
        <section class="program-detail-section">
          <p class="program-detail-eyebrow">${t("detail.video.eyebrow")}</p>
          <a
            class="text-link"
            href="${escapeHTML(program.video)}"
            target="_blank"
            rel="noopener noreferrer"
          >
            ${t("detail.video")} <span aria-hidden="true">↗</span>
          </a>
        </section>
      ` : ""}

      ${pdfLinks.length ? `
        <section class="program-detail-section program-detail-pdf-section">
          ${pdfLinks.map((pdf) => createPdfLink(program, pdf)).join("")}
        </section>
      ` : ""}

      ${hasCta ? `
        <footer class="program-detail-cta">
          <div class="program-detail-cta-copy">
            <p>${t("detail.next")}</p>
            <span>${t("detail.next.text")}</span>
          </div>

          ${createCtaLink(program)}
        </footer>
      ` : ""}
    </article>
  `;
}

/* ---------------------------------------------------------
   Inicialización
   --------------------------------------------------------- */

export function initCatalog() {
  const programGrid = document.querySelector("#program-grid");
  const programSearch = document.querySelector("#program-search");
  const categoryFilters = document.querySelector("#category-filters");
  const emptyState = document.querySelector("#empty-state");

  const programDialog = document.querySelector("#program-dialog");
  const programDetail = document.querySelector("#program-detail");
  const programStickyCta = document.querySelector("#program-sticky-cta");

  /* ---- Render ---- */

  function renderPrograms() {
    if (!programGrid) return;

    const filteredPrograms = filterPrograms(state);

    programGrid.innerHTML = filteredPrograms.map(createProgramCard).join("");

    if (emptyState) {
      emptyState.hidden = filteredPrograms.length > 0;
    }

    programGrid.setAttribute(
      "aria-label",
      t("grid.count", { count: filteredPrograms.length })
    );
  }

  function updateFilterButtons() {
    categoryFilters?.querySelectorAll("[data-filter]").forEach((button) => {
      const isActive = button.dataset.filter === state.category;

      button.classList.toggle("active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });
  }

  /* ---- Buscador y filtros ---- */

  programSearch?.addEventListener("input", (event) => {
    state.query = event.target.value;
    renderPrograms();
  });

  categoryFilters?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter]");

    if (button) {
      setCategory(button.dataset.filter);
    }
  });

  /* ---- Ficha del programa ---- */

  function openProgram(programId) {
    const program = getProgram(programId);

    if (!program || !programDialog || !programDetail) return;

    programDetail.innerHTML = createProgramDetail(program);

    if (programStickyCta) {
      const hasCta = isSafeExternalUrl(program.ctaUrl);

      programStickyCta.innerHTML = hasCta ? createCtaLink(program) : "";
      programStickyCta.hidden = !hasCta;
    }

    openDialog(programDialog);
  }

  programGrid?.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-open-program]");

    if (trigger) {
      openProgram(trigger.dataset.openProgram);
    }
  });

  // El cierre (botón, backdrop, Escape) lo gestiona dialogs.js.
  programDialog?.addEventListener("close", () => {
    if (programDetail) {
      programDetail.innerHTML = "";
    }
  });

  /* ---- API pública del módulo ---- */

  function setCategory(categoryId) {
    state.category = categoryId;
    updateFilterButtons();
    renderPrograms();
  }

  updateFilterButtons();
  renderPrograms();

  return { setCategory, getCategory: () => state.category, refresh: renderPrograms };
}
