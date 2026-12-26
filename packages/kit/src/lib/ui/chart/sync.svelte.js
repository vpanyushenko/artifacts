/**
 * One reactive timeline per sync key. Cartesian hover, radial frame controls, and playback all
 * write to the same cursor so mixed chart types stay on the same timestamp.
 *
 * `active` controls whether Cartesian charts draw their cursor/tooltip. The last `time` remains
 * available after a pointer leaves so radial charts and frame controls keep the inspected frame.
 */

/**
 * @typedef {{
 *   time: Date | null;
 *   writer: string | null;
 *   side: string | null;
 *   source: "hover" | "scrub" | "playback" | "programmatic" | null;
 *   active: boolean;
 *   isPlaying: boolean;
 *   playbackRate: number;
 *   playbackOwner: string | null;
 * }} SyncTimeline
 */

/** @type {{ timelines: Record<string, SyncTimeline> }} */
const sync_state = $state({ timelines: {} });

/** @param {string} key */
function ensureTimeline(key) {
  if (!sync_state.timelines[key]) {
    sync_state.timelines[key] = {
      time: null,
      writer: null,
      side: null,
      source: null,
      active: false,
      isPlaying: false,
      playbackRate: 1,
      playbackOwner: null
    };
  }

  return sync_state.timelines[key];
}

/** @param {string} key */
export function getSyncTimeline(key) {
  return ensureTimeline(key);
}

/** @type {Map<string, number>} */
const participants = new Map();

/**
 * Counts a chart in on a key and returns its release. The timeline is dropped with its last chart,
 * so the generated per-card keys do not pile up as cards come and go.
 *
 * @param {string} key
 * @returns {() => void}
 */
export function joinSyncTimeline(key) {
  participants.set(key, (participants.get(key) ?? 0) + 1);
  return () => {
    const remaining = (participants.get(key) ?? 1) - 1;

    if (remaining > 0) {
      participants.set(key, remaining);
      return;
    }

    participants.delete(key);
    delete sync_state.timelines[key];
  };
}

/**
 * @param {string} key
 * @param {string} writer
 * @param {Date | null} time
 * @param {{
 *   source?: SyncTimeline["source"];
 *   side?: string | null;
 *   pausePlayback?: boolean;
 *   active?: boolean;
 * }} [options]
 */
export function setSyncCursor(key, writer, time, options = {}) {
  const current = ensureTimeline(key);
  const pause_playback = options.pausePlayback ?? options.source !== "playback";

  sync_state.timelines[key] = {
    ...current,
    time,
    writer,
    side: options.side ?? null,
    source: options.source ?? "programmatic",
    active: options.active ?? time !== null,
    isPlaying: pause_playback ? false : current.isPlaying,
    playbackOwner: pause_playback ? null : current.playbackOwner
  };
}

/**
 * @param {string} key
 * @param {string} owner
 * @param {boolean} isPlaying
 */
export function setSyncPlayback(key, owner, isPlaying) {
  const current = ensureTimeline(key);

  sync_state.timelines[key] = {
    ...current,
    writer: isPlaying ? owner : current.writer,
    source: isPlaying ? "playback" : current.source,
    active: isPlaying ? true : current.active,
    isPlaying,
    playbackOwner: isPlaying ? owner : null
  };
}

/**
 * @param {string} key
 * @param {number} playbackRate
 */
export function setSyncPlaybackRate(key, playbackRate) {
  const current = ensureTimeline(key);

  sync_state.timelines[key] = {
    ...current,
    playbackRate: Math.max(0.25, playbackRate)
  };
}

/**
 * Releases a control's playback ownership when it leaves the page.
 *
 * @param {string} key
 * @param {string} owner
 */
export function releaseSyncPlayback(key, owner) {
  const current = ensureTimeline(key);

  if (current.playbackOwner !== owner) return;

  sync_state.timelines[key] = {
    ...current,
    isPlaying: false,
    playbackOwner: null,
    source: current.source === "playback" ? null : current.source,
    active: current.source === "playback" ? false : current.active
  };
}

/** Backward-compatible hover helpers used by Cartesian charts. */
export const getSyncHover = getSyncTimeline;

/**
 * @param {string} key
 * @param {string} writer
 * @param {Date | null} time
 * @param {string} [side]
 */
export function setSyncHover(key, writer, time, side) {
  setSyncCursor(key, writer, time, {
    source: "hover",
    side: side || null,
    pausePlayback: true,
    active: time !== null
  });
}

/**
 * Hides the shared Cartesian cursor only when the leaving chart still owns the hover. The last
 * timestamp is deliberately retained for frame-based charts.
 *
 * @param {string} key
 * @param {string} writer
 */
export function clearSyncHover(key, writer) {
  const current = ensureTimeline(key);

  if (current.writer !== writer || current.source !== "hover") return;

  sync_state.timelines[key] = {
    ...current,
    writer: null,
    side: null,
    source: null,
    active: false
  };
}
