<script lang="ts">
  import type { HTMLTextareaAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";
  import { getAutocompleteContext } from "./context.svelte.js";

  type NativeTextareaProps = Omit<
    HTMLTextareaAttributes,
    | "aria-activedescendant"
    | "aria-autocomplete"
    | "aria-controls"
    | "aria-expanded"
    | "aria-haspopup"
    | "aria-label"
    | "autocomplete"
    | "children"
    | "class"
    | "onfocus"
    | "oninput"
    | "onkeydown"
    | "role"
    | "value"
  >;

  const generated_id = $props.id();

  type Props = {
    id?: string;
    value?: string;
    element?: HTMLTextAreaElement;
    placeholder?: string;
    ariaLabel?: string;
    autocomplete?: HTMLTextareaAttributes["autocomplete"];
    rows?: number;
    openOnFocus?: boolean;
    openOnInput?: boolean;
    commitOnShiftEnter?: boolean;
    variant?: "field" | "inline";
    class?: string;
    onbeforekeydown?: (event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) => void;
    onfocus?: HTMLTextareaAttributes["onfocus"];
    oninput?: HTMLTextareaAttributes["oninput"];
    onkeydown?: HTMLTextareaAttributes["onkeydown"];
  } & NativeTextareaProps;

  let {
    id = `autocomplete-textarea-${generated_id}`,
    value = $bindable(""),
    element = $bindable(),
    placeholder = "",
    ariaLabel = "",
    autocomplete = "off",
    rows = 3,
    openOnFocus = false,
    openOnInput = true,
    commitOnShiftEnter = false,
    variant = "field",
    class: classes = "",
    onbeforekeydown: consumer_onbeforekeydown,
    onfocus: consumer_onfocus,
    oninput: consumer_oninput,
    onkeydown: consumer_onkeydown,
    ...props
  }: Props = $props();

  const context = getAutocompleteContext();

  function connectElement(node: HTMLTextAreaElement) {
    element = node;
    context.setEditorElement(node);

    return () => {
      context.setEditorElement(undefined);

      if (element === node) element = undefined;
    };
  }

  function handleFocus(event: FocusEvent & { currentTarget: HTMLTextAreaElement }) {
    consumer_onfocus?.(event);

    if (!event.defaultPrevented && openOnFocus) void context.refresh();
  }

  async function handleInput(event: Event & { currentTarget: EventTarget & HTMLTextAreaElement }) {
    const request = context.beginRefresh();

    await consumer_oninput?.(event);

    if (!event.defaultPrevented && openOnInput) await context.refresh("first", request);
  }

  function handleKeydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) {
    consumer_onbeforekeydown?.(event);

    if (event.defaultPrevented) {
      if (event.key === "Escape") event.stopPropagation();

      consumer_onkeydown?.(event);
      return;
    }

    if (event.key !== "Enter" || !event.shiftKey || commitOnShiftEnter) {
      context.handleKeydown(event);
    }

    consumer_onkeydown?.(event);
  }
</script>

<textarea
  {...props}
  {@attach connectElement}
  bind:value
  {id}
  {rows}
  aria-label={ariaLabel || undefined}
  aria-autocomplete="list"
  aria-controls={context.isOpen() ? context.getListId() : undefined}
  aria-activedescendant={context.getActiveOptionId()}
  aria-haspopup="listbox"
  {autocomplete}
  {placeholder}
  class={merge(
    variant === "inline"
      ? "tg-touch-text min-w-16 flex-1 resize-none border-0 bg-transparent px-1 py-0 text-gray-1000 outline-hidden placeholder:text-gray-800 focus:border-0 focus:ring-0 focus:outline-hidden sm:text-sm sm:leading-6"
      : "tg-touch-tall tg-touch-text block w-full resize-none rounded-md border-0 bg-gray-100 py-1.5 text-gray-1000 shadow-xs ring-1 ring-gray-400 ring-inset placeholder:text-gray-800 focus-visible:ring-focus focus-visible:ring-primary focus-visible:ring-inset sm:text-sm sm:leading-6",
    classes
  )}
  onfocus={handleFocus}
  oninput={handleInput}
  onkeydown={handleKeydown}></textarea>
