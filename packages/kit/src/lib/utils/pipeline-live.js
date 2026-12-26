/**
 * @param {string | Date | null | undefined} observed_at
 * @param {number} requested_at
 * @param {number} now
 */
export function resolvePipelineLiveServerNow(observed_at, requested_at, now) {
  if (!observed_at || !Number.isFinite(requested_at) || !Number.isFinite(now)) return NaN;

  const observed_at_ms = new Date(observed_at).getTime();

  if (!Number.isFinite(observed_at_ms)) return NaN;

  return observed_at_ms + Math.max(0, now - requested_at);
}
