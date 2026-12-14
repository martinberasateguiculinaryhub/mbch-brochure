/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Navegación: menú móvil y enlace activo según la sección visible
   ========================================================= */

import { t } from "./i18n.js";

let navLinks = [];

/* ---------------------------------------------------------
   Menú móvil
   --------------------------------------------------------- */

function setMenuOpen(isOpen) {
  const menuButton = document.querySelector("#menu-button");
  const mainNav = document.querySelector("#main-nav");

  if (!menuButton || !mainNav) return;

  menuButton.setAttribute("aria-expanded", String(isOpen));
  menuButton.setAttribute("aria-label", isOpen ? t("menu.close") : t("menu.open"));
  mainNav.classList.toggle("is-open", isOpen);
  document.body.classList.toggle("menu-open", isOpen);
}

// Al cambiar de idioma se actualiza la etiqueta del botón según esté abierto o no.
document.addEventListener("langchange", () => {
  const menuButton = document.querySelector("#menu-button");

  if (menuButton) setMenuOpen(menuButton.getAttribute("aria-expanded") === "true");
});

function initMobileMenu() {
  const menuButton = document.querySelector("#menu-button");

  menuButton?.addEventListener("click", () => {
    setMenuOpen(menuButton.getAttribute("aria-expanded") !== "true");
  });

  navLinks.forEach((link) => {
    link.addEventListener("click", () => setMenuOpen(false));
  });
}

/* ---------------------------------------------------------
   Enlace activo
   --------------------------------------------------------- */

function setActiveLink(activeLink) {
  navLinks.forEach((link) => {
    const isActive = link === activeLink;

    link.classList.toggle("active", isActive);

    if (isActive) {
      link.setAttribute("aria-current", "location");
    } else {
      link.removeAttribute("aria-current");
    }
  });
}

function setActiveLinkFromHash() {
  const currentHash = window.location.hash || "#home";

  setActiveLink(
    navLinks.find((link) => link.getAttribute("href") === currentHash)
  );
}

function initActiveSectionObserver() {
  const sections = navLinks
    .map((link) => {
      const targetId = link.getAttribute("href");

      if (!targetId || !targetId.startsWith("#")) {
        return null;
      }

      const section = document.querySelector(targetId);

      return section ? { link, section } : null;
    })
    .filter(Boolean);

  if (!sections.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      const intersecting = new Set(
        entries.filter((entry) => entry.isIntersecting).map((entry) => entry.target)
      );

      // Destacar la sección que ocupa la zona superior de la página,
      // no simplemente la última pulsada.
      const visibleSections = sections
        .filter(({ section }) => intersecting.has(section))
        .map(({ link, section }) => ({
          link,
          distance: Math.abs(section.getBoundingClientRect().top - 120)
        }))
        .sort((a, b) => a.distance - b.distance);

      if (visibleSections.length) {
        setActiveLink(visibleSections[0].link);
      }
    },
    {
      root: null,
      rootMargin: "-15% 0px -65% 0px",
      threshold: 0
    }
  );

  sections.forEach(({ section }) => observer.observe(section));

  // Estado inicial: la sección del hash actual o, si no hay, la primera.
  const initialSection =
    sections.find(({ section }) => section.id === location.hash.slice(1)) ||
    sections[0];

  setActiveLink(initialSection.link);
}

export function initNavigation() {
  navLinks = [...document.querySelectorAll(".main-nav .nav-link")];

  initMobileMenu();
  window.addEventListener("hashchange", setActiveLinkFromHash);
  initActiveSectionObserver();
}
