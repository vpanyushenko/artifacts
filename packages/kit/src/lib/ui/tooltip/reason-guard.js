// While developing, Kit warns when a person reaches a switched-off control that says nothing about
// why. Kit's off controls (Button, Switch, Select, Stepper, MenuItem) stay in the Tab order with
// aria-disabled so a Tooltip around them can say why; without one, a screen reader hears only
// "unavailable". The warning comes when the control is focused or hovered, as a person meets it,
// so a control off only for a moment that nobody reaches stays quiet. It warns the same way about a
// button with no name at all (an icon-only Button with no ariaLabel), which a screen reader reads
// as just "button".

/** Marks the hidden text a Tooltip ties to the controls inside it. */
export const TOOLTIP_DESCRIPTION_ATTRIBUTE = "data-tooltip-description";

/**
 * The switched-off control an event reached that gives no reason, or null. A busy control (a
 * loading button, aria-busy) shows its spinner instead, and a control a Tooltip describes has its
 * reason.
 *
 * @param {EventTarget | null} target
 * @returns {Element | null}
 */
export function findControlWithoutReason(target) {
  if (!target || !("closest" in target) || typeof target.closest !== "function") return null;

  /** @type {Element | null} */
  const control = /** @type {Element} */ (target).closest('[aria-disabled="true"]');

  if (!control || control.closest('[aria-busy="true"]')) return null;

  const description_ids = (control.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .filter(Boolean);

  const has_reason = description_ids.some((id) => {
    const description = control.ownerDocument.getElementById(id);

    return (
      description?.hasAttribute(TOOLTIP_DESCRIPTION_ATTRIBUTE) &&
      Boolean(description.textContent?.trim())
    );
  });

  return has_reason ? null : control;
}

/**
 * The text a screen reader reads inside an element: its text, and its images' alt text, past what
 * is hidden from it.
 *
 * @param {Node} node
 * @returns {string}
 */
function readableText(node) {
  let text = "";

  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === child.TEXT_NODE) {
      text += child.textContent ?? "";
    } else if (child.nodeType === child.ELEMENT_NODE) {
      const element = /** @type {Element} */ (child);

      if (element.getAttribute("aria-hidden") === "true" || element.hasAttribute("hidden")) {
        continue;
      }

      text +=
        element.tagName === "IMG" ? (element.getAttribute("alt") ?? "") : readableText(element);
    }
  }

  return text;
}

/**
 * A button's name as a screen reader reads it: what aria-labelledby points to, its aria-label, its
 * own text, or its title.
 *
 * @param {Element} control
 */
function accessibleName(control) {
  const labelled_by = (control.getAttribute("aria-labelledby") ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => control.ownerDocument.getElementById(id)?.textContent ?? "")
    .join(" ");

  return (
    labelled_by.trim() ||
    control.getAttribute("aria-label")?.trim() ||
    readableText(control).trim() ||
    control.getAttribute("title")?.trim() ||
    ""
  );
}

/**
 * The button an event reached that has no name, or null.
 *
 * @param {EventTarget | null} target
 * @returns {Element | null}
 */
export function findButtonWithoutName(target) {
  if (!target || !("closest" in target) || typeof target.closest !== "function") return null;

  /** @type {Element | null} */
  const control = /** @type {Element} */ (target).closest('button, [role="button"]');

  return control && !accessibleName(control) ? control : null;
}

/**
 * What a person or a screen reader calls the control, for the warning.
 *
 * @param {Element} control
 */
function describeControl(control) {
  const name =
    control.getAttribute("aria-label") ||
    control.textContent?.trim() ||
    control.getAttribute("title") ||
    control.getAttribute("name") ||
    control.tagName.toLowerCase();

  return name.replace(/\s+/g, " ").slice(0, 80);
}

/**
 * Warns once per control, on the console, when focus or the pointer reaches a switched-off control
 * that gives no reason, or a button with no name. Returns the function that stops watching.
 *
 * @param {Document} document
 * @returns {() => void}
 */
export function watchControlsWithoutReason(document) {
  /** @type {WeakSet<Element>} */
  const warned_reason = new WeakSet();
  /** @type {WeakSet<Element>} */
  const warned_name = new WeakSet();

  /** @param {Event} event */
  function check(event) {
    const unnamed = findButtonWithoutName(event.target);

    if (unnamed && !warned_name.has(unnamed)) {
      warned_name.add(unnamed);
      // prettier-ignore
      console.warn(`[tglow-ui] A button has no name, so a screen reader hears only "button". Give an icon-only Button an ariaLabel that says what it does ("Close", "Edit Jane's role").`, unnamed);
    }

    const control = findControlWithoutReason(event.target);

    if (!control || warned_reason.has(control)) return;

    warned_reason.add(control);
    // prettier-ignore
    console.warn(`[tglow-ui] "${describeControl(control)}" is switched off with no reason, so a screen reader hears only "unavailable". Put it in a Tooltip whose label says why it is off ("Your role can't change servers", "Loading servers").`, control);
  }

  document.addEventListener("focusin", check, true);
  document.addEventListener("pointerover", check, true);

  return () => {
    document.removeEventListener("focusin", check, true);
    document.removeEventListener("pointerover", check, true);
  };
}
