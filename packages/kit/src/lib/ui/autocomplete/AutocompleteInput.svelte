<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";
  import { merge } from "../../utils/css.js";
  import { getAutocompleteContext } from "./context.svelte.js";

  type NativeInputProps = Omit<
    HTMLInputAttributes,
    | "aria-activedescendant"
    | "aria-autocomplete"
    | "aria-controls"
    | "aria-expanded"
    | "aria-haspopup"
    | "aria-label"
    | "autocomplete"
    | "children"
    | "class"
    | "onbeforekeydown"
    | "onfocus"
    | "oninput"
    | "onkeydown"
    | "role"
    | "type"
    | "value"
  >;

  const generated_id = $props.id();

  type Props = {
    id?: string;
    value?: string;
    element?: HTMLInputElement;
    placeholder?: string;
    ariaLabel?: string;
    autocomplete?: HTMLInputAttributes["autocomplete"];
    openOnFocus?: boolean;
    openOnInput?: boolean;
    variant?: "field" | "inline";
    class?: string;
    onbeforekeydown?: (event: KeyboardEvent & { currentTarget: HTMLInputElement }) => void;
    onfocus?: HTMLInputAttributes["onfocus"];
    oninput?: HTMLInputAttributes["oninput"];
    onkeydown?: HTMLInputAttributes["onkeydown"];
  } & NativeInputProps;

  let {
    id = `autocomplete-input-${generated_id}`,
    value = $bindable(""),
    element = $bindable(),
    placeholder = "",
    ariaLabel = "",
    autocomplete = "off",
    openOnFocus = true,
    openOnInput = true,
    variant = "field",
    class: classes = "",
    onbeforekeydown: consumer_onbeforekeydown,
    onfocus: consumer_onfocus,
    oninput: consumer_oninput,
    onkeydown: consumer_onkeydown,
    ...props
  }: Props = $props();

  const context = getAutocompleteContext();

  function connectElement(node: HTMLInputElement) {
    element = node;
    context.setEditorElement(node);

    return () => {
      context.setEditorElement(undefined);

      if (element === node) element = undefined;
    };
  }

  function handleFocus(event: FocusEvent & { currentTarget: HTMLInputElement }) {
    consumer_onfocus?.(event);

    if (!event.defaultPrevented && openOnFocus) void context.refresh();
  }

  async function handleInput(event: Event & { currentTarget: EventTarget & HTMLInputElement }) {
    const request = context.beginRefresh();

    await consumer_oninput?.(event);

    if (!event.defaultPrevented && openOnInput) await context.refresh("first", request);
  }

  function handleKeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    consumer_onbeforekeydown?.(event);

    if (event.defaultPrevented) {
      if (event.key === "Escape") event.stopPropagation();

      consumer_onkeydown?.(event);
      return;
    }

    consumer_onkeydown?.(event);

    if (event.defaultPrevented) {
      if (event.key === "Escape") event.stopPropagation();

      return;
    }

    context.handleKeydown(event);
  }
</script>

<input
  {...props}
  {@attach connectElement}
  bind:value
  {id}
  type="text"
  role="combobox"
  aria-label={ariaLabel || undefined}
  aria-autocomplete="list"
  aria-expanded={context.isOpen()}
  aria-haspopup="listbox"
  aria-controls={context.isOpen() ? context.getListId() : undefined}
  aria-activedescendant={context.getActiveOptionId()}
  {autocomplete}
  {placeholder}
  class={merge(
    variant === "inline"
      ? "tg-touch-text min-w-16 flex-1 border-0 bg-transparent px-1 py-0 text-gray-1000 outline-hidden placeholder:text-gray-800 focus:border-0 focus:ring-0 focus:outline-hidden sm:text-sm sm:leading-6"
      : "tg-touch-tall tg-touch-text block w-full min-w-12 rounded-md border-0 bg-gray-100 py-1.5 shadow-xs ring-1 ring-gray-400 ring-inset placeholder:text-gray-800 focus-visible:ring-focus focus-visible:ring-primary focus-visible:ring-inset sm:text-sm sm:leading-6",
    classes
  )}
  onfocus={handleFocus}
  oninput={handleInput}
  onkeydown={handleKeydown}
/>
