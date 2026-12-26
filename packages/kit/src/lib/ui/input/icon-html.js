import { mount, unmount } from "svelte";

/**
 * An icon component drawn once as markup, so the chip it sits in stays plain HTML: through a rich
 * textarea's undo, copy and paste, or in a message's prose an app draws as HTML. A server render,
 * which has no document to draw it in, leaves the icon out. Inline-level, so a copy of the words
 * around it in an inline chip reads no line break at it; a flex chip lays it out as a flex item.
 *
 * Mounting draws the icon's markup at once. No flushSync after it: called from an effect that draws
 * a value set from outside, it would run inside Svelte's own flush and stop it partway.
 *
 * @param {import("svelte").Component<{ class?: string }>} icon
 * @param {{ size_class: string; place_class?: string }} options `place_class` places it on the line
 *   of an inline chip, where centring it as a flex item does nothing.
 */
export function renderIconHtml(icon, { size_class, place_class = "" }) {
  if (typeof document === "undefined") return "";

  const target = document.createElement("span");
  const instance = mount(icon, { target, props: { class: size_class } });
  const html = target.innerHTML;

  unmount(instance);

  return `<span class="inline-flex ${size_class} ${place_class} shrink-0 items-center justify-center self-center" aria-hidden="true">${html}</span>`;
}
