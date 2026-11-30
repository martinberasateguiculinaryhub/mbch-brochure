/* =========================================================
   MBCH · Gestor de programas
   Cliente mínimo de la API de contenidos de GitHub.

   No hay servidor: el navegador escribe directamente en el repositorio
   con un token personal (fine-grained, solo este repo, Contents: R/W).
   El token se guarda únicamente en localStorage de este navegador.
   ========================================================= */

const STORAGE_KEY = "mbch-cms-github-v1";
const API = "https://api.github.com";

export class GitHubError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "GitHubError";
    this.status = status;
  }
}

/* ---------- Configuración ---------- */

/** En GitHub Pages deduce propietario y repo de la propia URL. */
export function guessRepo() {
  const { hostname, pathname } = window.location;

  if (!hostname.endsWith(".github.io")) {
    return { owner: "", repo: "" };
  }

  const owner = hostname.split(".")[0];
  const firstSegment = pathname.split("/").filter(Boolean)[0];
  const isAdminRoot = !firstSegment || firstSegment === "admin";

  return { owner, repo: isAdminRoot ? `${owner}.github.io` : firstSegment };
}

export function getConfig() {
  let saved = {};

  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    saved = {};
  }

  return { branch: "main", ...guessRepo(), ...saved, token: saved.token ?? "" };
}

export function saveConfig(config) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function clearToken() {
  const config = getConfig();
  saveConfig({ ...config, token: "" });
}

export const isConfigured = (config = getConfig()) =>
  Boolean(config.owner && config.repo && config.branch && config.token);

/* ---------- Codificación ---------- */

export function textToBase64(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

export function base64ToText(value) {
  const binary = atob(value.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/* ---------- Peticiones ---------- */

const encodePath = (path) => path.split("/").map(encodeURIComponent).join("/");

const explain = (status, fallback) => {
  switch (status) {
    case 401: return "El token no es válido o ha caducado.";
    case 403: return "El token no tiene permiso de escritura en este repositorio, o se ha superado el límite de la API.";
    case 404: return "No se encuentra el repositorio, la rama o el archivo (o el token no tiene acceso).";
    case 409:
    case 422: return "El archivo ha cambiado en GitHub mientras trabajabas. Recarga e inténtalo de nuevo.";
    default: return fallback || `Error de GitHub (${status}).`;
  }
};

async function request(config, path, options = {}) {
  let response;

  try {
    response = await fetch(`${API}${path}`, {
      cache: "no-store",
      ...options,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${config.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers
      }
    });
  } catch {
    throw new GitHubError("No se pudo conectar con GitHub. Revisa tu conexión.", 0);
  }

  if (!response.ok) {
    let apiMessage = "";

    try {
      apiMessage = (await response.json()).message || "";
    } catch {
      /* sin cuerpo JSON */
    }

    throw new GitHubError(explain(response.status, apiMessage), response.status);
  }

  return response.json();
}

const contentsPath = (config, path) =>
  `/repos/${config.owner}/${config.repo}/contents/${encodePath(path)}`;

/** Comprueba que el token llega al repo y puede escribir. */
export async function verifyConnection(config) {
  const repo = await request(config, `/repos/${config.owner}/${config.repo}`);

  if (repo.permissions && !repo.permissions.push) {
    throw new GitHubError("El token puede leer el repositorio pero no escribir en él.", 403);
  }

  await request(config, `/repos/${config.owner}/${config.repo}/branches/${encodeURIComponent(config.branch)}`);

  return repo.full_name;
}

/** Lee un archivo de texto. Devuelve { text, sha }. */
export async function getFile(config, path) {
  const data = await request(
    config,
    `${contentsPath(config, path)}?ref=${encodeURIComponent(config.branch)}`
  );

  if (!data.content) {
    throw new GitHubError(`${path} es demasiado grande para leerlo desde la API.`, 413);
  }

  return { text: base64ToText(data.content), sha: data.sha };
}

/** SHA del archivo, o null si no existe. */
export async function getSha(config, path) {
  try {
    const data = await request(
      config,
      `${contentsPath(config, path)}?ref=${encodeURIComponent(config.branch)}`
    );
    return data.sha;
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

/** Crea o actualiza un archivo (contenido ya en base64). */
export function putFile(config, path, contentBase64, message, sha) {
  return request(config, contentsPath(config, path), {
    method: "PUT",
    body: JSON.stringify({
      message,
      content: contentBase64,
      branch: config.branch,
      ...(sha ? { sha } : {})
    })
  });
}
