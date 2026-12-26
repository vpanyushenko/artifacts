const QUOTA_ERROR_NAMES = new Set(["QuotaExceededError", "NS_ERROR_DOM_QUOTA_REACHED"]);
const LEGACY_QUOTA_ERROR_CODE = 22;

/**
 * @param {unknown} error
 * @returns {boolean}
 */
function isStorageQuotaError(error) {
  if (typeof error !== "object" || error === null) return false;

  const name = "name" in error ? error.name : undefined;
  const code = "code" in error ? error.code : undefined;

  return (
    (typeof name === "string" && QUOTA_ERROR_NAMES.has(name)) || code === LEGACY_QUOTA_ERROR_CODE
  );
}

/**
 * Whether a budgeted cache snapshot may still be written to browser storage. Over its budget, or
 * refused for quota, it stops persisting: the copy already in storage is the one that would
 * rehydrate, so it is dropped rather than left behind stale. A cache with no budget keeps writing
 * and retrying, quota errors included.
 *
 * @param {{ serialized_length: number; max_bytes?: number; error?: unknown }} attempt
 * @returns {"write" | "drop"}
 */
export function decideCachePersistence({ serialized_length, max_bytes, error }) {
  if (typeof max_bytes !== "number") return "write";
  if (serialized_length > max_bytes) return "drop";
  if (isStorageQuotaError(error)) return "drop";

  return "write";
}
