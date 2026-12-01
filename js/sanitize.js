/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Saneado del HTML de los textos editables
   Solo se admiten <strong>, <em> y <br>, sin atributos.
   Lo comparten la web (js/content.js) y el panel (admin/).
   ========================================================= */

const ALLOWED = { STRONG: "strong", B: "strong", EM: "em", I: "em", BR: "br" };

function cleanInto(source, target) {
  source.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      target.appendChild(document.createTextNode(node.textContent));
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const tag = ALLOWED[node.tagName];

    if (tag === "br") {
      target.appendChild(document.createElement("br"));
    } else if (tag) {
      const element = document.createElement(tag);
      cleanInto(node, element);
      target.appendChild(element);
    } else if (!["SCRIPT", "STYLE"].includes(node.tagName)) {
      // Etiqueta no permitida: se conserva su texto, sin la etiqueta.
      cleanInto(node, target);
    }
  });
}

/** Devuelve un fragmento con el HTML saneado. */
export function sanitizeToFragment(html = "") {
  const template = document.createElement("template");
  template.innerHTML = String(html);

  const fragment = document.createDocumentFragment();
  cleanInto(template.content, fragment);

  return fragment;
}

/** Devuelve el HTML saneado como cadena. */
export function sanitizeHtml(html = "") {
  const box = document.createElement("div");
  box.appendChild(sanitizeToFragment(html));

  return box.innerHTML;
}

/** Texto sin etiquetas (para <title>, <option>, atributos). */
export function htmlToPlainText(html = "") {
  const template = document.createElement("template");
  template.innerHTML = String(html).replace(/<br\s*\/?>/gi, " ");

  return template.content.textContent.replace(/\s+/g, " ").trim();
}
