<script lang="ts" generics="Own extends ChatResponseOwnSegment = never">
  import { CircleAlert, CircleSlash, CornerDownRight, Pause } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { merge } from "../../utils/css.js";
  import ChatReasoning from "./ChatReasoning.svelte";
  import ChatThinking from "./ChatThinking.svelte";
  import ChatToolCall from "./ChatToolCall.svelte";
  import ChatToolCallGroup from "./ChatToolCallGroup.svelte";
  import { isOwnSegment, keepToolCallRuns, readSegmentKey } from "./tool-call-runs.js";
  import type {
    ChatResponseOutcome,
    ChatResponseOutcomeNote,
    ChatResponseOwnSegment,
    ChatResponseSegment,
    ChatToolCallItem,
    ChatToolCallRun,
    ChatToolCallsMode
  } from "./types.d.ts";

  type Props = {
    segments: (ChatResponseSegment | Own)[];
    isRunning?: boolean;
    heading?: string | null;
    toolCalls?: ChatToolCallsMode;
    /** Read only without toolCalls: true is "each", false is "hidden". */
    isVerbose?: boolean;
    /** One of Kit's four endings, or the app's own words and icon. */
    outcome?: ChatResponseOutcome | ChatResponseOutcomeNote | null;
    /**
     * Draws a stretch of text: its words and its segment's key (its own, else its place), so an app
     * can keep what it draws from it, such as a block at a time while it streams.
     */
    text?: Snippet<[string, string]>;
    /** Draws a tool call in each mode, in place of ChatToolCall. */
    toolCall?: Snippet<[ChatToolCallItem]>;
    /** Draws a run of tool calls in grouped mode, in place of ChatToolCallGroup. */
    toolRun?: Snippet<[ChatToolCallRun]>;
    /** Draws a segment of the app's own type, where it stands, in every mode. */
    segment?: Snippet<[Own]>;
    class?: string;
  };

  let {
    segments,
    isRunning = false,
    heading = null,
    toolCalls = undefined,
    isVerbose = false,
    outcome = null,
    text = undefined,
    toolCall = undefined,
    toolRun = undefined,
    segment: ownSegment = undefined,
    class: classes = ""
  }: Props = $props();

  const OUTCOME_NOTES: Record<ChatResponseOutcome, ChatResponseOutcomeNote> = {
    stopped: { label: "Stopped", icon: Pause },
    failed: { label: "Failed", icon: CircleAlert },
    interrupted: { label: "Interrupted", icon: CircleSlash },
    continued: { label: "Continued below", icon: CornerDownRight }
  };

  // Each item kept while it holds the same, so a streamed word draws only the text that grew.
  const keepRuns = keepToolCallRuns<Own>();

  // TODO(chat-tool-calls-mode): remove isVerbose once every app passes toolCalls instead.
  let tool_calls = $derived(toolCalls ?? (isVerbose ? "each" : "hidden"));
  let run_items = $derived(tool_calls === "grouped" ? keepRuns(segments) : []);
  // Read as a key, so a word streamed into the last text tells no run it changed.
  let last_item_key = $derived(run_items[run_items.length - 1]?.key ?? null);
  let is_last_run_open = $derived(isRunning && run_items[run_items.length - 1]?.kind === "run");
  let outcome_note = $derived(typeof outcome === "string" ? OUTCOME_NOTES[outcome] : outcome);
</script>

{#snippet answerText(content: string, key: string)}
  {#if text}
    {@render text(content, key)}
  {:else}
    <p class="text-sm leading-6 whitespace-pre-wrap text-gray-1000">{content}</p>
  {/if}
{/snippet}

{#snippet askedQuestions(questions: string[])}
  <ol class="space-y-1 text-sm leading-6 text-gray-1000" aria-label="Questions asked">
    {#each questions as question, question_index (question_index)}
      <li class="flex gap-2">
        {#if questions.length > 1}
          <span class="w-4 shrink-0 text-gray-900 tabular-nums">{question_index + 1}.</span>
        {/if}
        <span class="min-w-0 whitespace-pre-wrap">{question}</span>
      </li>
    {/each}
  </ol>
{/snippet}

{#snippet eachToolCall(call: ChatToolCallItem)}
  {#if toolCall}
    {@render toolCall(call)}
  {:else}
    <ChatToolCall
      label={call.label}
      status={call.status}
      meta={call.meta}
      code={call.code}
      codeLabel={call.codeLabel}
      fields={call.fields}
    />
  {/if}
{/snippet}

<div class={merge("space-y-3", classes)} data-chat-response>
  {#if isRunning && !is_last_run_open}
    <ChatThinking {heading} hasHeading={tool_calls !== "each"} />
  {/if}

  {#if tool_calls === "grouped"}
    {#each run_items as item (item.key)}
      {#if item.kind === "run"}
        <!-- A run of one call is a chip too, so a run reads the same from its first call. The last
        run stays running while the response runs, so it never reads as done between one call and
        the next; once the response ends, nothing in it runs. -->
        {#if toolRun}
          {@render toolRun({
            key: item.key,
            calls: item.calls,
            isRunning: isRunning && item.key === last_item_key,
            isFinished: !isRunning
          })}
        {:else}
          <ChatToolCallGroup
            calls={item.calls}
            isRunning={isRunning && item.key === last_item_key}
            isFinished={!isRunning}
          />
        {/if}
      {:else if isOwnSegment(item.segment)}
        {@render ownSegment?.(item.segment)}
      {:else if item.segment.type === "text"}
        {@render answerText(item.segment.content, item.key)}
      {:else}
        {@render askedQuestions(item.segment.questions)}
      {/if}
    {/each}
  {:else}
    {#each segments as segment, index (readSegmentKey(segment, index))}
      {#if isOwnSegment(segment)}
        {@render ownSegment?.(segment)}
      {:else if segment.type === "text"}
        {#if segment.content}
          {@render answerText(segment.content, readSegmentKey(segment, index))}
        {/if}
      {:else if segment.type === "questions"}
        {@render askedQuestions(segment.questions)}
      {:else if tool_calls === "each" && segment.type === "reasoning"}
        <ChatReasoning content={segment.content} />
      {:else if tool_calls === "each" && segment.type === "tool"}
        {@render eachToolCall(segment)}
      {/if}
    {/each}
  {/if}

  <!-- Hiding reasoning never hides how a response ended. -->
  {#if outcome_note && !isRunning}
    <p class="flex h-5 items-center gap-1.5 text-xs text-gray-800" data-chat-response-outcome>
      {#if outcome_note.icon}
        {@const Icon = outcome_note.icon}
        <Icon class="h-3 w-3 shrink-0" />
      {/if}
      {outcome_note.label}
    </p>
  {/if}
</div>
