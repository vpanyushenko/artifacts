<script lang="ts">
  import { untrack } from "svelte";
  import { merge } from "../../utils/css.js";
  import { joinFormErrorClear } from "../form/join-form-error-clear.svelte.js";
  import { getContext, getFieldErrorId, initContext } from "./context.svelte.js";
  import type { LabelProps } from "./types.d.ts";

  let {
    error = $bindable(""),
    standingError = "",
    label = $bindable(""),
    children,
    class: classes = "",
    showErrorLabel = true,
    errorSummaryId = undefined,
    id = ""
  }: LabelProps = $props();

  const ctx_store =
    getContext() ||
    initContext({
      id: untrack(() => id),
      value: "",
      error,
      placeholder: "",
      disabled: false,
      loading: false
    });

  // Where the field's error shows in words, which its controls name as their description: this
  // label's place; with no label, its caption's place (Caption.svelte), or with no caption either, a
  // tooltip by the control (FieldErrorLine.svelte); or with the line off, the summary the field
  // names instead. None of them moves what's around the field.
  const is_labelled = $derived(Boolean(label || children));

  $effect.pre(() => {
    let error_line: "label" | "caption" | "control" | "none" = "none";

    if (showErrorLabel) {
      if (is_labelled) error_line = "label";
      else error_line = ctx_store.has_caption ? "caption" : "control";
    }

    ctx_store.error_line = error_line;
    ctx_store.error_id = showErrorLabel ? getFieldErrorId(ctx_store.id) : errorSummaryId;
  });

  ctx_store.label = label;
  // A label drawn from a snippet, so its control keeps a label's gap above it.
  ctx_store.custom_label = untrack(() => !label && Boolean(children));
  // Its first paint shows the error already, standing or not; the effects below keep it in step.
  ctx_store.error = ctx_store.error || error || untrack(() => standingError);

  // The Form a field sits in clears its error as a new submit starts, and a field with no label or
  // caption clears it as the person types the fix (FieldErrorLine.svelte). A standing error isn't
  // the save's to answer, so it stays.
  const clearSaveError = () => {
    error = "";
    ctx_store.error = standingError;
  };

  ctx_store.clear_error = clearSaveError;
  joinFormErrorClear(clearSaveError);

  // Each error shows its own 5 s: one set again, or cleared, stops the timer of the one before, so
  // an older timer never cuts a newer error short. A standing error holding under it shows after.
  $effect(() => {
    if (!error) return;

    ctx_store.error = error;

    const timeout = setTimeout(() => {
      error = "";
      ctx_store.error = standingError;
    }, 5000);

    return () => clearTimeout(timeout);
  });

  // A standing error shows for as long as it holds, under the save's own error while that lasts.
  $effect(() => {
    if (error) return;

    ctx_store.error = standingError;
  });
</script>

{#if ctx_store.error && showErrorLabel && is_labelled}
  <!-- The error takes the label's place on screen, but the field keeps its name: the label stays for
  screen readers, and the error is the field's description (its controls point at this id). -->
  <label for={ctx_store.id} class="sr-only">
    {#if ctx_store.label}{ctx_store.label}{:else}{@render children?.()}{/if}
  </label>
  <p
    id={getFieldErrorId(ctx_store.id)}
    class={merge("block text-sm leading-6 text-error", classes)}
  >
    {ctx_store.error}
  </p>
{:else if ctx_store.label}
  <label
    for={ctx_store.id}
    class={merge("block text-sm leading-6 font-medium text-gray-1000", classes)}
  >
    {ctx_store.label}
  </label>
{:else if children}
  <label
    for={ctx_store.id}
    class={merge("block text-sm leading-6 font-medium text-gray-1000", classes)}
  >
    {@render children()}
  </label>
{/if}
<!-- With no label, a field's error takes its caption's place (Caption.svelte), or with no caption, a
tooltip by its control (FieldErrorLine.svelte). -->
