/** @param {import("./chart.d.ts").ChartTimeRangeStateOptions} options */
export function createChartTimeRangeState(options) {
  let presets = $state(options.presets);
  let defaultPreset = $state(options.defaultPreset);
  let selectedPreset = $state(options.initialPreset ?? options.defaultPreset);
  let startAt = $state(options.initialRange.startAt);
  let endAt = $state(options.initialRange.endAt);
  let overviewStartAt = $state(options.initialRange.startAt);
  let overviewEndAt = $state(options.initialRange.endAt);
  let isCustom = $state(false);

  /**
   * @param {import("./chart.d.ts").ChartTimePreset} preset
   * @param {import("./chart.d.ts").ChartTimeRange} [restoredRange]
   */
  function selectPreset(preset, restoredRange) {
    const range = restoredRange ?? options.resolvePreset(preset);

    selectedPreset = preset;
    startAt = range.startAt;
    endAt = range.endAt;
    overviewStartAt = range.startAt;
    overviewEndAt = range.endAt;
    isCustom = false;
    return range;
  }

  /**
   * @param {Date} start
   * @param {Date} end
   * @param {{ overviewStartAt?: Date; overviewEndAt?: Date }} [rangeOptions]
   */
  function selectCustom(start, end, rangeOptions = {}) {
    startAt = start;
    endAt = end;
    overviewStartAt =
      rangeOptions.overviewStartAt ??
      new Date(Math.min(overviewStartAt.getTime(), start.getTime()));

    overviewEndAt =
      rangeOptions.overviewEndAt ?? new Date(Math.max(overviewEndAt.getTime(), end.getTime()));

    isCustom = true;
    return { startAt, endAt };
  }

  function refresh() {
    if (isCustom) return { startAt, endAt };

    return selectPreset(selectedPreset);
  }

  function reset() {
    return selectPreset(defaultPreset);
  }

  /** @param {import("./chart.d.ts").ChartTimeRangeConfiguration} configuration */
  function configure(configuration) {
    presets = configuration.presets;
    defaultPreset = configuration.defaultPreset;
    selectedPreset = configuration.selectedPreset ?? configuration.defaultPreset;
    startAt = configuration.range.startAt;
    endAt = configuration.range.endAt;
    overviewStartAt = configuration.range.startAt;
    overviewEndAt = configuration.range.endAt;
    isCustom = false;
  }

  return {
    get presets() {
      return presets;
    },
    get defaultPreset() {
      return defaultPreset;
    },
    get selectedPreset() {
      return selectedPreset;
    },
    get startAt() {
      return startAt;
    },
    get endAt() {
      return endAt;
    },
    get overviewStartAt() {
      return overviewStartAt;
    },
    get overviewEndAt() {
      return overviewEndAt;
    },
    get isCustom() {
      return isCustom;
    },
    selectPreset,
    selectCustom,
    refresh,
    reset,
    configure
  };
}
