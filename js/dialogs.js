/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Popups (<dialog>)

   Un único punto de control para abrir y cerrar popups:
   - Disparadores:   cualquier elemento con data-dialog-target="id-del-dialog"
   - Botón cerrar:   .institution-dialog-close  ó  .dialog-close
   - Cierre externo: clic sobre el fondo oscuro (backdrop)
   - Escape:         lo gestiona el propio navegador
   - Scroll de fondo bloqueado mientras haya algún popup abierto
   ========================================================= */

const SCROLL_LOCK_CLASS = "modal-open";
const CLOSE_BUTTON_SELECTOR = ".institution-dialog-close, .dialog-close";

function syncScrollLock() {
  const isAnyDialogOpen = [...document.querySelectorAll("dialog")].some(
    (dialog) => dialog.open
  );

  document.body.classList.toggle(SCROLL_LOCK_CLASS, isAnyDialogOpen);
}

export function openDialog(dialog) {
  if (!dialog || dialog.open) return;

  if (typeof dialog.showModal === "function") {
    dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
  }

  syncScrollLock();
}

export function closeDialog(dialog) {
  if (!dialog) return;

  if (typeof dialog.close === "function") {
    dialog.close();
  } else {
    dialog.removeAttribute("open");
  }

  syncScrollLock();
}

export function initDialogs() {
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog
      .querySelector(CLOSE_BUTTON_SELECTOR)
      ?.addEventListener("click", () => closeDialog(dialog));

    // Clic en el backdrop: el propio <dialog> es el objetivo del evento.
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        closeDialog(dialog);
      }
    });

    // Cubre también el cierre nativo con Escape.
    dialog.addEventListener("close", syncScrollLock);
  });

  document.querySelectorAll("[data-dialog-target]").forEach((trigger) => {
    const open = () =>
      openDialog(document.getElementById(trigger.dataset.dialogTarget));

    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      open();
    });

    // Los enlaces y botones ya se activan con teclado; el resto
    // (p. ej. las tarjetas role="button") necesitan Enter / Espacio.
    if (!trigger.matches("a, button")) {
      trigger.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      });
    }
  });
}
