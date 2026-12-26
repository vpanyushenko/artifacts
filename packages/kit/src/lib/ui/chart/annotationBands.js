/** Band and badge geometry for a time-axis annotation, shared by the cartesian and gantt families. */

/** Below this a band is unreadable, so it is widened around its midpoint to stay clickable. */
export const MIN_BAND_PX = 3;

/** Bands closer than this merge into one badge, so a cluster of alerts stays countable. */
export const MERGE_PX = 22;

/**
 * A badge is a hit target and carries a count, so it is never narrower than this however short the
 * period.
 */
export const MIN_BADGE_PX = 25;

/**
 * `id` is render identity, and it deliberately is not `x1`: two incidents beginning at the same
 * instant share an x, so keying an `{#each}` on it collides and aborts the render.
 *
 * @typedef {{ id: string; x1: number; x2: number; rows: any[]; labels: string[] }} AnnotationBand
 */

/**
 * Bands in pixels, clipped to the visible domain so an incident starting before a zoomed window
 * still shows, running to the edge rather than vanishing.
 *
 * @param {{
 *   spans: import("./channels.js").ChartSpan[];
 *   scale: import("d3-scale").ScaleTime<number, number>;
 * }} options
 * @returns {AnnotationBand[]}
 */
export function annotationBands({ spans, scale }) {
  const [domain_start, domain_end] = scale.domain();
  const from_ms = domain_start.getTime();
  const to_ms = domain_end.getTime();

  return spans
    .flatMap((span, index) => {
      const start = Math.max(span.start.getTime(), from_ms);
      const end = Math.min(span.end.getTime(), to_ms);

      if (end < from_ms || start > to_ms) return [];

      let x1 = scale(new Date(start));
      let x2 = scale(new Date(end));

      if (x2 - x1 < MIN_BAND_PX) {
        const mid = (x1 + x2) / 2;

        x1 = mid - MIN_BAND_PX / 2;
        x2 = mid + MIN_BAND_PX / 2;
      }

      return [{ id: `band-${index}`, x1, x2, rows: [span.row], labels: [span.key] }];
    })
    .sort((a, b) => a.x1 - b.x1);
}

/**
 * Badges merge when they crowd; BANDS never do. Shading claims which periods were affected, so
 * merging two incidents into one region erases the healthy gap between them.
 *
 * @param {AnnotationBand[]} bands
 * @returns {AnnotationBand[]}
 */
export function annotationBadges(bands) {
  /** @type {AnnotationBand[]} */
  const merged = [];

  for (const band of bands) {
    const previous = merged[merged.length - 1];

    if (previous && band.x1 - previous.x2 < MERGE_PX) {
      previous.x2 = Math.max(previous.x2, band.x2);
      previous.rows.push(...band.rows);
      previous.labels.push(...band.labels);
    } else {
      merged.push({ ...band, rows: [...band.rows], labels: [...band.labels] });
    }
  }

  return merged;
}
