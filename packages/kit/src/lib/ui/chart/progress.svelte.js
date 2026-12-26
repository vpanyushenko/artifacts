import { bucketEndFor } from "./buckets.js";

/**
 * @param {() => {
 *   interval: import("./chart.d.ts").ChartBucketInterval | null;
 *   calendar?: import("./buckets.js").ChartBucketCalendar;
 *   currentTime?: Date;
 *   boundaries?: Date[];
 * }} getOptions
 */
export function createBucketClock(getOptions) {
  let time = $state(new Date());

  $effect(() => {
    const { interval, calendar, currentTime, boundaries = [] } = getOptions();

    if (currentTime !== undefined || (!interval && !boundaries.length)) return;

    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;

    function tick() {
      const now = new Date();

      time = now;

      let next = interval ? bucketEndFor(now, interval, calendar).getTime() : Infinity;

      for (const boundary of boundaries) {
        if (boundary.getTime() > now.getTime()) next = Math.min(next, boundary.getTime());
      }

      if (Number.isFinite(next))
        timer = setTimeout(tick, Math.max(1, Math.min(86_400_000, next - now.getTime())));
    }

    tick();
    return () => clearTimeout(timer);
  });

  return {
    get current() {
      return getOptions().currentTime ?? time;
    }
  };
}
