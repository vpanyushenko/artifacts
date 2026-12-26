/**
 * @param {{
 *   hasLabel: boolean;
 *   hasValueLabel: boolean;
 *   labelWidth?: import("./meter.d.ts").CssLengthPercentage;
 *   valueWidth?: import("./meter.d.ts").CssLengthPercentage;
 * }} options
 */
export function getStandaloneMeterLayout({ hasLabel, hasValueLabel, labelWidth, valueWidth }) {
  const label_column = labelWidth ?? "max-content";
  const value_column = valueWidth ?? "max-content";
  const track_column = "minmax(0, 1fr)";

  if (hasLabel && hasValueLabel) {
    return {
      columns: `${label_column} ${track_column} ${value_column}`,
      trackColumn: 2,
      valueColumn: 3
    };
  }

  if (hasLabel) {
    return {
      columns: `${label_column} ${track_column}`,
      trackColumn: 2,
      valueColumn: null
    };
  }

  if (hasValueLabel) {
    return {
      columns: `${track_column} ${value_column}`,
      trackColumn: 1,
      valueColumn: 2
    };
  }

  return {
    columns: track_column,
    trackColumn: 1,
    valueColumn: null
  };
}
