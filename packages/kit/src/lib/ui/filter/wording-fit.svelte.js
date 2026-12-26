// A chip's value is semibold and at most `max-w-40` wide (FilterBar's chips). Both that width and the
// text sizes are in rem, so measuring at a 16px root holds at any zoom. The pixel off covers rounding.
const MAX_VALUE_WIDTH = 159;
const FONT_SIZES = { small: 12, medium: 14, large: 16 };

/**
 * Picks the wording a chip shows whole. It measures before the chip draws, so a chip never arrives
 * in one wording and swaps to another. Call it while a component initializes.
 */
export function createWordingFit() {
  /** @type {CanvasRenderingContext2D | null} */
  let context = null;
  let font_family = $state("");

  // Words measured before a web font arrived are measured again in it.
  $effect(() => {
    document.fonts.ready.then(() => (font_family = getComputedStyle(document.body).fontFamily));
  });

  /** @param {string} words @param {keyof typeof FONT_SIZES} size */
  function isFitting(words, size) {
    context ??= document.createElement("canvas").getContext("2d");

    if (!context) return false;

    const family = font_family || getComputedStyle(document.body).fontFamily;

    context.font = `600 ${FONT_SIZES[size]}px ${family}`;

    return context.measureText(words).width <= MAX_VALUE_WIDTH;
  }

  return {
    /**
     * The first wording that fits, else the last.
     *
     * @param {string[]} wordings
     * @param {keyof typeof FONT_SIZES} size
     */
    pick(wordings, size) {
      const last = wordings[wordings.length - 1];

      if (wordings.length === 1 || typeof document === "undefined") return last;

      return wordings.find((words) => isFitting(words, size)) ?? last;
    }
  };
}
