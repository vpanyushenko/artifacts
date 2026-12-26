<script lang="ts">
  import { merge } from "../../utils/css.js";
  import { parseQuestionAnswers } from "./answers.js";

  type Props = {
    answers: string;
    class?: string;
  };

  let { answers, class: classes = "" }: Props = $props();

  // InlineQuestionPrompt sends a question left blank as this.
  const SKIPPED_ANSWER = "(skipped)";

  let pairs = $derived(parseQuestionAnswers(answers));
</script>

<!-- Each answer under the question it answers, so a reply reads as answers rather than as the
member asking themselves. Text in any other shape shows as it was written. -->
{#if pairs.length > 0}
  <dl class={merge("space-y-2", classes)}>
    {#each pairs as pair, index (index)}
      <div>
        <dt class="text-xs leading-5 whitespace-pre-wrap text-gray-900">{pair.question}</dt>
        {#if pair.answer === SKIPPED_ANSWER}
          <dd class="text-gray-900">Skipped</dd>
        {:else}
          <dd class="whitespace-pre-wrap">{pair.answer}</dd>
        {/if}
        {#if pair.comment}
          <dd class="whitespace-pre-wrap text-gray-900">Comment: {pair.comment}</dd>
        {/if}
      </div>
    {/each}
  </dl>
{:else}
  <p class={merge("whitespace-pre-wrap", classes)}>{answers}</p>
{/if}
