/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Utilidades compartidas
   ========================================================= */

const HTML_ENTITIES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
};

/** Escapa texto para insertarlo de forma segura dentro de HTML. */
export function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => HTML_ENTITIES[character]);
}

/** Acepta únicamente URLs http(s) bien formadas. */
export function isSafeExternalUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }

  try {
    const { protocol } = new URL(value);

    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Genera una lista <ul> con los elementos recibidos.
 * Cada elemento es texto de confianza: puede incluir etiquetas inline (<strong>).
 */
export function renderList(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return "";
  }

  return `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;
}
