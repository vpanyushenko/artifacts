import { getContext, setContext } from "svelte";
import { createEntryRegistry } from "./context.svelte.js";
import { PLOT_PADDING } from "./plotPadding.js";

/**
 * One tooltip row as a member chart formats it. Members format their own rows so each keeps its
 * units and number format inside a readout that mixes several charts.
 *
 * @typedef {{
 *   label: string;
 *   value: string | null;
 *   color: import("#lib/utils/types.d.ts").SeriesColor;
 *   inProgress?: boolean;
 *   lo?: string | null;
 *   est?: string | null;
 *   hi?: string | null;
 *   has_range?: boolean;
 *   trend?: string;
 *   trend_sign?: boolean | null;
 *   trend_summary?: string | null;
 *   projected?: boolean;
 *   warn?: boolean;
 * }} ChartGroupRow
 */

/**
 * What a time chart inside a Card reports to the Card's group.
 *
 * `domain` is the member's OWN resolved display domain, computed before the group's is applied, so
 * removing the widest member lets the group shrink again.
 *
 * `paletteSize` is how many palette colours the member hands out on its own, so the next plot in
 * the card starts after them and two series never share a colour in the card's readout.
 *
 * `rightGutter` and `leftGutter` are the room a member needs either side of its plot area, wider
 * for a plot drawing a right-hand axis or long y labels. Every plot and aligned strip in the card
 * takes the widest, so time lines up.
 *
 * @typedef {{
 *   id: string;
 *   kind: "cartesian" | "uptime";
 *   readonly domain: [Date, Date] | null;
 *   readonly rows: ChartGroupRow[];
 *   readonly showsTrends: boolean;
 *   readonly paletteSize: number;
 *   readonly rightGutter: number;
 *   readonly leftGutter: number;
 * }} ChartGroupMember
 */

/**
 * @typedef {{
 *   readonly id: string;
 *   readonly key: string;
 *   readonly domain: [Date, Date] | null;
 *   readonly host: string | null;
 *   readonly hasCartesian: boolean;
 *   readonly rows: ChartGroupRow[];
 *   readonly showsTrends: boolean;
 *   readonly rightGutter: number;
 *   readonly leftGutter: number;
 *   paletteOffset: (id: string) => number;
 *   register: (member: ChartGroupMember) => () => void;
 *   claimHost: (id: string) => void;
 *   releaseHost: (id: string) => void;
 * }} ChartGroup
 */

const CHART_GROUP_KEY = Symbol("tglow-chart-group");

/**
 * The charts inside one Card act as one chart: one cursor, one time range and one readout.
 *
 * The cursor key is the Card's own id unless the Card names a shared key, which is how separate
 * cards on a page share a cursor while each keeps its own readout and range. The readout is hosted
 * by the plot under the pointer, or by the first plot when the cursor comes from elsewhere.
 *
 * @param {{
 *   id: string;
 *   syncKey: () => string | undefined;
 *   range: () => [Date, Date] | undefined;
 * }} options
 * @returns {ChartGroup}
 */
export function createChartGroup({ id, syncKey, range }) {
  /** @type {ChartGroupMember[]} */
  const members = $state([]);
  const registry = createEntryRegistry(members);
  let local_host = $state(/** @type {string | null} */ (null));

  let domain = $derived.by(() => {
    const explicit = range();

    if (explicit) return explicit;

    let start = Infinity;
    let end = -Infinity;

    for (const member of members) {
      if (!member.domain) continue;

      start = Math.min(start, member.domain[0].getTime());
      end = Math.max(end, member.domain[1].getTime());
    }

    return Number.isFinite(start) && Number.isFinite(end) && start < end
      ? /** @type {[Date, Date]} */ ([new Date(start), new Date(end)])
      : null;
  });

  let first_cartesian = $derived(members.find((member) => member.kind === "cartesian")?.id ?? null);
  let host = $derived(
    local_host && members.some((member) => member.id === local_host) ? local_host : first_cartesian
  );

  return {
    // The Card's id, which is also its element's id, so a control inside the card can measure it.
    get id() {
      return id;
    },
    get key() {
      return syncKey() ?? `card-${id}`;
    },
    get domain() {
      return domain;
    },
    get host() {
      return host;
    },
    get hasCartesian() {
      return first_cartesian !== null;
    },
    get rows() {
      return members.flatMap((member) => member.rows);
    },
    get showsTrends() {
      return members.some((member) => member.showsTrends);
    },
    get rightGutter() {
      return Math.max(PLOT_PADDING.right, ...members.map((member) => member.rightGutter));
    },
    get leftGutter() {
      return Math.max(PLOT_PADDING.left, ...members.map((member) => member.leftGutter));
    },
    paletteOffset(member_id) {
      let offset = 0;

      for (const member of members) {
        if (member.id === member_id) break;

        offset += member.paletteSize;
      }

      return offset;
    },
    register: registry.register,
    claimHost(member_id) {
      if (local_host !== member_id) local_host = member_id;
    },
    releaseHost(member_id) {
      if (local_host === member_id) local_host = null;
    }
  };
}

/** @param {ChartGroup} group */
export function setChartGroup(group) {
  setContext(CHART_GROUP_KEY, group);
  return group;
}

/** @returns {ChartGroup | null} */
export function getChartGroup() {
  return /** @type {ChartGroup | undefined} */ (getContext(CHART_GROUP_KEY)) ?? null;
}

/**
 * The cursor key a chart follows. A chart that names its own key, or `false`, leaves its card's
 * group; one that names nothing follows the card.
 *
 * @param {string | false | undefined} own
 * @param {ChartGroup | null} group
 * @returns {string | undefined}
 */
export function resolveChartSyncKey(own, group) {
  if (own === false) return undefined;

  return own ?? group?.key;
}
