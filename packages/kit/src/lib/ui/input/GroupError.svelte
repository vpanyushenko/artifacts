<script lang="ts">
  import { untrack } from "svelte";
  import { getFormFieldErrors } from "../form/field-errors.js";
  import { joinFormErrorClear } from "../form/join-form-error-clear.svelte.js";

  type Props = {
    id: string;
    error?: string;
    showErrorLabel?: boolean;
  };

  let { id, error = $bindable(""), showErrorLabel = true }: Props = $props();

  // The Form a group sits in clears its error as a new submit starts, and brings the group into
  // view when a save puts an error on it.
  const form_field_errors = getFormFieldErrors();

  joinFormErrorClear(() => {
    error = "";
  });

  $effect(() => {
    if (!error) return;

    untrack(() => form_field_errors?.reportError());

    const current_error = error;
    const timeout = setTimeout(() => {
      if (error === current_error) error = "";
    }, 5000);

    return () => clearTimeout(timeout);
  });
</script>

{#if error && showErrorLabel}
  <p {id} class="basis-full text-sm leading-6 text-error">{error}</p>
{/if}
