import { createContext } from "svelte";

/**
 * @typedef {{
 *   index: number;
 *   count: number;
 *   is_rushing: boolean;
 *   items: HTMLElement[];
 *   move: (step: number) => void;
 *   register: (item: HTMLElement) => () => void;
 *   swipe: (event: WheelEvent) => void;
 *   takeSwipes: (handler: (event: WheelEvent) => void) => () => void;
 * }} CarouselContext
 */

/**
 * @type {[
 *   () => CarouselContext,
 *   (context: CarouselContext) => CarouselContext,
 *   () => boolean
 * ]}
 */
const [getCarouselContext, setCarouselContext, hasCarouselContext] = createContext();

export { setCarouselContext };

/** The Carousel a part sits in; a part outside one throws, as it has nothing to move. */
export function getContext() {
  if (!hasCarouselContext()) throw new Error("A Carousel part goes inside a Carousel.");

  return getCarouselContext();
}
