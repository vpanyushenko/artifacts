<script lang="ts">
  import { untrack } from "svelte";
  import { merge } from "../../utils/css.js";
  import { getFieldErrorDescriptionId, initFieldContext } from "./context.svelte.js";
  import FieldErrorLine from "./FieldErrorLine.svelte";
  import {
    clampTimeMinutes,
    parseTypedTime,
    readDayPeriodLabels,
    readHourCycle,
    readTimeMinutes,
    writeTimeValue
  } from "./time.js";

  /**
   * A time of day in parts, hours and minutes (and AM or PM on a 12-hour clock), as macOS Calendar
   * and Reminders draw one: each part takes digits as typed (1015 or 10:15), steps with the up and
   * down arrows, and the left and right arrows move between them. Its value is "HH:mm" in 24 hours,
   * empty until both parts are filled, as the browser's own time input reports it.
   */
  type Props = {
    id?: string;
    value?: string;
    /** The earliest time, "HH:mm". Stepping stops at it; a time typed before it moves up to it. */
    min?: string;
    /** The latest time, "HH:mm". Stepping stops at it; a time typed after it moves down to it. */
    max?: string;
    /** 12 or 24 hours; the system's own by default. */
    hourCycle?: 12 | 24;
    error?: string;
    isDisabled?: boolean;
    controlSize?: "small" | "medium" | "large" | "xlarge";
    "aria-label"?: string;
    class?: string;
  };

  const generated_id = $props.id();

  let {
    id = `time-${generated_id}`,
    value = $bindable(""),
    min = undefined,
    max = undefined,
    hourCycle = undefined,
    error = $bindable(""),
    isDisabled = false,
    controlSize = undefined,
    "aria-label": aria_label = undefined,
    class: classes = ""
  }: Props = $props();

  type Part = "hour" | "minute" | "period";

  // A small field's parts are a 20px line with 2px above and below, so a focused part's highlight
  // stays inside the field's focus ring, as it does at every larger size.
  const SIZE_STYLES = {
    small: "h-6 rounded-md py-0.5 leading-5 sm:leading-5",
    medium: "h-9 rounded-md",
    large: "h-12 rounded-lg",
    xlarge: "h-14 rounded-xl px-4 text-lg leading-7"
  };

  const initial_id = untrack(() => id);
  // On its own, with no Label, the control joins the Form it sits in itself.
  const ctx = initFieldContext(() => (error = ""), {
    id: initial_id,
    value,
    error,
    placeholder: "",
    disabled: untrack(() => isDisabled),
    loading: false
  });

  ctx.id = ctx.id && !ctx.id.startsWith("elmt-") ? ctx.id : initial_id;

  $effect.pre(() => {
    ctx.value = value;
    ctx.error = error;
    ctx.disabled = isDisabled;
  });

  let cycle = $derived(hourCycle ?? readHourCycle());
  let period_labels = $derived(readDayPeriodLabels());
  let parts: Part[] = $derived(cycle === 12 ? ["hour", "minute", "period"] : ["hour", "minute"]);

  // What the parts hold: a 24-hour hour and a minute, each empty until set, and the half of the
  // day a 12-hour clock shows. A first digit that a second could follow waits in `typed`.
  let hour: number | null = $state(null);
  let minute: number | null = $state(null);
  let is_pm = $state(false);
  let typed: { part: Part; digit: number } | null = $state(null);
  let last_value: string | null = null;
  let group: HTMLDivElement | undefined = $state();

  // A value set from outside (the first, a reset, the app) fills the parts; one made here already
  // has.
  $effect.pre(() => {
    const next = value;

    if (next === last_value) return;

    untrack(() => {
      const minutes = readTimeMinutes(next);

      last_value = next;
      typed = null;
      hour = minutes === null ? null : Math.floor(minutes / 60);
      minute = minutes === null ? null : minutes % 60;
      is_pm = hour !== null && hour >= 12;
    });
  });

  function writeValue() {
    const next = hour === null || minute === null ? "" : writeTimeValue(hour * 60 + minute);

    last_value = next;
    value = next;
  }

  function setMinutes(minutes: number) {
    hour = Math.floor(minutes / 60);
    minute = minutes % 60;
    is_pm = hour >= 12;
    writeValue();
  }

  // The time the parts start from when they are stepped empty: now, inside the range.
  function readStartMinutes() {
    const now = new Date();

    return clampTimeMinutes(now.getHours() * 60 + now.getMinutes(), { min, max });
  }

  function step(part: Part, delta: 1 | -1) {
    typed = null;

    if (hour === null || minute === null) {
      setMinutes(readStartMinutes());
      return;
    }

    let next = hour * 60 + minute;

    // Each part wraps on its own, as macOS's do: the hours past 23, the minutes past 59.
    if (part === "hour") next = ((hour + delta + 24) % 24) * 60 + minute;
    else if (part === "minute") next = hour * 60 + ((minute + delta + 60) % 60);
    else next = ((hour + 12) % 24) * 60 + minute;

    setMinutes(clampTimeMinutes(next, { min, max }));
  }

  // The hour as it is shown: 1 to 12 with a 12-hour clock, 00 to 23 with a 24-hour one.
  function showHour() {
    if (typed?.part === "hour") return String(typed.digit);
    if (hour === null) return "--";
    if (cycle === 12) return String(hour % 12 || 12);

    return String(hour).padStart(2, "0");
  }

  function showMinute() {
    if (typed?.part === "minute") return `0${typed.digit}`;
    if (minute === null) return "--";

    return String(minute).padStart(2, "0");
  }

  function setHour(shown: number) {
    hour = cycle === 12 ? (shown % 12) + (is_pm ? 12 : 0) : shown;
    minute ??= hour !== null ? 0 : null;
    writeValue();
  }

  function focusPart(part: Part | undefined) {
    if (!part) return;

    group?.querySelector<HTMLElement>(`[data-time-part="${part}"]`)?.focus();
  }

  function moveFrom(part: Part, offset: 1 | -1) {
    focusPart(parts[parts.indexOf(part) + offset]);
  }

  // A digit fills its part: one that no second digit could follow fills it at once and moves on,
  // and one that could waits for the second.
  // The largest a part can hold: 59 minutes, or the clock's last hour.
  function readHighest(part: Part) {
    if (part === "minute") return 59;

    return cycle === 12 ? 12 : 23;
  }

  function typeDigit(part: Part, digit: number) {
    const highest_first = Math.floor(readHighest(part) / 10);

    if (typed?.part === part) {
      const both = typed.digit * 10 + digit;
      const lowest = part === "hour" && cycle === 12 ? 1 : 0;
      const highest = readHighest(part);

      typed = null;

      if (both < lowest || both > highest) return;

      if (part === "hour") setHour(both);
      else setMinuteTyped(both);

      moveFrom(part, 1);
      return;
    }

    if (digit <= highest_first) {
      typed = { part, digit };

      if (part === "hour" && (cycle === 24 || digit > 0)) setHour(digit);
      else if (part === "minute") setMinuteTyped(digit);

      return;
    }

    if (part === "hour") setHour(digit);
    else setMinuteTyped(digit);

    moveFrom(part, 1);
  }

  function setMinuteTyped(typed_minute: number) {
    minute = typed_minute;
    hour ??= cycle === 12 && !is_pm ? 0 : 12;
    writeValue();
  }

  function setPeriod(next_is_pm: boolean) {
    is_pm = next_is_pm;

    if (hour !== null) {
      hour = (hour % 12) + (next_is_pm ? 12 : 0);
      writeValue();
    }
  }

  function clearPart(part: Part) {
    typed = null;

    if (part === "hour") hour = null;
    else if (part === "minute") minute = null;

    writeValue();
  }

  function handleKeydown(event: KeyboardEvent, part: Part) {
    if (isDisabled || event.metaKey || event.ctrlKey || event.altKey) return;

    const key = event.key;

    if (key === "ArrowUp" || key === "ArrowDown") {
      event.preventDefault();
      step(part, key === "ArrowUp" ? 1 : -1);
      return;
    }

    if (key === "ArrowLeft" || key === "ArrowRight") {
      event.preventDefault();
      typed = null;
      moveFrom(part, key === "ArrowRight" ? 1 : -1);
      return;
    }

    if (key === "Backspace" || key === "Delete") {
      event.preventDefault();
      clearPart(part);
      return;
    }

    if (cycle === 12 && /^[ap]$/i.test(key)) {
      event.preventDefault();
      setPeriod(key.toLowerCase() === "p");

      if (part === "period") moveFrom(part, 1);

      return;
    }

    if (part !== "period" && /^\d$/.test(key)) {
      event.preventDefault();
      typeDigit(part, Number(key));
      return;
    }

    // A separator moves on from the hour, keeping a single digit typed there.
    if (part === "hour" && /^[:.\s]$/.test(key)) {
      event.preventDefault();
      typed = null;
      moveFrom(part, 1);
    }
  }

  // A pasted time fills every part at once.
  function handlePaste(event: ClipboardEvent) {
    const minutes = parseTypedTime(event.clipboardData?.getData("text/plain") ?? "");

    if (minutes === null) return;

    event.preventDefault();
    typed = null;
    setMinutes(minutes);
  }

  // Leaving the field settles it: a single digit still waiting counts as typed, and a time outside
  // min and max moves inside them.
  function handleFocusOut(event: FocusEvent) {
    if (event.relatedTarget instanceof Node && group?.contains(event.relatedTarget)) return;

    typed = null;

    if (hour !== null && minute !== null) {
      setMinutes(clampTimeMinutes(hour * 60 + minute, { min, max }));
    }
  }

  function readPartValue(part: Part) {
    if (part === "hour") {
      if (hour === null) return undefined;

      return cycle === 12 ? hour % 12 || 12 : hour;
    }

    if (part === "minute") return minute ?? undefined;

    return is_pm ? 1 : 0;
  }
</script>

{#snippet partButton(part: Part, shown: string, label: string, low: number, high: number)}
  <span
    role="spinbutton"
    tabindex={isDisabled ? -1 : 0}
    aria-label={label}
    aria-valuemin={low}
    aria-valuemax={high}
    aria-valuenow={readPartValue(part)}
    aria-valuetext={shown === "--" ? "Empty" : shown}
    aria-disabled={isDisabled ? "true" : undefined}
    aria-invalid={ctx.error ? "true" : undefined}
    aria-describedby={getFieldErrorDescriptionId(ctx)}
    data-time-part={part}
    class={[
      "rounded-[0.1875rem] px-0.5 tabular-nums outline-hidden focus:bg-primary focus:text-white",
      // Two digits wide whatever they show (9, 10, --), so the field is as wide as its clock and
      // typing never moves what follows; an hour's digit sits beside the colon.
      part === "period" ? "" : "min-w-[calc(2ch_+_0.25rem)]",
      part === "hour" ? "text-right" : "",
      shown === "--" ? "text-gray-800" : ""
    ]}
    onkeydown={(event) => handleKeydown(event, part)}
    onpointerdown={(event) => {
      event.preventDefault();

      if (!isDisabled) (event.currentTarget as HTMLElement).focus();
    }}>{shown}</span
  >
{/snippet}
<FieldErrorLine>
  <div
    bind:this={group}
    id={ctx.id}
    role="group"
    aria-label={aria_label ?? (typeof ctx.label === "string" ? ctx.label : undefined)}
    data-time-field
    class={merge(
      "tg-touch-tall tg-touch-text flex w-fit items-center rounded-md bg-gray-100 px-2.5 py-1.5 shadow-xs ring-1 ring-gray-400 ring-inset has-[:focus]:ring-focus has-[:focus]:ring-primary sm:text-sm sm:leading-6",
      ctx?.label || ctx?.custom_label ? "mt-2" : "mt-0",
      ctx.disabled ? "cursor-not-allowed text-gray-800" : "text-gray-1000",
      ctx.error ? "text-red-800 ring-red-800" : "",
      controlSize ? SIZE_STYLES[controlSize] : "",
      classes
    )}
    onpaste={handlePaste}
    onfocusout={handleFocusOut}
  >
    {@render partButton("hour", showHour(), "Hours", cycle === 12 ? 1 : 0, cycle === 12 ? 12 : 23)}
    <span aria-hidden="true" class="text-gray-900">:</span>
    {@render partButton("minute", showMinute(), "Minutes", 0, 59)}
    {#if cycle === 12}
      <span class="w-1"></span>
      {@render partButton("period", is_pm ? period_labels.pm : period_labels.am, "AM or PM", 0, 1)}
    {/if}
  </div>
</FieldErrorLine>
