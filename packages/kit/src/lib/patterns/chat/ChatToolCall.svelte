<script lang="ts">
  import { Check, ChevronDown, CircleAlert, CircleSlash, Pause } from "@lucide/svelte";
  import { Chip, CopyButton, Spinner } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { motionSlide } from "../../utils/motion.js";
  import type { ChatToolCallField, ChatToolCallStatus } from "./types.d.ts";

  type Props = {
    label: string;
    status: ChatToolCallStatus;
    meta?: string;
    code?: string;
    /** What the code line is, which its Copy is named for. Default is `"code"` */
    codeLabel?: string;
    fields?: ChatToolCallField[];
    open?: boolean;
    class?: string;
  };

  let {
    label,
    status,
    meta = undefined,
    code = undefined,
    codeLabel = "code",
    fields = [],
    // Bindable, as ChatToolCallGroup's is, so an app can keep which calls are open across a thread
    // it leaves and comes back to.
    open = $bindable(false),
    class: classes = ""
  }: Props = $props();

  let has_details = $derived(Boolean(meta) || Boolean(code) || fields.length > 0);

  // Each Copy is named for what it copies, so Tab says which value Space takes: a field's name
  // reads inside the name ("Exit code" as "Copy exit code"), an acronym as written ("Copy URL").
  function nameCopy(name: string) {
    const word = /^[A-Z][a-z]/.test(name) ? `${name[0].toLowerCase()}${name.slice(1)}` : name;

    return `Copy ${word}`;
  }
</script>

{#snippet chipContent()}
  <span class="inline-flex min-w-0 items-center gap-1.5">
    {#if status === "running"}
      <Spinner class="h-3 w-3 shrink-0" />
    {:else if status === "stopped"}
      <Pause class="h-3 w-3 shrink-0" />
    {:else if status === "refused"}
      <CircleSlash class="h-3 w-3 shrink-0" />
    {:else if status === "failed"}
      <CircleAlert class="h-3 w-3 shrink-0 text-red-900" />
    {:else}
      <Check class="h-3 w-3 shrink-0" />
    {/if}
    <span class="truncate">{label}</span>
    {#if status === "refused"}
      <span class="shrink-0 text-gray-900">Refused</span>
    {:else if status === "failed"}
      <span class="shrink-0 text-red-900">Failed</span>
    {/if}
    {#if has_details}
      <ChevronDown
        class={merge(
          "h-3 w-3 shrink-0 transition-transform duration-[var(--motion-duration-base)] ease-[var(--motion-ease-out)] motion-reduce:transition-none",
          open ? "rotate-180" : ""
        )}
      />
    {/if}
  </span>
{/snippet}

{#if has_details}
  <!-- In a wrapping row of tool calls the wrapper steps aside, so an open call's details go under
  the whole row instead of splitting it; on its own the details open under the chip.
  ChatThread stops following when one of these opens, so the details stay where they appear. -->
  <div class={merge("max-w-full [.flex-wrap>&]:contents", classes)} data-chat-tool data-chat-box>
    <button
      type="button"
      class="block w-fit max-w-full rounded-md focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden"
      aria-expanded={open}
      aria-label={`Inspect ${label}`}
      onclick={() => (open = !open)}
    >
      <Chip color="gray" class="max-w-full">{@render chipContent()}</Chip>
    </button>
    {#if open}
      <!-- In a row, the row's gap spaces the details from the chips. -->
      <div class="order-last mt-2 w-full basis-full [.flex-wrap>*>&]:mt-0" transition:motionSlide>
        <div
          class="space-y-2 rounded-lg border border-gray-400 bg-background-200 p-3 text-xs text-gray-900"
        >
          <!-- A long unbroken label, such as a file path or an address, breaks anywhere rather than
          push the tool's name past the card; the name keeps its width, up to half the line. -->
          <div class="flex items-start justify-between gap-3" data-chat-tool-head>
            <span class="min-w-0 font-semibold [overflow-wrap:anywhere] text-gray-1000"
              >{label}</span
            >
            {#if meta}<span
                class="max-w-[50%] shrink-0 text-right [overflow-wrap:anywhere]"
                data-chat-tool-meta>{meta}</span
              >{/if}
          </div>
          <!-- Copy sits at the top right of the code line and of each field that isn't prose, as a
          code block's does, and copies the value as given. Pulled into the line's height, so
          the details keep their spacing. -->
          {#if code}
            <div class="flex items-start justify-between gap-2" data-chat-tool-code>
              <p class="min-w-0 font-mono leading-5 break-all">{code}</p>
              <span class="-my-0.5 shrink-0"
                ><CopyButton text={code} size="small" label={nameCopy(codeLabel)} /></span
              >
            </div>
          {/if}
          {#each fields as field (field.name)}
            <div class="min-w-0 border-t border-gray-400 pt-2" data-chat-tool-field={field.name}>
              <div class="mb-1 flex items-center justify-between gap-2">
                <p class="min-w-0 font-medium text-gray-1000">{field.name}</p>
                {#if !field.prose}
                  <span class="-my-1 shrink-0"
                    ><CopyButton
                      text={field.value}
                      size="small"
                      label={nameCopy(field.name)}
                    /></span
                  >
                {/if}
              </div>
              {#if field.prose}
                <p class="text-xs leading-5 break-words whitespace-pre-wrap">{field.value}</p>
              {:else}
                <pre class="font-mono text-xs break-all whitespace-pre-wrap">{field.value}</pre>
              {/if}
            </div>
          {/each}
        </div>
      </div>
    {/if}
  </div>
{:else}
  <!-- A box of its own, so a message reads it as one under its header; in a row it steps aside. -->
  <div class="flex max-w-full [.flex-wrap>&]:contents" data-chat-box>
    <Chip color="gray" class={merge("max-w-full", classes)}>{@render chipContent()}</Chip>
  </div>
{/if}
