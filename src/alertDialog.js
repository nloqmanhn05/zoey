/**
 * Reusable accessible AlertDialog component modeled after shadcn/UI AlertDialog
 * using native <dialog> + showModal() with top-layer exit animation fallback.
 */
(() => {
  let dialogEl = null;
  let titleEl = null;
  let descEl = null;
  let cancelBtn = null;
  let actionBtn = null;
  let pendingResolve = null;
  let supportsDisplayTransition;

  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.("transition-behavior", "allow-discrete") || !document.body) {
      return false;
    }
    const probe = document.createElement("div");
    probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = "none";
    supportsDisplayTransition = getComputedStyle(probe).display === "block";
    probe.remove();
    return supportsDisplayTransition;
  }

  function supportsTopLayerExit() {
    return Boolean(window.CSS?.supports?.("overlay", "auto") && canTransitionDisplay());
  }

  async function closeTopLayer(dialog, returnValue = "") {
    if (!dialog.open) return;
    if (!supportsTopLayerExit()) {
      dialog.setAttribute("data-closing", "");
      const animations = dialog.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 2000))
        ]);
      }
      if (!dialog.hasAttribute("data-closing")) return;
      dialog.removeAttribute("data-closing");
    }
    dialog.close(returnValue);
  }

  function ensureDialog() {
    if (dialogEl) return dialogEl;

    dialogEl = document.createElement("dialog");
    dialogEl.id = "zoey-alert-dialog";
    dialogEl.className = "alert-dialog";
    dialogEl.setAttribute("aria-labelledby", "alert-dialog-title");
    dialogEl.setAttribute("aria-describedby", "alert-dialog-description");

    const form = document.createElement("form");
    form.method = "dialog";
    form.className = "alert-dialog-content";

    const header = document.createElement("div");
    header.className = "alert-dialog-header";

    titleEl = document.createElement("h1");
    titleEl.id = "alert-dialog-title";
    titleEl.className = "alert-dialog-title";

    descEl = document.createElement("p");
    descEl.id = "alert-dialog-description";
    descEl.className = "alert-dialog-description";

    header.append(titleEl, descEl);

    const footer = document.createElement("footer");
    footer.className = "alert-dialog-footer";

    cancelBtn = document.createElement("button");
    cancelBtn.type = "submit";
    cancelBtn.value = "cancel";
    cancelBtn.autofocus = true;
    cancelBtn.className = "alert-dialog-btn alert-dialog-btn--cancel";
    cancelBtn.textContent = "Cancel";

    actionBtn = document.createElement("button");
    actionBtn.type = "submit";
    actionBtn.value = "confirm";
    actionBtn.className = "alert-dialog-btn alert-dialog-btn--primary";
    actionBtn.textContent = "Continue";

    footer.append(cancelBtn, actionBtn);
    form.append(header, footer);
    dialogEl.appendChild(form);
    document.body.appendChild(dialogEl);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const val = event.submitter?.value || "cancel";
      closeTopLayer(dialogEl, val);
    });

    dialogEl.addEventListener("cancel", (event) => {
      event.preventDefault();
      closeTopLayer(dialogEl, "");
    });

    dialogEl.addEventListener("close", () => {
      const confirmed = dialogEl.returnValue === "confirm";
      dialogEl.returnValue = "";
      const resolve = pendingResolve;
      pendingResolve = null;
      if (resolve) resolve(confirmed);
    });

    return dialogEl;
  }

  /**
   * Show a modal confirmation AlertDialog and resolve to true if confirmed, false otherwise.
   * @param {{ title: string, description: string, cancelLabel?: string, actionLabel?: string, variant?: "default" | "destructive" }} options
   * @returns {Promise<boolean>}
   */
  function confirm({
    title = "Confirm this action?",
    description = "",
    cancelLabel = "Cancel",
    actionLabel = "Confirm",
    variant = "default"
  } = {}) {
    const dialog = ensureDialog();
    if (pendingResolve) {
      const prev = pendingResolve;
      pendingResolve = null;
      prev(false);
      if (dialog.open) dialog.close("");
    }

    dialog.removeAttribute("data-closing");
    dialog.returnValue = "";

    titleEl.textContent = title;
    descEl.textContent = description;
    descEl.hidden = !description;
    cancelBtn.textContent = cancelLabel;
    actionBtn.textContent = actionLabel;

    actionBtn.classList.toggle("alert-dialog-btn--destructive", variant === "destructive");
    actionBtn.classList.toggle("alert-dialog-btn--primary", variant !== "destructive");

    return new Promise((resolve) => {
      pendingResolve = resolve;
      dialog.showModal();
      cancelBtn.focus();
    });
  }

  window.ZoeyAlertDialog = { confirm };
})();
