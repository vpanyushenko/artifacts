/**
 * The field an API error id names: the field keyed by it, or else by the nearest path above it, so
 * an error on a list's item (`group_by.2`) shows on the list. A form keyed otherwise than the
 * request passes a view of its fields keyed by the request's names.
 *
 * @param {Record<string, { error: string }>} form
 * @param {string} id
 * @returns {{ error: string } | undefined}
 */
function findErrorField(form, id) {
  const segments = id.split(".");

  while (segments.length > 0 && segments[0] !== "") {
    const path = segments.join(".");

    if (Object.prototype.hasOwnProperty.call(form, path)) return form[path];

    segments.pop();
  }

  return undefined;
}

/**
 * Puts each field error an API response names on its form field. The API names a field by its path
 * in the request (`name`, `address.city`), which is how forms key their fields.
 *
 * @param {unknown} response The error response the API answered with.
 * @param {Record<string, { error: string }>} form
 * @returns {boolean} Whether any field took an error.
 */
export function placeFieldErrors(response, form) {
  const detail =
    typeof response === "object" && response !== null ? Reflect.get(response, "error") : null;

  const properties =
    typeof detail === "object" && detail !== null ? Reflect.get(detail, "properties") : null;

  if (!Array.isArray(properties)) return false;

  /** @type {Set<{ error: string }>} */
  const placed = new Set();

  for (const property of properties) {
    if (typeof property?.id !== "string" || typeof property.message !== "string") continue;

    const field = findErrorField(form, property.id);

    // A field shows the first error the API names for it, as the response's message does.
    if (!field || placed.has(field)) continue;

    // Through empty, so a field given its error one way shows the same message again.
    field.error = "";
    field.error = property.message;
    placed.add(field);
  }

  return placed.size > 0;
}
