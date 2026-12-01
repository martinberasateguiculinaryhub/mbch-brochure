/* =========================================================
   MBCH · Gestor de contenidos
   Marcado sencillo para los textos del panel

     **negrita**   *cursiva*   Intro = salto de línea   \* = asterisco

   El panel lo convierte a HTML (solo <strong>, <em> y <br>) y la web
   vuelve a sanearlo al aplicarlo (js/sanitize.js).
   ========================================================= */

import { sanitizeHtml, sanitizeToFragment } from "../js/sanitize.js";

const escapeText = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** HTML (saneado) → texto con marcado sencillo. */
export function htmlToMarkup(html = "") {
  const walk = (parent) =>
    [...parent.childNodes]
      .map((node) => {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent.replace(/[\\*]/g, "\\$&");

        if (node.tagName === "BR") return "\n";

        const inner = walk(node);

        if (node.tagName === "STRONG") return `**${inner}**`;
        if (node.tagName === "EM") return `*${inner}*`;

        return inner;
      })
      .join("");

  return walk(sanitizeToFragment(html));
}

/** Texto con marcado sencillo → HTML saneado. */
export function markupToHtml(text = "") {
  const source = String(text).replace(/\r\n?/g, "\n");
  const tokens = [];
  let buffer = "";

  const flush = () => {
    if (buffer) tokens.push({ type: "text", value: buffer });
    buffer = "";
  };

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (char === "\\" && index + 1 < source.length) {
      buffer += source[index + 1];
      index += 1;
    } else if (char === "*" && source[index + 1] === "*") {
      flush();
      tokens.push({ type: "strong" });
      index += 1;
    } else if (char === "*") {
      flush();
      tokens.push({ type: "em" });
    } else if (char === "\n") {
      flush();
      tokens.push({ type: "br" });
    } else {
      buffer += char;
    }
  }

  flush();

  // Cada marca necesita su pareja; la que quede suelta se escribe tal cual.
  for (const type of ["strong", "em"]) {
    const marks = tokens.filter((token) => token.type === type);

    if (marks.length % 2 === 1) {
      const last = marks[marks.length - 1];
      last.type = "text";
      last.value = type === "strong" ? "**" : "*";
    }
  }

  const open = { strong: false, em: false };
  const html = tokens
    .map((token) => {
      if (token.type === "text") return escapeText(token.value);
      if (token.type === "br") return "<br>";

      open[token.type] = !open[token.type];

      return open[token.type] ? `<${token.type}>` : `</${token.type}>`;
    })
    .join("");

  return normalizeHtml(html);
}

/** HTML saneado y con los espacios normalizados (para comparar con el original). */
export function normalizeHtml(html = "") {
  return sanitizeHtml(html)
    .replace(/\s+/g, " ")
    .replace(/\s*<br>\s*/g, "<br>")
    .trim();
}
