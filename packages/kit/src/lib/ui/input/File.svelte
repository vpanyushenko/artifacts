<script lang="ts">
  import { FileSpreadsheet } from "@lucide/svelte";
  import { Button, HStack, IconUpload, Spinner } from "../../index.js";
  import TitleTooltip from "../tooltip/TitleTooltip.svelte";
  import type { FileInputProps } from "./types.d.ts";

  const generated_id = $props.id();

  let {
    id = `file-${generated_id}`,
    accept = ".json,.csv",
    maxMb = 50,
    label = "Select File",
    isDisabled = false,
    selection = "card",
    caption = "",
    file = $bindable(null)
  }: FileInputProps = $props();

  let file_input_ref: HTMLInputElement | undefined = $state();
  let error = $state("");
  let is_loading = $state(false);

  let file_name = $derived(file?.name || "");
  let file_size = $derived(file ? formatFileSize(file.size) : "");
  let file_extension = $derived(file_name.split(".").pop()?.toUpperCase() || "");

  /** Format file size to human readable string */
  function formatFileSize(bytes: number): string {
    if (bytes === 0) return "0 B";

    const units = ["B", "KB", "MB", "GB"];
    let unit_index = 0;
    let value = bytes;

    while (value >= 1024 && unit_index < units.length - 1) {
      value /= 1024;
      unit_index++;
    }

    return `${value.toFixed(unit_index === 0 ? 0 : 2)} ${units[unit_index]}`;
  }

  /** Handle file selection */
  function handleFile(selected_file: File) {
    if (isDisabled) return;

    error = "";

    const file_size_mb = selected_file.size / (1024 * 1024);

    if (maxMb !== null && file_size_mb > maxMb) {
      error = `File size too large. Please choose a file under ${maxMb}MB`;
      return;
    }

    file = selected_file;
  }

  /** Handle file input change */
  function handleFileInput(event: Event & { currentTarget: EventTarget & HTMLInputElement }) {
    if (isDisabled) return;

    const files = event.currentTarget?.files;

    if (files && files.length > 0) {
      handleFile(files[0]);
    }
  }

  /** Handle drag over */
  function handleDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();

    if (isDisabled) return;

    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "copy";
    }
  }

  /** Handle file drop */
  function handleDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();

    if (isDisabled) return;

    const files = event.dataTransfer?.files;

    if (files && files.length > 0) {
      handleFile(files[0]);
    }
  }

  function handleDelete() {
    if (isDisabled) return;

    file = null;
    error = "";

    if (file_input_ref) {
      file_input_ref.value = "";
    }
  }
</script>

{#if file && selection === "compact"}
  <div class="space-y-3 min-w-0" {id} role="group" aria-label="Selected file">
    <HStack class="min-w-0 gap-3">
      <FileSpreadsheet size={22} class="shrink-0 text-gray-700" aria-hidden="true" />
      <div class="min-w-0">
        <TitleTooltip text={file_name} showWhenTruncated>
          {#snippet children(tooltip)}
            <p class="truncate text-sm font-medium text-gray-1000" {@attach tooltip}>
              {file_name}
            </p>
          {/snippet}
        </TitleTooltip>
        <p class="mt-0.5 text-xs text-gray-600">{caption ? `${caption} · ` : ""}{file_size}</p>
      </div>
    </HStack>
    <Button label="Choose another file" theme="outline" {isDisabled} onclick={handleDelete} />
  </div>
{:else}
  <div class="flex flex-col gap-2" {id}>
    <div
      class={[
        "relative w-full rounded-lg border-2 border-dashed border-gray-300 bg-gray-100 transition-colors",
        !isDisabled && !file ? "has-focus-visible:ring-focus has-focus-visible:ring-primary" : ""
      ]}
      class:border-gray-200={isDisabled}
      class:bg-gray-100={isDisabled}
      class:cursor-not-allowed={isDisabled}
      class:hover:border-gray-400={!isDisabled && !file}
      ondragover={handleDragOver}
      ondrop={handleDrop}
      role="group"
      aria-label="File upload area"
      aria-disabled={isDisabled ? "true" : undefined}
    >
      <input
        type="file"
        class={file
          ? "sr-only"
          : "absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"}
        {accept}
        bind:this={file_input_ref}
        onchange={handleFileInput}
        onkeydown={(event) => {
          if (isDisabled || (event.key !== "Enter" && event.key !== " ")) return;

          event.preventDefault();
          event.currentTarget.click();
        }}
        disabled={isDisabled || Boolean(file)}
        tabindex={file ? -1 : undefined}
        aria-label={label}
        aria-describedby={error ? `${id}-error` : undefined}
      />

      {#if !file}
        <div
          class="flex h-32 flex-col items-center justify-center p-4"
          class:cursor-pointer={!isDisabled}
          class:cursor-not-allowed={isDisabled}
        >
          {#if is_loading}
            <Spinner class="h-8 w-8 text-gray-800" />
          {:else if error}
            <p id={`${id}-error`} class="text-center text-sm text-red-500">{error}</p>
          {:else}
            <IconUpload class="text-gray-500" />
            <p class="mt-2 text-center text-sm text-gray-500">{label}</p>
            {#if maxMb !== null}
              <p class="mt-1 text-sm text-gray-500">Max {maxMb}MB</p>
            {/if}
          {/if}
        </div>
      {:else}
        <div class="relative flex h-32 flex-col items-center justify-center p-4">
          <Button
            icon="trash"
            ariaLabel={`Remove ${file_name}`}
            onclick={handleDelete}
            {isDisabled}
            theme="error"
            size="medium"
            class="absolute top-2 right-2 z-10"
          />
          <div
            class="flex h-10 w-10 items-center justify-center rounded-sm bg-gray-200 text-xs font-bold text-gray-600"
          >
            {file_extension}
          </div>
          <p class="mt-2 max-w-full truncate text-center font-medium text-gray-900">{file_name}</p>
          <p class="text-sm text-gray-500">{file_size}</p>
        </div>
      {/if}
    </div>
  </div>
{/if}
