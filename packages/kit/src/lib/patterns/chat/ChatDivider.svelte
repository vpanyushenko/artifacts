<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";

  type Props = (
    | { label: string; children?: Snippet }
    | {
        /** The line's name for a screen reader, beside content that reads on its own. */
        label?: string;
        /** Inline content drawn where the label goes, such as words with an issue's link. */
        children: Snippet;
      }
  ) & {
    color?: "gray" | "blue" | "red";
    align?: "center" | "end";
    class?: string;
  } & Omit<HTMLAttributes<HTMLDivElement>, "class" | "color" | "children">;

  let {
    label = undefined,
    children = undefined,
    color = "gray",
    align = "center",
    class: classes = "",
    ...props
  }: Props = $props();

  // Each color's label and rules. Red reads as blue does, in red, its rules a lighter red beside the
  // label.
  const LOOKS = {
    gray: { label: "text-gray-900", rule: "bg-gray-alpha-200" },
    blue: { label: "font-medium text-blue-900", rule: "bg-blue-700" },
    red: { label: "font-medium text-red-900", rule: "bg-red-500" }
  };

  let look = $derived(LOOKS[color]);
  // Words that wrap keep a rule of at least 24px on each side (one at the end) and break into
  // balanced, centered lines.
  const RULE_CLASS = "h-px min-w-6 flex-1";
  const WORDS_CLASS = "min-w-0 text-balance text-center [overflow-wrap:anywhere]";

  let rule_class = $derived(merge(RULE_CLASS, look.rule));

  // The width of the words' longest drawn line, in the element's own pixels (a scale animation
  // around the thread shrinks client rects), or null while they fit on one line.
  function readLongestLineWidth(words: HTMLElement) {
    const range = document.createRange();
    const lines: { top: number; bottom: number; left: number; right: number }[] = [];

    range.selectNodeContents(words);

    for (const rect of Array.from(range.getClientRects())) {
      if (rect.width === 0) continue;

      const middle = rect.top + rect.height / 2;
      const line = lines.find((drawn) => middle >= drawn.top && middle <= drawn.bottom);

      if (line) {
        line.left = Math.min(line.left, rect.left);
        line.right = Math.max(line.right, rect.right);
      } else {
        lines.push({ top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right });
      }
    }

    const drawn_width = words.getBoundingClientRect().width;

    if (lines.length < 2 || drawn_width === 0) return null;

    const longest = Math.max(...lines.map((line) => line.right - line.left));

    return longest * (words.offsetWidth / drawn_width);
  }

  // A wrapped box keeps the whole width it was given, so the rules would stop short of shorter
  // lines; sized to its longest line, the rules run up to the words. Measured with the width let go,
  // so a wider thread can take the words back onto one line.
  function fitWordsToLongestLine(words: HTMLElement) {
    words.style.width = "";

    const longest = readLongestLineWidth(words);

    if (longest !== null) words.style.width = `${Math.ceil(longest) + 1}px`;
  }

  // Watches the line rather than the words: fitting the words changes their size, never the line's.
  function fitWordsAsTheLineResizes(words: HTMLElement) {
    void label;

    const observer = new ResizeObserver(() => fitWordsToLongestLine(words));

    if (words.parentElement) observer.observe(words.parentElement);

    return () => observer.disconnect();
  }
</script>

{#if children}
  <!-- A separator hides what it holds, so a line with links in it is a group its content reads in,
       named by the label when there is one. -->
  <div
    role={label ? "group" : undefined}
    aria-label={label}
    class={merge("flex items-center gap-2 text-xs", look.label, classes)}
    data-chat-divider
    {...props}
  >
    <span class={rule_class} aria-hidden="true"></span>
    <!-- A link in it takes the line's size, as one in running text does, not a link's own. -->
    <span
      class={merge(WORDS_CLASS, "[&_a]:[font-size:inherit] [&_a]:[line-height:inherit]")}
      {@attach fitWordsAsTheLineResizes}
    >
      {@render children()}
    </span>
    {#if align === "center"}<span class={rule_class} aria-hidden="true"></span>{/if}
  </div>
{:else}
  <div
    role="separator"
    aria-label={label}
    class={merge("flex items-center gap-2 text-xs", look.label, classes)}
    data-chat-divider
    {...props}
  >
    <span class={rule_class}></span>
    <span class={WORDS_CLASS} aria-hidden="true" {@attach fitWordsAsTheLineResizes}>{label}</span>
    {#if align === "center"}<span class={rule_class}></span>{/if}
  </div>
{/if}
