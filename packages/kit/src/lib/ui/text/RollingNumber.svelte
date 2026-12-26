<script lang="ts">
  import { untrack } from "svelte";
  import { merge } from "../../utils/css.js";
  import { readMotionTiming } from "../../utils/motion.js";
  import { splitRollingColumns, turnRollingWheels } from "./rolling-number.js";

  type Props = {
    value: string | number;
    class?: string;
  };

  let { value, class: classes = "" }: Props = $props();

  // Three wheels of 0 to 9, resting on the middle one: a roll of up to nine steps either way starts
  // and ends on the reel, and 9 rolls on to the next wheel's 0 instead of spinning back.
  const WHEEL_COUNT = 3;
  const REEL_DIGITS = Array.from({ length: WHEEL_COUNT * 10 }, (_, index) => String(index % 10));
  const REEL_TEXT = REEL_DIGITS.join("\n");
  const REST_SLOT_OFFSET = 10;
  // Names a leaving column's wheel turn, which holds it on 0 until it goes, so a column that comes
  // back before then can turn it back.
  const CLOSE_ANIMATION_ID = "rolling-number-close";
  // Names a column's width animation, of which it has one at a time (see moveColumnWidth).
  const WIDTH_ANIMATION_ID = "rolling-number-width";

  let text = $derived(String(value));
  let columns = $derived(splitRollingColumns(text));

  // Where each wheel stopped, so the next value turns it on from there, and whether the value is the
  // first, which lands in place. Bookkeeping, not state.
  const last_turn = { text: "", positions: new Map<string, number>(), is_first_value: true };

  let positions = $derived.by(() => {
    const next_positions = turnRollingWheels({
      previous_text: last_turn.text,
      previous_positions: last_turn.positions,
      text
    });

    last_turn.is_first_value = last_turn.text === "";
    last_turn.text = text;
    last_turn.positions = next_positions;

    return next_positions;
  });

  // The position each reel last turned to, so the next one knows how many steps it rolls.
  const reel_positions = new WeakMap<HTMLElement, number>();
  // The roll each reel is in. One with none rests, holding only the digit it shows: thirty lines a
  // digit are in the page only while they move.
  const reel_rolls = new WeakMap<HTMLElement, Animation>();

  function readDigit(position: number) {
    return ((position % 10) + 10) % 10;
  }

  function readRestSlot(position: number) {
    return readDigit(position) + REST_SLOT_OFFSET;
  }

  function writeSlotTransform(slot: number) {
    return `translateY(${(-slot * 100) / REEL_DIGITS.length}%)`;
  }

  // The slot a reel shows this frame, between two digits while it rolls.
  function readShownSlot(reel: HTMLElement) {
    if (!reel_rolls.has(reel)) return readRestSlot(reel_positions.get(reel) ?? 0);

    const digit_height = reel.offsetHeight / REEL_DIGITS.length;
    const offset = new DOMMatrixReadOnly(getComputedStyle(reel).transform).m42;

    return digit_height > 0 ? -offset / digit_height : 0;
  }

  function restReel(reel: HTMLElement) {
    reel_rolls.get(reel)?.cancel();
    reel_rolls.delete(reel);
    reel.textContent = String(readDigit(reel_positions.get(reel) ?? 0));
    reel.style.transform = "";
  }

  // Rolls a reel between two slots in place of any roll still running, by animating its transform,
  // which the compositor runs off the main thread. It rests once it lands; a leaving column's is
  // held where it lands until the column goes.
  function rollReel(
    reel: HTMLElement,
    {
      from_slot,
      to_slot,
      is_leaving = false
    }: {
      from_slot: number;
      to_slot: number;
      is_leaving?: boolean;
    }
  ) {
    const timing = readMotionTiming(reel, { spring: "smooth" });

    // The smooth spring lands at once under reduced motion.
    if (timing.duration <= 0) {
      restReel(reel);
      return;
    }

    reel_rolls.get(reel)?.cancel();
    reel.textContent = REEL_TEXT;
    reel.style.transform = writeSlotTransform(to_slot);

    const roll = reel.animate(
      [{ transform: writeSlotTransform(from_slot) }, { transform: writeSlotTransform(to_slot) }],
      {
        duration: timing.duration,
        easing: timing.css,
        fill: is_leaving ? "forwards" : "none",
        id: is_leaving ? CLOSE_ANIMATION_ID : ""
      }
    );

    reel_rolls.set(reel, roll);

    if (is_leaving) return;

    roll.onfinish = () => {
      if (reel_rolls.get(reel) === roll) restReel(reel);
    };
  }

  // Rolls a reel to its column's position. A position counts whole steps (see turnRollingWheels);
  // the reel lands on its middle wheel, and a roll starts from the same digit on whichever wheel
  // keeps it on the reel.
  function turnReel(position: number) {
    return (reel: HTMLElement) => {
      const previous_position = reel_positions.get(reel);

      if (previous_position === position) return;

      const to_slot = readRestSlot(position);
      let from_slot = to_slot - (position - (previous_position ?? position));

      // Changed again mid-roll: it carries on from where it is, on the wheel nearest the start.
      if (reel_rolls.has(reel)) {
        const shown_slot = readShownSlot(reel);
        const nearest_slot = shown_slot + 10 * Math.round((from_slot - shown_slot) / 10);

        if (nearest_slot >= 0 && nearest_slot <= REEL_DIGITS.length - 1) from_slot = nearest_slot;
      }

      reel_positions.set(reel, position);

      // The first value's columns are drawn at their digits. A column new to the value comes in at 0
      // and turns up to its digit, as an odometer's does when the number grows a digit.
      if (previous_position === undefined) {
        if (last_turn.is_first_value) return;

        from_slot = REST_SLOT_OFFSET;
      }

      if (from_slot === to_slot || from_slot < 0 || from_slot > REEL_DIGITS.length - 1) {
        restReel(reel);
        return;
      }

      rollReel(reel, { from_slot, to_slot });
    };
  }

  function readAnimations(element: Element, id: string) {
    return element.getAnimations().filter((animation) => animation.id === id);
  }

  // Every move of a column's width is this one animation: from the width given to its own, or to
  // nothing as it leaves, in place of any move still running. So a column that turns round part
  // way (closing, then back) or changes its character while it opens carries on from where it is,
  // and no two moves ever draw it at once. A leaving column is held closed until it goes.
  function moveColumnWidth(column: HTMLElement, from_width: number, is_leaving: boolean) {
    const timing = readMotionTiming(column, { spring: "smooth" });

    for (const animation of readAnimations(column, WIDTH_ANIMATION_ID)) animation.cancel();

    if (timing.duration <= 0) return { duration: 0 };

    const to_width = is_leaving ? 0 : column.getBoundingClientRect().width;

    if (!is_leaving && Math.abs(to_width - from_width) < 0.5) return { duration: 0 };

    column.animate([{ width: `${from_width}px` }, { width: `${to_width}px` }], {
      duration: timing.duration,
      easing: timing.css,
      fill: is_leaving ? "forwards" : "none",
      id: WIDTH_ANIMATION_ID
    });

    return { duration: timing.duration };
  }

  // A column new to the value opens to its width as its wheel turns in, so nothing beside it jumps.
  // The first value's columns are drawn with the number and open nothing. A column whose value came
  // back while it closed (10 to 9 to 10 inside the spring) is the same column, still closing: it
  // opens again from the width it shows, its wheel turning back from the slot it shows to its digit.
  function openColumn(column: HTMLElement) {
    const is_moving = readAnimations(column, WIDTH_ANIMATION_ID).length > 0;
    const reel = column.querySelector<HTMLElement>(".reel");

    if (reel && reel_rolls.get(reel)?.id === CLOSE_ANIMATION_ID) {
      rollReel(reel, {
        from_slot: readShownSlot(reel),
        to_slot: readRestSlot(reel_positions.get(reel) ?? 0)
      });
    }

    return moveColumnWidth(column, is_moving ? column.getBoundingClientRect().width : 0, false);
  }

  // A column that leaves turns its wheel down to 0 while its width closes, then goes.
  function closeColumn(column: HTMLElement) {
    const reel = column.querySelector<HTMLElement>(".reel");

    if (reel) {
      const from_slot = readShownSlot(reel);

      rollReel(reel, {
        from_slot,
        to_slot: from_slot - readDigit(Math.round(from_slot)),
        is_leaving: true
      });
    }

    return moveColumnWidth(column, column.getBoundingClientRect().width, true);
  }

  // The columns drawn now by key, and the character each shows, so a column whose character a new
  // value changes in place ("+" to "-") moves its width from the one it showed. Bookkeeping, not
  // state.
  const column_elements = new Map<string, HTMLElement>();
  let shown_characters = new Map<string, string>();
  let width_changes: { column: HTMLElement; from_width: number }[] = [];

  function trackColumn(key: string) {
    return (column: HTMLElement) => {
      column_elements.set(key, column);

      return () => {
        if (column_elements.get(key) === column) column_elements.delete(key);
      };
    };
  }

  // Measured before the page takes the new characters, and only for a column that changes one.
  $effect.pre(() => {
    const next_columns = columns;

    untrack(() => {
      for (const column of next_columns) {
        const element = column_elements.get(column.key);
        const shown = shown_characters.get(column.key);

        if (column.is_digit || !element || shown === undefined || shown === column.character) {
          continue;
        }

        width_changes.push({ column: element, from_width: element.getBoundingClientRect().width });
      }
    });
  });

  $effect(() => {
    const next_columns = columns;

    untrack(() => {
      for (const change of width_changes) moveColumnWidth(change.column, change.from_width, false);

      width_changes = [];
      shown_characters = new Map(next_columns.map((column) => [column.key, column.character]));
    });
  });
</script>

<!-- The reels draw the number and set its width, so a column coming or going opens and closes it.
     The text lying over them is what a selection takes: transparent, it shows only as a selection's
     own colors, it copies as the number shown, and it is what a screen reader reads. A reel's first
     digit is drawn here, untracked: from then on its own rolls write what it holds. -->
<span class={merge("rolling-number tabular-nums", classes)}>
  <span class="reels" aria-hidden="true">
    {#each columns as column (column.key)}
      <span class="column" in:openColumn out:closeColumn {@attach trackColumn(column.key)}>
        {#if column.is_digit}
          <span class="reel" {@attach turnReel(positions.get(column.key) ?? 0)}
            >{untrack(() => column.character)}</span
          >
        {:else}
          {column.character}
        {/if}
      </span>
    {/each}
  </span><span class="text">{text}</span>
</span>

<style>
  /* Inline boxes only, the text out of the flow: a block or a flex box would put a line break
     around the number in a copy, even with nothing in it selectable. */
  .rolling-number {
    position: relative;
    display: inline-block;
    white-space: pre;
  }

  .reels {
    user-select: none;
  }

  /* Each character as wide as its column, which kerning would pull together. */
  .text {
    position: absolute;
    top: 0;
    left: 0;
    color: transparent;
    font-kerning: none;
  }

  /* One line of the text around it tall, its glyph where that line puts the text's own, so a
     selection covers the number as tall as the words beside it. */
  .column {
    display: inline-block;
    height: 1lh;
    overflow: hidden;
    vertical-align: top;
  }

  /* The digits a line each, so the reel moves a whole line per step. */
  .reel {
    display: inline-block;
    vertical-align: top;
  }
</style>
