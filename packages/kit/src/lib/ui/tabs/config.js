// How the selected tab is marked, by theme: the same at rest, drawn inside the selected tab, and
// while it glides from one tab to the next. Placement is each one's own. An underlined tab's line
// takes its width and color from the strip, which lights it while the keys' focus is in it.
export const TAB_INDICATOR_STYLES = {
  segments: "bg-background-100 shadow-xs ring-1 ring-gray-alpha-200",
  tabs: "bg-transparent border-b-[length:var(--tg-tab-line-width)] border-[color:var(--tg-tab-line-color)] rounded-none"
};
