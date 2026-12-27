// The chip at the end of a Button's label (`labelEnd`), as far from the button's end as from its top
// and bottom, and never taller than the button allows.

export const LABEL_END_SIZES = {
  small: { button: "pr-1", chip: "rounded-xs px-1 py-0" },
  medium: { button: "pr-2", chip: "rounded-sm px-1.5 py-0.5" },
  large: { button: "pr-3", chip: "" },
  xlarge: { button: "pr-3.5", chip: "text-sm" }
};

/**
 * The chip's tone on a filled button, in the button's own text color; on any other it's Kit's gray
 * chip. A gray button's is a tint of its text. A color's is a tint away from its text, since one
 * toward it would take small words below 4.5:1 (blue, 3.4:1; as here, 7:1).
 *
 * @param {{ theme: string; color: import("../../utils/types.d.ts").Color }} button
 */
export function readLabelEndTone({ theme, color }) {
  if (theme !== "solid" && theme !== "error") return "";

  let fill = "bg-black/25";

  if (theme === "solid" && color === "gray") {
    fill = "bg-[color-mix(in_srgb,currentColor_18%,transparent)]";
  } else if (theme === "solid" && (color === "amber" || color === "lime")) {
    fill = "bg-white/30";
  }

  return `${fill} text-current ring-transparent`;
}
