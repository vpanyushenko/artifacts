<script lang="ts">
  import { onDestroy, tick, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import { claimOverlayEscape, registerOverlay } from "../../utils/overlay-stack.js";
  import { setAutocompleteContext } from "./context.svelte.js";

  const generated_id = $props.id();
  const overlay_owner = Symbol("autocomplete");

  type Props = {
    id?: string;
    items?: any[];
    isOpen?: boolean;
    isDisabled?: (item: any, index: number) => boolean;
    loop?: boolean;
    closeOnSelect?: boolean;
    commitOnTab?: boolean;
    openWhenEmpty?: boolean;
    resolve?: (item: any, index: number) => any | Promise<any>;
    onselect?: (item: any, index: number, resolved: any) => boolean | void;
    children: Snippet;
    class?: string;
  };

  let {
    id = `autocomplete-${generated_id}`,
    items = [],
    isOpen = $bindable(false),
    isDisabled = (item) => Boolean(item?.disabled),
    loop = true,
    closeOnSelect = true,
    commitOnTab = false,
    openWhenEmpty = false,
    resolve = undefined,
    onselect = () => {},
    children,
    class: classes = ""
  }: Props = $props();

  let active_index: number | null = $state(null);
  let input_modality: "keyboard" | "pointer" = $state("keyboard");
  let list_element: HTMLElement | undefined;
  let editor_element: HTMLInputElement | HTMLTextAreaElement | undefined;
  let root_element: HTMLDivElement | undefined;
  let selection_request = 0;
  let refresh_request = 0;
  let expected_is_open = untrack(() => isOpen);

  let list_id = $derived(`${id}-listbox`);
  let enabled_indexes = $derived(
    items.flatMap((item, index) => (isDisabled(item, index) ? [] : [index]))
  );
  let resolved_active_index = $derived.by(() => {
    if (!isOpen || enabled_indexes.length === 0) return null;

    return active_index !== null && enabled_indexes.includes(active_index)
      ? active_index
      : enabled_indexes[0];
  });

  $effect(() => {
    if (!isOpen) return;

    return registerOverlay(overlay_owner, {
      getElement: () => list_element ?? root_element
    });
  });

  $effect.pre(() => {
    const controlled_is_open = isOpen;

    if (controlled_is_open === expected_is_open) return;

    expected_is_open = controlled_is_open;
    selection_request += 1;
    refresh_request += 1;

    if (!controlled_is_open) active_index = null;
  });

  $effect.pre(() => {
    const indexes = enabled_indexes;
    const allow_empty = openWhenEmpty;

    if (isOpen && indexes.length === 0 && !allow_empty) closeForEmptyResults();
  });

  onDestroy(() => {
    selection_request += 1;
    refresh_request += 1;
  });

  function getOptionId(index: number) {
    return `${list_id}-option-${index}`;
  }

  function getActiveOptionId() {
    return resolved_active_index === null ? undefined : getOptionId(resolved_active_index);
  }

  function scrollActiveIntoView() {
    const active_option_id = getActiveOptionId();

    if (!active_option_id || !list_element) return;

    const option = document.getElementById(active_option_id);
    const scrollport =
      list_element.scrollHeight > list_element.clientHeight
        ? list_element
        : list_element.parentElement;

    if (!option || !scrollport) return;

    const option_rect = option.getBoundingClientRect();
    const scrollport_rect = scrollport.getBoundingClientRect();

    if (option_rect.top < scrollport_rect.top) {
      scrollport.scrollTop -= scrollport_rect.top - option_rect.top;
    } else if (option_rect.bottom > scrollport_rect.bottom) {
      scrollport.scrollTop += option_rect.bottom - scrollport_rect.bottom;
    }
  }

  function moveActive(delta: number) {
    if (enabled_indexes.length === 0) return;

    const current_position =
      resolved_active_index === null ? -1 : enabled_indexes.indexOf(resolved_active_index);

    let next_position = current_position + delta;

    if (loop) {
      next_position = (next_position + enabled_indexes.length) % enabled_indexes.length;
    } else {
      next_position = Math.max(0, Math.min(next_position, enabled_indexes.length - 1));
    }

    active_index = enabled_indexes[next_position] ?? null;
    input_modality = "keyboard";
    void tick().then(scrollActiveIntoView);
  }

  function setOpen(next_is_open: boolean) {
    expected_is_open = next_is_open;
    isOpen = next_is_open;
  }

  function close() {
    selection_request += 1;
    refresh_request += 1;
    setOpen(false);
    active_index = null;
  }

  function closeForEmptyResults() {
    selection_request += 1;
    setOpen(false);
    active_index = null;
  }

  function resetActive() {
    active_index = null;
    input_modality = "keyboard";
  }

  function focusEditor() {
    editor_element?.focus({ preventScroll: true });
  }

  function beginRefresh() {
    selection_request += 1;
    return ++refresh_request;
  }

  async function refresh(direction: "first" | "last" = "first", request = beginRefresh()) {
    await tick();

    if (request !== refresh_request || document.activeElement !== editor_element) return false;

    input_modality = "keyboard";

    if (enabled_indexes.length === 0) {
      setOpen(openWhenEmpty);
      active_index = null;
      return true;
    }

    active_index =
      direction === "last"
        ? (enabled_indexes[enabled_indexes.length - 1] ?? null)
        : (enabled_indexes[0] ?? null);

    setOpen(true);
    await tick();

    if (request !== refresh_request) return false;

    scrollActiveIntoView();
    return true;
  }

  function itemIsCurrent(item: any, index: number) {
    return index >= 0 && index < items.length && Object.is(items[index], item);
  }

  async function select(item: any, index: number) {
    if (!itemIsCurrent(item, index) || isDisabled(item, index)) return false;

    refresh_request += 1;

    const request = ++selection_request;
    const resolver = resolve;
    const resolved = resolver ? await resolver(item, index) : item;

    if (
      request !== selection_request ||
      !isOpen ||
      !itemIsCurrent(item, index) ||
      isDisabled(item, index) ||
      (resolver && (resolved === false || resolved === null || resolved === undefined))
    ) {
      return false;
    }

    const accepted = onselect(item, index, resolved);

    if (request !== selection_request || !isOpen || accepted === false) return false;

    if (closeOnSelect) {
      setOpen(false);
      active_index = null;
    } else {
      resetActive();
      setOpen(openWhenEmpty || enabled_indexes.length > 0);
    }

    return true;
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return false;

    if (event.key === "Escape") {
      if (isOpen) {
        if (!claimOverlayEscape(event, overlay_owner)) return false;

        close();
        return true;
      }

      close();
      return false;
    }

    if (!isOpen) {
      if (event.key === "ArrowDown" && enabled_indexes.length > 0) {
        event.preventDefault();
        void refresh("first");
        return true;
      }

      if (event.key === "ArrowUp" && enabled_indexes.length > 0) {
        event.preventDefault();
        void refresh("last");
        return true;
      }

      return false;
    }

    if (
      enabled_indexes.length === 0 &&
      (event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Home" ||
        event.key === "End")
    ) {
      return false;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveActive(1);
      return true;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(-1);
      return true;
    }

    if (event.key === "Home") {
      event.preventDefault();
      active_index = enabled_indexes[0] ?? null;
      input_modality = "keyboard";
      void tick().then(scrollActiveIntoView);
      return true;
    }

    if (event.key === "End") {
      event.preventDefault();
      active_index = enabled_indexes[enabled_indexes.length - 1] ?? null;
      input_modality = "keyboard";
      void tick().then(scrollActiveIntoView);
      return true;
    }

    // ⌘↵ and Ctrl+↵ belong to the page (send, file an issue), so only a plain Enter picks.
    if (
      event.key === "Enter" &&
      !event.metaKey &&
      !event.ctrlKey &&
      resolved_active_index !== null
    ) {
      event.preventDefault();
      event.stopPropagation();
      void select(items[resolved_active_index], resolved_active_index);
      return true;
    }

    if (event.key === "Tab") {
      if (commitOnTab && resolved_active_index !== null) {
        event.preventDefault();
        event.stopPropagation();
        void select(items[resolved_active_index], resolved_active_index);
        return true;
      }

      close();
    }

    return false;
  }

  function setActive(item: any, index: number, source: "keyboard" | "pointer") {
    if (isDisabled(item, index)) return;

    active_index = index;
    input_modality = source;
  }

  function setListElement(element: HTMLElement | undefined) {
    list_element = element;
  }

  function setEditorElement(element: HTMLInputElement | HTMLTextAreaElement | undefined) {
    editor_element = element;

    if (!element) refresh_request += 1;
  }

  function connectRoot(element: HTMLDivElement) {
    root_element = element;
    return () => {
      if (root_element === element) root_element = undefined;
    };
  }

  function handleWindowPointerdown(event: PointerEvent) {
    if (
      !(event.target instanceof Node) ||
      root_element?.contains(event.target) ||
      (!isOpen && document.activeElement !== editor_element)
    ) {
      return;
    }

    close();
  }

  function handleWindowKeydownCapture(event: KeyboardEvent) {
    if (
      event.key !== "Escape" ||
      !isOpen ||
      (event.target instanceof Node && root_element?.contains(event.target))
    ) {
      return;
    }

    if (!claimOverlayEscape(event, overlay_owner)) return;

    close();
  }

  function handleFocusout(event: FocusEvent) {
    if (!isOpen) return;
    if (event.relatedTarget instanceof Node && root_element?.contains(event.relatedTarget)) return;

    void tick().then(() => {
      if (
        document.activeElement instanceof Node &&
        root_element?.contains(document.activeElement)
      ) {
        return;
      }

      close();
    });
  }

  setAutocompleteContext({
    getListId: () => list_id,
    isOpen: () => isOpen,
    getEditorElement: () => editor_element,
    getOptionId,
    isActive: (index) => resolved_active_index === index,
    isDisabled: (item, index) => isDisabled(item, index),
    getActiveOptionId,
    getInputModality: () => input_modality,
    focusEditor,
    setActive,
    handleKeydown,
    beginRefresh,
    refresh,
    close,
    resetActive,
    select,
    setEditorElement,
    setListElement
  });
</script>

<svelte:window
  onpointerdown={handleWindowPointerdown}
  onkeydowncapture={handleWindowKeydownCapture}
/>

<div
  {@attach connectRoot}
  class={merge("relative flex w-full flex-col", classes)}
  data-tg-autocomplete-root
  onfocusout={handleFocusout}
>
  {@render children()}
</div>
