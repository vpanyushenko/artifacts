<script module lang="ts">
  import { registerOverlay } from "../../utils/overlay-stack.js";

  // One Escape owner for every prompt on the page. A prompt's keys only reach the prompt holding
  // focus, so that one is dismissed; an owner per prompt let only the last one mounted claim Escape.
  const prompts_escape_owner = Symbol("inline-question-prompts");
  let mounted_prompt_count = 0;
  let release_prompts_escape_owner: (() => void) | undefined;

  function registerPromptEscapeOwner() {
    mounted_prompt_count++;
    release_prompts_escape_owner ??= registerOverlay(prompts_escape_owner, {
      placement: "background"
    });

    return () => {
      mounted_prompt_count--;

      if (mounted_prompt_count > 0) return;

      release_prompts_escape_owner?.();
      release_prompts_escape_owner = undefined;
    };
  }
</script>

<script lang="ts">
  import { Check, ChevronDown, Info } from "@lucide/svelte";
  import type { Component, Snippet } from "svelte";
  import { onMount, tick, untrack } from "svelte";
  import { on } from "svelte/events";
  import { SvelteSet } from "svelte/reactivity";
  import {
    app,
    Button,
    CHIP_COLORS,
    DropdownPopover,
    DropdownWrapper,
    DropZone,
    Input,
    KBD,
    RichTextarea,
    TabsActive,
    TabsButton,
    TabsWrapper,
    TextareaInput,
    toggleDropdown,
    Tooltip
  } from "../../index.js";
  import { readPastedFiles } from "../../ui/input/files.js";
  import TitleTooltip from "../../ui/tooltip/TitleTooltip.svelte";
  import { isComposingKey } from "../../utils/composing.js";
  import { merge } from "../../utils/css.js";
  import { motionSlide } from "../../utils/motion.js";
  import { claimOverlayEscape } from "../../utils/overlay-stack.js";
  import { isRichWebHref, parseRichMarkdown, readRichPlainText } from "../../utils/rich-text.js";
  import type { RichNode } from "../../utils/rich-text.js";
  import type { Color } from "../../utils/types.d.ts";
  import { markSend } from "./send-motion.js";

  /**
   * An option's answer is its label; the description only explains it. A held-back option is drawn
   * disabled and answers nothing; its description says why.
   */
  type QuestionOption = { label: string; description?: string; isDisabled?: boolean };

  type Question = {
    question: string;
    /** Sanitized HTML shown in place of `question`, which stays the text the answers quote. */
    questionHtml?: string;
    /**
     * More about the question, such as why it is asked, in a popover from an info button after it,
     * folded or not. The answers and Review quote only the question.
     */
    detail?: string;
    /** Sanitized HTML shown in place of `detail`, such as rendered markdown with a link. */
    detailHtml?: string;
    /** One or two words for the question's tab, such as "Chart" or "Time zone". */
    title?: string;
    /** `secret` is a masked text field whose value comes in `onsubmit`'s `secrets`. */
    inputType: "text" | "textarea" | "secret" | "confirm" | "select";
    /**
     * A select's options, or answers a text, textarea or secret question gives instead of typing,
     * such as Deny. A picked one answers in place of what was typed, which is never sent.
     */
    options?: (string | QuestionOption)[];
    /** A line, or a few short facts each on its own line, under the field or the options. */
    caption?: string | string[];
    default?: string;
    placeholder?: string;
    multiSelect?: boolean;
    optional?: boolean;
  };

  // A choice's key is the one it shows; a yes or no shows Y or N and still takes its number.
  type Choice = {
    value: string;
    label: string;
    description: string;
    key: string;
    numberKey: string;
    isDisabled: boolean;
  };
  /** A file in a note, as the app describes it: saved in the note as [label](href). */
  type NoteFile = {
    href: string;
    label: string;
    icon?: Component<{ class?: string }>;
    iconUrl?: string;
    isFailed?: boolean;
    failedReason?: string;
  };

  type QuestionHeader = {
    label: string;
    /** What the label is about, such as the tool and who gets it: "dig · issues' agents". */
    detail?: string;
    icon?: Component<{ class?: string }>;
    /** Default is `"gray"` */
    color?: Color;
  };

  type Props = {
    questions: Question[];
    /**
     * A band across the card's top that says what is asked before a word is read, such as a
     * permission request. A screen reader hears it first.
     */
    header?: QuestionHeader;
    /** What is typed for each question, by its question text: a comment, or a text answer. */
    drafts?: Record<string, string>;
    /**
     * Each answered question's answer, by its question text, so a card in parts keeps the parts
     * answered across a remount or a reload.
     */
    answered?: Record<string, string>;
    /** A multiple-choice question's picks before it is answered, by its question text. */
    picks?: Record<string, string[]>;
    /**
     * A secret question's typed value, by its question text: passed in memory only, never stored by
     * Kit.
     */
    secrets?: Record<string, string>;
    /** Draws a question's text, in place of its plain text, such as with an issue's mark. */
    questionText?: Snippet<[Question]>;
    /** Draws an option's label, in place of its plain text. */
    optionLabel?: Snippet<[string, Question]>;
    /** Draws an option's description, in place of its plain text. */
    optionDescription?: Snippet<[string, Question]>;
    /** What the question is about, such as a mockup, drawn full width above the question. */
    media?: Snippet;
    /**
     * Whether the card is folded to its header and one bar: the question it is on, under it the
     * answer once there is one, or how many are answered when it asks several. Bind it to start
     * folded or to fold again; the chevron, Enter, the arrows and Space unfold it, and a number
     * still picks.
     */
    optionsCollapsed?: boolean;
    /**
     * Files pasted or dropped on a question, anywhere on the card, become chips in its note where
     * the caret was last, or at its end, as in a rich textarea: the app keeps each file and answers
     * with its item. With it, a comment or a text answer is a rich textarea; a secret's field never
     * takes files.
     */
    onfiles?: (question: Question, files: File[]) => NoteFile[] | Promise<NoteFile[]>;
    /** The item a file's saved address is now, so a card mounted again draws its chips. */
    describeFile?: (href: string) => NoteFile | null | undefined;
    /** The most characters a file's chip shows of its name; see RichTextarea. */
    fileNameLength?: number;
    /**
     * A secret question's value comes in `secrets`, by question text; its answer only says it was
     * given. The files in each question's note come in `files`, by question text; its answer names
     * them where they sit in the text.
     */
    onsubmit: (
      answers: string,
      secrets: Record<string, string>,
      files: Record<string, NoteFile[]>
    ) => void | Promise<void>;
    ondismiss?: (questions: Question[]) => void;
    /**
     * Takes focus as the card appears, into the first question's field when it starts with one,
     * unless the member is typing elsewhere. Off unless the page asks, as every field's is.
     */
    isFocused?: boolean;
    class?: string;
  };

  // No fallback for drafts: a host binds its entry for a card before the card has one, and Svelte
  // refuses to bind undefined to a prop with a fallback.
  let {
    questions,
    header = undefined,
    drafts = $bindable(),
    answered = $bindable(),
    picks = $bindable(),
    secrets = $bindable(),
    questionText: customQuestionText = undefined,
    optionLabel = undefined,
    optionDescription = undefined,
    media = undefined,
    optionsCollapsed = $bindable(false),
    onfiles = undefined,
    describeFile = undefined,
    fileNameLength = undefined,
    onsubmit,
    ondismiss = undefined,
    isFocused = false,
    class: classes = ""
  }: Props = $props();

  // Number keys pick options 1-9; options past the ninth are reached with the arrows.
  const MAX_NUMBERED_CHOICES = 9;
  // How far a scrolling list fades out at an edge with more past it.
  const EDGE_FADE_REM = 1.5;
  // What a secret answer reads as in the answers, which the transcript shows.
  const SECRET_ANSWER = "(entered, not shown)";
  const MISSING_ANSWER_REASON = "Type an answer first";
  const CONTENT_CONTROL_SELECTOR = "button, summary, input, textarea, select, [role][tabindex]";
  // The keys a focused scroller in the question's own HTML or the media keeps: those that scroll it,
  // and Enter, which picks nothing there.
  const OWN_SCROLLER_KEYS = [
    " ",
    "Enter",
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "PageUp",
    "PageDown",
    "Home",
    "End"
  ];
  const QUESTION_TEXT_CLASS = "text-gray-1000 text-sm font-semibold leading-6";
  const FOLDED_QUESTION_TEXT_CLASS = `${QUESTION_TEXT_CLASS} truncate [&>*]:truncate`;
  // The header's color is mixed with transparency, so a tinted window's hue shows through it as it
  // does through the gray tokens.
  const HEADER_COLORS: Record<Color, string> = {
    gray: "border-b border-gray-alpha-300 bg-gray-alpha-200 text-gray-1000",
    blue: "bg-[color-mix(in_srgb,theme(colors.blue.400)_45%,transparent)] text-blue-900",
    red: "bg-[color-mix(in_srgb,theme(colors.red.400)_45%,transparent)] text-red-900",
    amber: "bg-[color-mix(in_srgb,theme(colors.amber.400)_45%,transparent)] text-amber-900",
    green: "bg-[color-mix(in_srgb,theme(colors.green.400)_45%,transparent)] text-green-900",
    teal: "bg-[color-mix(in_srgb,theme(colors.teal.400)_45%,transparent)] text-teal-900",
    purple: "bg-[color-mix(in_srgb,theme(colors.purple.400)_45%,transparent)] text-purple-900",
    pink: "bg-[color-mix(in_srgb,theme(colors.pink.400)_45%,transparent)] text-pink-900",
    lime: "bg-[color-mix(in_srgb,theme(colors.lime.400)_45%,transparent)] text-lime-900",
    indigo: "bg-[color-mix(in_srgb,theme(colors.indigo.400)_45%,transparent)] text-indigo-900",
    fuchsia: "bg-[color-mix(in_srgb,theme(colors.fuchsia.400)_45%,transparent)] text-fuchsia-900",
    orange: "bg-[color-mix(in_srgb,theme(colors.orange.400)_45%,transparent)] text-orange-900"
  };
  // Tabs find their buttons by DOM id, so each prompt needs its own.
  const prompt_id = $props.id();

  let question_tabs = $derived(questions.map((_, index) => `${prompt_id}-question-${index}`));
  let review_tab = $derived(`${prompt_id}-review`);
  let active_tab = $state(findFirstOpenTab());
  // Seeded once from the questions they answer; a new set of questions is a new prompt.
  // The questions answered by picking an option or skipping rather than by typing, so a secret
  // question's answer reaches the answered record only when it holds nothing typed. Reactive, since
  // a pick can leave the answer's text as it was (Deny typed, then Deny picked).
  const answers_without_typing = new SvelteSet<number>();
  let answers: (string | null)[] = $state(createEmptyAnswers());
  let multi_values: string[][] = $state(createEmptyMultiValues());
  // One past a question's last option is its comment row.
  let highlights: number[] = $state(createDefaultHighlights());
  // Review's highlighted row; one past the last answer is Submit, where it starts.
  let review_highlight = $state(0);
  let root: HTMLDivElement | undefined = $state();
  // True while the promise onsubmit returned is pending, so a second press can't answer twice.
  let is_submitting = $state(false);
  let has_more_above = $state(false);
  let has_more_below = $state(false);
  // A secret question's value stays in the card: never in the bound drafts, the answers or Review.
  let secret_values: string[] = $state(createEmptySecrets());

  let is_multi_question = $derived(questions.length > 1);
  let active_index = $derived(question_tabs.indexOf(active_tab));
  // Folded on Review, the bar shows the last question, the one answered before it.
  let folded_index = $derived(active_index >= 0 ? active_index : questions.length - 1);
  let answered_count = $derived(
    questions.filter((_, index) => resolveAnswer(index) !== null).length
  );
  let question = $derived(active_index >= 0 ? questions[active_index] : null);
  let choices = $derived(question ? createChoices(question) : []);
  // Answered by picking, as a select or confirm is; a text question's options sit under its field.
  let is_picked_question = $derived(
    question !== null && !isTextQuestion(question) && choices.length > 0
  );
  let can_send = $derived(
    questions.every((candidate, index) => resolveAnswer(index) !== null || candidate.optional)
  );
  // A question answered by typing sends nothing until something is typed, so its button waits.
  let is_typed_answer_missing = $derived(
    question !== null &&
      isTextQuestion(question) &&
      !question.optional &&
      !readDraftText(active_index).trim()
  );

  // Esc dismisses only while no drawer or modal sits above the prompts; one that does takes it first.
  onMount(registerPromptEscapeOwner);

  // Folding takes away the field or button that held focus, so the card takes it and the keys that
  // unfold it still reach it.
  $effect.pre(() => {
    if (!optionsCollapsed) return;

    untrack(() => {
      if (!root?.contains(document.activeElement) || document.activeElement === root) return;

      tick().then(() => root?.focus({ preventScroll: true }));
    });
  });

  // A card mounted again starts where the bound records left it: on its first question not
  // answered, or on Review once every one is.
  function findFirstOpenTab() {
    const kept = untrack(() => ({ answered, picks, drafts, secrets }));

    const index = questions.findIndex(
      (candidate) =>
        !kept.answered?.[candidate.question] &&
        !kept.picks?.[candidate.question]?.length &&
        !kept.drafts?.[candidate.question]?.trim() &&
        !kept.secrets?.[candidate.question]
    );

    if (index < 0 && questions.length > 1) return `${prompt_id}-review`;

    return `${prompt_id}-question-${Math.max(index, 0)}`;
  }

  function createEmptyAnswers(): (string | null)[] {
    const kept = untrack(() => answered);

    return questions.map((candidate, index) => {
      const answer = kept?.[candidate.question] ?? null;

      // A kept answer was never typed: a typed secret never enters the record.
      if (answer !== null) answers_without_typing.add(index);

      return answer;
    });
  }

  function createEmptyMultiValues(): string[][] {
    const kept = untrack(() => picks);

    return questions.map((candidate) => [...(kept?.[candidate.question] ?? [])]);
  }

  function createEmptySecrets(): string[] {
    const kept = untrack(() => secrets);

    return questions.map((candidate) => kept?.[candidate.question] ?? "");
  }

  // Every change is reported by question text, as drafts are; only a changed record is written.
  function writeRecord<T>(current: Record<string, T> | undefined, next: Record<string, T>) {
    return JSON.stringify(current ?? {}) === JSON.stringify(next) ? current : next;
  }

  $effect(() => {
    const next: Record<string, string> = {};

    questions.forEach((candidate, index) => {
      const answer = answers[index];

      if (answer !== null && isRecordableAnswer(index)) next[candidate.question] = answer;
    });

    untrack(() => (answered = writeRecord(answered, next)));
  });

  $effect(() => {
    const next: Record<string, string[]> = {};

    questions.forEach((candidate, index) => {
      if (multi_values[index].length > 0) next[candidate.question] = [...multi_values[index]];
    });

    untrack(() => (picks = writeRecord(picks, next)));
  });

  $effect(() => {
    const next: Record<string, string> = {};

    questions.forEach((candidate, index) => {
      if (isSecretQuestion(index) && secret_values[index]) {
        next[candidate.question] = secret_values[index];
      }
    });

    untrack(() => (secrets = writeRecord(secrets, next)));
  });

  function isTextQuestion(candidate: Question) {
    return ["text", "textarea", "secret"].includes(candidate.inputType);
  }

  function isSecretQuestion(index: number) {
    return questions[index].inputType === "secret";
  }

  // A secret question's typed value stays out of the answered record; an option that answered it
  // (Deny) or a skip goes in, as any other answer does.
  function isRecordableAnswer(index: number) {
    return !isSecretQuestion(index) || answers_without_typing.has(index);
  }

  // Kept by question rather than position, so a host that binds drafts gets each back with its
  // question when the prompt is mounted again, such as when moving between cards.
  function readDraft(index: number) {
    if (isSecretQuestion(index)) return secret_values[index];

    return drafts?.[questions[index].question] ?? "";
  }

  // Replaced rather than changed in place, so a prompt nobody binds reacts too.
  function writeDraft(index: number, value: string) {
    if (isSecretQuestion(index)) secret_values[index] = value;
    else drafts = { ...drafts, [questions[index].question]: value };
  }

  // Whether a question's note is a rich textarea that takes files.
  function isRichNote(index: number) {
    return Boolean(onfiles) && !isSecretQuestion(index);
  }

  // What a note says as text: a rich note's markdown read as typed, its files by their names.
  function readDraftText(index: number) {
    const draft = readDraft(index);

    return isRichNote(index) ? readRichPlainText(parseRichMarkdown(draft)) : draft;
  }

  // The files a note holds, as the app describes them now.
  function readNoteFiles(index: number) {
    if (!isRichNote(index) || !describeFile) return [];

    const files: NoteFile[] = [];

    function collect(nodes: RichNode[]) {
      for (const node of nodes) {
        if (node.type === "link" && !isRichWebHref(node.href)) {
          const file = describeFile?.(node.href);

          if (file) files.push(file);
        } else if ("children" in node) {
          collect(node.children);
        }
      }
    }

    collect(parseRichMarkdown(readDraft(index)));

    return files;
  }

  // One rich note per question, for files dropped or pasted on the card around it.
  const note_editors: Record<number, { insertFiles: (files: File[]) => void } | undefined> = $state(
    {}
  );

  // A paste of files anywhere on the card, an option or a tab under the keys, goes into the shown
  // question's note where its caret was last; one in the note itself the note takes.
  function takeCardFiles(event: ClipboardEvent) {
    if (event.defaultPrevented || !onfiles) return;

    const editor = note_editors[active_index];
    const files = readPastedFiles(event);

    if (!editor || files.length === 0) return;

    event.preventDefault();
    editor.insertFiles(files);
  }

  // A question with options takes a comment too, sent under its pick or alone as its answer.
  function readComment(index: number) {
    return isTextQuestion(questions[index]) ? "" : readDraftText(index).trim();
  }

  // Each question starts on its recommended option, or its first that can be picked: a held-back
  // recommended option hands the start to it. A text question starts in its field, with none of its
  // options highlighted.
  function createDefaultHighlights() {
    return questions.map((candidate) => {
      if (isTextQuestion(candidate)) return -1;

      const candidate_choices = createChoices(candidate);
      const recommended = candidate_choices.findIndex(
        (choice) => choice.value === candidate.default && !choice.isDisabled
      );

      if (recommended >= 0) return recommended;

      return Math.max(
        0,
        candidate_choices.findIndex((choice) => !choice.isDisabled)
      );
    });
  }

  // The row a step of the arrows lands on, going round the options and the comment row one past
  // them, over every held-back option. With nothing to land on it stays where it was.
  function stepRow(
    candidate_choices: Choice[],
    { from, step, row_count }: { from: number; step: number; row_count: number }
  ) {
    let row = from;

    for (let tried = 0; tried < row_count; tried++) {
      row = (row + step + row_count) % row_count;

      if (!candidate_choices[row]?.isDisabled) return row;
    }

    return from;
  }

  // An option the host holds back while the highlight sits on it hands the highlight on to the next
  // one that can be picked, going round, as a held-back default does, so Enter never lands on it.
  $effect(() => {
    questions.forEach((candidate, index) => {
      const candidate_choices = createChoices(candidate);
      const highlight = highlights[index];

      if (!candidate_choices[highlight]?.isDisabled) return;

      for (let offset = 1; offset < candidate_choices.length; offset++) {
        const row = (highlight + offset) % candidate_choices.length;

        if (!candidate_choices[row].isDisabled) {
          highlights[index] = row;
          return;
        }
      }
    });
  });

  // The first or last option that can be picked, for Home, End and coming in from a field; -1 when
  // every one is held back.
  function findEdgeChoice(candidate_choices: Choice[], edge: "first" | "last") {
    if (edge === "first") return candidate_choices.findIndex((choice) => !choice.isDisabled);

    let row = candidate_choices.length - 1;

    while (row >= 0 && candidate_choices[row].isDisabled) row--;

    return row;
  }

  function createChoices(candidate: Question): Choice[] {
    if (candidate.inputType === "confirm") {
      return [
        {
          value: "yes",
          label: "Yes",
          description: "",
          key: "Y",
          numberKey: "1",
          isDisabled: false
        },
        { value: "no", label: "No", description: "", key: "N", numberKey: "2", isDisabled: false }
      ];
    }

    if (candidate.inputType !== "select" && !isTextQuestion(candidate)) return [];

    const options = (candidate.options ?? []).map((option) =>
      typeof option === "string" ? { label: option, description: "", isDisabled: false } : option
    );

    // Two options that answer yes and no, as "Yes, #2 first" and "No, keep the order" do.
    const is_yes_no =
      options.length === 2 && /^yes\b/i.test(options[0].label) && /^no\b/i.test(options[1].label);

    // A held-back option keeps its number, so the others never renumber as it comes and goes.
    return options.map(({ label, description = "", isDisabled = false }, index) => {
      const number_key = index < MAX_NUMBERED_CHOICES ? String(index + 1) : "";
      let key = number_key;

      if (is_yes_no) key = index === 0 ? "Y" : "N";

      return { value: label, label, description, key, numberKey: number_key, isDisabled };
    });
  }

  // The choice a typed key picks: the key it shows, or its number.
  function findKeyedChoice(choices: Choice[], typed: string) {
    return choices.findIndex(
      (choice) => typed !== "" && (choice.key === typed || choice.numberKey === typed)
    );
  }

  async function openTab(tab: string) {
    const is_taking_focus = !is_host_key;

    active_tab = tab;

    if (tab === review_tab) review_highlight = questions.length;

    await tick();

    const scroller = findActiveScroller();

    if (scroller) scroller.scrollTop = 0;

    revealHighlighted();

    if (!is_taking_focus) return;

    const input = findAnswerField(active_index);

    if (input) focusField(input, { preventScroll: false });
    else root?.focus({ preventScroll: true });
  }

  // Focuses a field where its caret was. A rich note that lost its selection (the card moved to
  // another question or card, or was mounted again) would take it at its start, so typing went in
  // front of what is there; its caret goes to its end instead. A plain field keeps its own.
  function focusField(field: HTMLElement, options: FocusOptions = { preventScroll: true }) {
    const selection = window.getSelection();
    const is_selection_inside =
      selection !== null &&
      selection.rangeCount > 0 &&
      field.contains(selection.getRangeAt(0).startContainer);

    field.focus(options);

    if (!field.isContentEditable || is_selection_inside || !selection) return;

    const end = document.createRange();

    end.selectNodeContents(field);
    end.collapse(false);
    selection.removeAllRanges();
    selection.addRange(end);
    field.scrollTop = field.scrollHeight;
  }

  // A text question's own field; a comment field is reached from the options instead, and a field
  // in the question's HTML is not its answer.
  function findAnswerField(index: number) {
    const field = root?.querySelector(
      `[data-question-panel="${index}"] :is(input, textarea, [contenteditable='true']):not([data-question-comment] *, [data-question-content] *)`
    );

    return field instanceof HTMLElement ? field : null;
  }

  function focusComment() {
    const is_taking_focus = !is_host_key;

    optionsCollapsed = false;
    highlights[active_index] = choices.length;

    tick().then(() => {
      revealHighlighted();

      if (!is_taking_focus) return;

      const field = root?.querySelector(
        `[data-question-comment="${active_index}"] :is(textarea, [contenteditable='true'])`
      );

      if (field instanceof HTMLElement) focusField(field);
    });
  }

  // A comment starts one line tall and grows with its text up to its max height, then scrolls.
  function fitCommentHeight(node: HTMLElement) {
    const field = node.querySelector("textarea");

    if (!field) return;

    function fit() {
      if (!field) return;

      field.style.height = "auto";
      field.style.height = `${field.scrollHeight}px`;
    }

    fit();

    return on(field, "input", fit);
  }

  // Where the caret sits in a rich note: what comes before it and after it in the text.
  function readEditableCaret(field: HTMLElement) {
    const selection = window.getSelection();

    if (!selection?.rangeCount) {
      return { is_collapsed: false, is_at_start: false, is_at_end: false };
    }

    const range = selection.getRangeAt(0);
    const before = document.createRange();
    const after = document.createRange();

    before.selectNodeContents(field);
    before.setEnd(range.startContainer, range.startOffset);
    after.selectNodeContents(field);
    after.setStart(range.endContainer, range.endOffset);

    return {
      is_collapsed: range.collapsed,
      is_at_start:
        before.toString() === "" && !before.cloneContents().querySelector("[data-rich-chip]"),
      is_at_end: after.toString() === "" && !after.cloneContents().querySelector("[data-rich-chip]")
    };
  }

  function isCaretCollapsed(field: HTMLElement) {
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      return field.selectionStart === field.selectionEnd;
    }

    return readEditableCaret(field).is_collapsed;
  }

  // A bare caret at a text field's start or end. Pressed outside a text field, a key moves no caret,
  // so it is free to act on the prompt.
  function isCaretAtEdge(target: EventTarget | null, edge: "start" | "end") {
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      if (target.selectionStart !== target.selectionEnd) return false;

      return edge === "start"
        ? target.selectionStart === 0
        : target.selectionEnd === target.value.length;
    }

    if (!(target instanceof HTMLElement && target.isContentEditable)) return true;

    const caret = readEditableCaret(target);

    return caret.is_collapsed && (edge === "start" ? caret.is_at_start : caret.is_at_end);
  }

  // Lines as drawn, so a comment that wraps counts each of them.
  function countDrawnLines(field: HTMLElement) {
    const style = getComputedStyle(field);
    const line_height = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize);
    const padding = Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom);

    return Math.round((field.scrollHeight - padding) / line_height);
  }

  // In a comment of several lines, Up and Down move the caret through them as in any text box and
  // leave for the options only from its very start or end (the browser takes the caret there from
  // the first or last line). A one-line comment has no line to move to, so they leave from anywhere
  // in it. With Shift, which changes a selection, or ⌘, ⌥ or ⌃, which move the caret on a Mac, they
  // stay in the field. Up leaves for the last option and Down for the first, so the arrows cycle
  // through the options and the comment both ways.
  function isLeavingComment(event: KeyboardEvent) {
    const field = event.target;
    const is_text_field =
      field instanceof HTMLTextAreaElement ||
      (field instanceof HTMLElement && field.isContentEditable);

    if (event.shiftKey || event.metaKey || event.altKey || event.ctrlKey) return false;
    if (!is_text_field) return true;
    if (countDrawnLines(field) <= 1) return isCaretCollapsed(field);

    return isCaretAtEdge(field, event.key === "ArrowUp" ? "start" : "end");
  }

  // A host may cancel the wheel around the card (the App's chat footer does, to keep the page still),
  // so a part of the card with more to scroll that way keeps its wheel to itself. One with nothing
  // left lets it go on to the chat or the page.
  function keepWheelForScrollers(event: WheelEvent) {
    if (!(event.target instanceof Element) || event.deltaY === 0) return;

    for (
      let node: Element | null = event.target;
      node && node !== root;
      node = node.parentElement
    ) {
      if (canScrollToward(node, event.deltaY)) {
        event.stopPropagation();
        return;
      }
    }
  }

  function canScrollToward(node: Element, delta_y: number) {
    if (node.scrollHeight <= node.clientHeight + 1) return false;
    if (!/auto|scroll/.test(getComputedStyle(node).overflowY)) return false;
    if (delta_y < 0) return node.scrollTop > 0;

    return node.scrollTop + node.clientHeight < node.scrollHeight - 1;
  }

  function findActiveScroller() {
    const key = active_index >= 0 ? String(active_index) : "review";
    const scroller = root?.querySelector(`[data-question-scroller="${key}"]`);

    return scroller instanceof HTMLElement ? scroller : null;
  }

  function readEdgeFadePx() {
    return EDGE_FADE_REM * parseFloat(getComputedStyle(document.documentElement).fontSize);
  }

  // Brings the highlighted row into view in every list around it that scrolls, short of the page:
  // the card's own body, and a host's list the card sits in (options beside a page, a stack of
  // cards). The row comes clear of the edge it scrolls toward by the fade's width, so it never reads
  // as half gone.
  function revealHighlighted() {
    const card_scroller = findActiveScroller();
    const row = card_scroller ? findHighlightedRow(card_scroller) : null;

    if (card_scroller && row) {
      revealRow(row, card_scroller);

      for (
        let scroller = findScrollingList(card_scroller);
        scroller;
        scroller = findScrollingList(scroller)
      ) {
        revealRow(row, scroller);
      }
    }

    measureOverflow();
  }

  function findHighlightedRow(card_scroller: HTMLElement) {
    const row = card_scroller.querySelector(
      active_index >= 0
        ? `[data-question-choice="${highlights[active_index]}"]`
        : `[data-review-row="${review_highlight}"]`
    );

    return row instanceof HTMLElement ? row : null;
  }

  function revealRow(row: HTMLElement, scroller: HTMLElement) {
    const fade_px = readEdgeFadePx();
    const top =
      row.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;

    const bottom = top + row.offsetHeight;

    if (top < scroller.scrollTop + fade_px) scroller.scrollTop = top - fade_px;
    else if (bottom > scroller.scrollTop + scroller.clientHeight - fade_px) {
      scroller.scrollTop = bottom - scroller.clientHeight + fade_px;
    }
  }

  // The nearest element around a node with more to scroll, short of the page itself.
  function findScrollingList(node: HTMLElement) {
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      if (parent === document.body || parent === document.scrollingElement) return null;

      const is_scrolling = /auto|scroll/.test(getComputedStyle(parent).overflowY);

      if (is_scrolling && parent.scrollHeight > parent.clientHeight + 1) return parent;
    }

    return null;
  }

  // The fade follows the list as it changes size, and as what is in it does (a note growing, the
  // card made shorter), not only as it scrolls.
  function observeOverflow(scroller: HTMLElement) {
    const resize_observer = new ResizeObserver(() => measureOverflow());

    function observeContent() {
      resize_observer.disconnect();
      resize_observer.observe(scroller);

      for (const child of Array.from(scroller.children)) resize_observer.observe(child);
    }

    observeContent();

    const content_observer = new MutationObserver(observeContent);

    content_observer.observe(scroller, { childList: true });

    return () => {
      content_observer.disconnect();
      resize_observer.disconnect();
    };
  }

  function measureOverflow() {
    const scroller = findActiveScroller();

    if (!scroller) return;

    has_more_above = scroller.scrollTop > 1;
    has_more_below = scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1;
  }

  // Fades whichever edge of the body has more to scroll to.
  function createEdgeFade(is_faded_top: boolean, is_faded_bottom: boolean) {
    if (!is_faded_top && !is_faded_bottom) return undefined;

    const top = is_faded_top ? "transparent" : "black";
    const bottom = is_faded_bottom ? "transparent" : "black";

    return `linear-gradient(to bottom, ${top}, black ${EDGE_FADE_REM}rem, black calc(100% - ${EDGE_FADE_REM}rem), ${bottom})`;
  }

  // Only ever forward: the next unanswered question after this one, else Review, which shows what
  // is still missing.
  function advance() {
    if (!is_multi_question) {
      submit();
      return;
    }

    const next = questions.findIndex(
      (_, index) => index > active_index && resolveAnswer(index) === null
    );

    if (next >= 0) openTab(question_tabs[next]);
    else openTab(review_tab);
  }

  // What a question would send now: its pick with the comment on a line under it, or the comment
  // alone when nothing was picked.
  function resolveAnswer(index: number) {
    const pick = resolvePick(index);
    const comment = readComment(index);

    if (!comment) return pick;
    if (pick === null || pick === "(skipped)") return comment;

    return `${pick}\nComment: ${comment}`;
  }

  // Typed text and ticked options count as soon as they are there, so leaving a question by tab or
  // arrow keeps them.
  function resolvePick(index: number) {
    const candidate = questions[index];

    if (isTextQuestion(candidate)) {
      const text = readDraftText(index).trim();

      if (text) return text;
    } else if (candidate.multiSelect && multi_values[index].length > 0) {
      return multi_values[index].join(", ");
    }

    return answers[index];
  }

  function choose(value: string) {
    // A text question's option answers instead of what was typed, so that is never sent with it.
    if (question && isTextQuestion(question)) writeDraft(active_index, "");

    answers_without_typing.add(active_index);
    answers[active_index] = value;
    advance();
  }

  function toggle(value: string) {
    const values = multi_values[active_index];

    multi_values[active_index] = values.includes(value)
      ? values.filter((candidate) => candidate !== value)
      : [...values, value];
  }

  function commitCurrent() {
    if (!question) return;
    if (question.inputType === "select" && question.multiSelect) {
      const values = multi_values[active_index];

      answers[active_index] = values.length > 0 ? values.join(", ") : "(skipped)";
    } else if (isTextQuestion(question)) {
      const text = readDraftText(active_index).trim();

      if (!text && !question.optional) return;

      if (text) answers_without_typing.delete(active_index);
      else answers_without_typing.add(active_index);

      answers[active_index] = text || "(skipped)";
    } else {
      const choice = choices[highlights[active_index]];

      if (!choice || choice.isDisabled) return;

      answers[active_index] = choice.value;
    }

    advance();
  }

  // Enter in a comment sends it under the option picked before it, or alone. The highlight is never
  // a pick here: a pointer resting on an option moves it without a click.
  function commitComment() {
    if (question?.multiSelect) commitCurrent();
    else if (readComment(active_index)) advance();
  }

  async function submit() {
    if (is_submitting) return;

    const secrets: Record<string, string> = {};

    for (const [index, candidate] of questions.entries()) {
      const value = isSecretQuestion(index) ? secret_values[index].trim() : "";

      if (value) secrets[candidate.question] = value;
    }

    // One question per paragraph, its answer on the line under it; a secret only says it was given.
    const formatted = questions
      .map((q, i) => {
        const answer = secrets[q.question] ? SECRET_ANSWER : resolveAnswer(i);

        return `Q${i + 1}: ${q.question}\nA${i + 1}: ${answer || "(skipped)"}`;
      })
      .join("\n\n");

    const files: Record<string, NoteFile[]> = {};

    for (const [index, candidate] of questions.entries()) {
      const held = readNoteFiles(index);

      if (held.length > 0) files[candidate.question] = held;
    }

    markSend();

    is_submitting = true;

    try {
      await onsubmit(formatted, secrets, files);
    } finally {
      is_submitting = false;
    }
  }

  // Reports whether there was a tab to move to.
  function moveTab(step: number) {
    const tabs = is_multi_question ? [...question_tabs, review_tab] : question_tabs;
    const next = tabs[tabs.indexOf(active_tab) + step];

    if (!next) return false;

    openTab(next);
    return true;
  }

  function handleTextOptionKey(event: KeyboardEvent) {
    const highlight = highlights[active_index];

    // Down stops at the last option and Up from the first goes back to the field, both over
    // held-back options.
    if (event.key === "ArrowDown") {
      const next = choices.findIndex((choice, row) => row > highlight && !choice.isDisabled);

      if (next >= 0) highlights[active_index] = next;

      tick().then(revealHighlighted);
      return true;
    }

    if (event.key === "ArrowUp") {
      let previous = highlight - 1;

      while (previous >= 0 && choices[previous].isDisabled) previous--;

      if (previous < 0) {
        highlights[active_index] = -1;

        const field = findAnswerField(active_index);

        if (!is_host_key && field) focusField(field);
      } else {
        highlights[active_index] = previous;
        tick().then(revealHighlighted);
      }

      return true;
    }

    const keyed = findKeyedChoice(choices, event.key.toUpperCase());

    // A held-back option's key answers nothing, and goes no further.
    if (keyed >= 0) {
      if (choices[keyed].isDisabled) return true;

      highlights[active_index] = keyed;
      choose(choices[keyed].value);
      return true;
    }

    // Enter or the option's number picks; Space on an option answers nothing.
    if (event.key === " " && choices[highlight]) return true;

    if (event.key === "Enter" && choices[highlight]) {
      if (!choices[highlight].isDisabled) choose(choices[highlight].value);

      return true;
    }

    // With no option highlighted, Enter sends what was typed, as it does from the field.
    if (event.key === "Enter") {
      commitCurrent();
      return true;
    }

    return false;
  }

  // While a key the host passed in is handled: the card moves what the key moves on it, and leaves
  // focus where the host has it, in a question's field or the comment as anywhere else.
  let is_host_key = false;

  function handleKeyDown(event: KeyboardEvent) {
    if (event.defaultPrevented || isComposingKey(event)) return;
    if (handleKey(event)) {
      // Keeps single-key page shortcuts from also acting on a key the prompt used.
      event.preventDefault();
      event.stopPropagation();
    }
  }

  /**
   * Takes a key the host routes to the card from wherever focus is, such as Escape or an arrow
   * while a field beside it has focus, as a key pressed on the card itself. A key it uses goes no
   * further, as one pressed in it, and focus stays where the host had it; true when it used the
   * key.
   */
  export function pressKey(event: KeyboardEvent) {
    if (event.defaultPrevented || isComposingKey(event)) return false;

    // A copy that was never dispatched has no target, so it reads as pressed on the card, outside
    // any of its fields.
    const pressed = new KeyboardEvent("keydown", {
      key: event.key,
      code: event.code,
      location: event.location,
      repeat: event.repeat,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      cancelable: true
    });

    is_host_key = true;

    try {
      if (!handleKey(pressed)) return false;
    } finally {
      is_host_key = false;
    }

    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  // A question's details take focus as they open, so the keys read them (the arrows and Page keys
  // scroll a long one) instead of answering the card behind; Esc puts focus back on the (i).
  function openDetail(button: HTMLElement, detail_id: string) {
    toggleDropdown(detail_id);

    if (app.dropdownId !== detail_id) return;

    tick().then(() => {
      button
        .closest(".tg-dropdown-wrapper")
        ?.querySelector<HTMLElement>("[data-question-detail-panel]")
        ?.focus({ preventScroll: true });
    });
  }

  // Enter and Space on a control someone tabbed to do what that control does, not pick the
  // highlighted option: a link anywhere in the card, Submit or Next, and a button, field or details
  // toggle in a question's own HTML or the media. The options, tabs and rows are the card's own and
  // take no tab stop, so the card answers for them.
  function isPressingOwnControl(target: EventTarget | null) {
    if (!(target instanceof HTMLElement) || target === root) return false;
    if (target.closest("a[href], [data-question-actions]")) return true;
    if (!target.closest("[data-question-content], [data-question-media]")) return false;

    return target.isContentEditable || target.matches(CONTENT_CONTROL_SELECTOR);
  }

  // A part of a question's own HTML or the media that scrolls, which Tab can focus as it can any
  // scroller with nothing focusable in it, such as the page a mockup shows. Its keys are its own, as
  // a page's are: Space, the arrows and the Page keys scroll it, and Enter picks nothing.
  function isFocusedOwnScroller(target: EventTarget | null) {
    if (!(target instanceof HTMLElement) || target === root) return false;
    if (!target.closest("[data-question-content], [data-question-media]")) return false;

    const style = getComputedStyle(target);

    return (
      (/auto|scroll/.test(style.overflowY) && target.scrollHeight > target.clientHeight + 1) ||
      (/auto|scroll/.test(style.overflowX) && target.scrollWidth > target.clientWidth + 1)
    );
  }

  // A popover the card opened, such as a question's details: open, it holds the card's keys wherever
  // focus is in the card, so a number pressed on the (i) beside the details answers nothing.
  function isPopoverOpenInCard() {
    const open_wrapper = app.dropdownId ? document.getElementById(app.dropdownId) : null;

    return Boolean(open_wrapper && root?.contains(open_wrapper));
  }

  function handleKey(event: KeyboardEvent) {
    if (is_submitting) return false;
    // Keys pressed in a popover inside the card (a question's details, a comment's opened paste)
    // are the popover's; the card behind it takes none, ⌘↵ included.
    if (event.target instanceof Element && event.target.closest("[data-tg-popover-surface]")) {
      return false;
    }

    if (isPopoverOpenInCard()) return false;

    const is_typing =
      event.target instanceof Element &&
      event.target.closest("input, textarea, [contenteditable='true']") !== null;

    if (event.key === "Escape") {
      if (!claimOverlayEscape(event, prompts_escape_owner)) return false;

      ondismiss?.(questions);
      return true;
    }

    if ((event.key === "Enter" || event.key === " ") && isPressingOwnControl(event.target)) {
      return false;
    }

    if (OWN_SCROLLER_KEYS.includes(event.key) && isFocusedOwnScroller(event.target)) return false;

    // Folded, a key that would act on something nobody can see unfolds the card first, and Tab
    // leaves it; a number still picks, since it names its option.
    if (optionsCollapsed && ["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      optionsCollapsed = false;
      return true;
    }

    // Tab and Shift+Tab step through the questions like fields of a form. Past Review, or before the
    // first question, they leave the prompt as usual, so the keyboard is never trapped in it.
    if (is_multi_question && !optionsCollapsed && event.key === "Tab") {
      return moveTab(event.shiftKey ? -1 : 1);
    }

    // In a text field the arrows move the caret, so they switch questions only from the field's edge:
    // left from its start, right from its end.
    if (
      is_multi_question &&
      !optionsCollapsed &&
      (event.key === "ArrowLeft" || event.key === "ArrowRight") &&
      isCaretAtEdge(event.target, event.key === "ArrowLeft" ? "start" : "end")
    ) {
      moveTab(event.key === "ArrowLeft" ? -1 : 1);
      return true;
    }

    if (active_tab === review_tab) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const step = event.key === "ArrowDown" ? 1 : -1;
        const row_count = questions.length + 1;

        review_highlight = (review_highlight + step + row_count) % row_count;
        tick().then(revealHighlighted);
        return true;
      }

      if (event.key !== "Enter") return false;
      if (review_highlight < questions.length) openTab(question_tabs[review_highlight]);
      else if (can_send) submit();

      return true;
    }

    if (!question) return false;

    // Home and End light the first and last option that can be picked, brought clear of the fade,
    // as the arrows bring each one; in a field they move the caret.
    if (
      !is_typing &&
      !optionsCollapsed &&
      (event.key === "Home" || event.key === "End") &&
      choices.length > 0
    ) {
      const edge = findEdgeChoice(choices, event.key === "Home" ? "first" : "last");

      if (edge >= 0) highlights[active_index] = edge;

      tick().then(revealHighlighted);
      return true;
    }

    const is_in_comment =
      event.target instanceof Element && event.target.closest("[data-question-comment]") !== null;

    if (
      is_in_comment &&
      (event.key === "ArrowUp" || event.key === "ArrowDown") &&
      isLeavingComment(event)
    ) {
      highlights[active_index] = stepRow(choices, {
        from: choices.length,
        step: event.key === "ArrowUp" ? -1 : 1,
        row_count: choices.length + 1
      });

      root?.focus({ preventScroll: true });
      tick().then(revealHighlighted);
      return true;
    }

    // A text question's options sit under its field. In the field a number types; down from its
    // end moves into the options, where the keys pick as on any option, and up from the first
    // goes back.
    if (isTextQuestion(question) && choices.length > 0) {
      if (!is_typing) return handleTextOptionKey(event);

      const first = findEdgeChoice(choices, "first");

      if (event.key === "ArrowDown" && isCaretAtEdge(event.target, "end") && first >= 0) {
        highlights[active_index] = first;
        root?.focus({ preventScroll: true });
        tick().then(revealHighlighted);
        return true;
      }
    }

    if (is_typing || isTextQuestion(question)) {
      // Shift+Enter adds a line in a field that takes several: a comment or a textarea question.
      const is_new_line = event.shiftKey && (is_in_comment || question.inputType === "textarea");

      if (event.key !== "Enter" || is_new_line) return false;

      if (is_in_comment) commitComment();
      else commitCurrent();

      return true;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const step = event.key === "ArrowDown" ? 1 : -1;
      const row_count = choices.length + 1;

      highlights[active_index] = stepRow(choices, {
        from: highlights[active_index],
        step,
        row_count
      });

      // A key the host passed in leaves focus where the host has it, so the comment row, reached to
      // type in, is passed over: the arrows go round the options alone.
      if (is_host_key && highlights[active_index] === choices.length) {
        highlights[active_index] = stepRow(choices, {
          from: highlights[active_index],
          step,
          row_count
        });
      }

      if (highlights[active_index] === choices.length) focusComment();
      else tick().then(revealHighlighted);

      return true;
    }

    const typed = event.key.toUpperCase();
    const keyed = findKeyedChoice(choices, typed);

    // A held-back option's key answers nothing and moves nothing, and goes no further.
    if (keyed >= 0 && choices[keyed].isDisabled) return true;

    if (keyed >= 0) {
      highlights[active_index] = keyed;

      // A pick moves on to the next question, which reveals its own; a toggle stays on this one.
      if (question.multiSelect) {
        toggle(choices[keyed].value);
        tick().then(revealHighlighted);
      } else {
        choose(choices[keyed].value);
      }

      return true;
    }

    if (typed === "C" && !event.metaKey && !event.ctrlKey && !event.altKey) {
      focusComment();
      return true;
    }

    if (
      (event.key === "Enter" || event.key === " ") &&
      highlights[active_index] === choices.length
    ) {
      focusComment();
      return true;
    }

    if (event.key === " " && question.multiSelect) {
      const highlighted = choices[highlights[active_index]];

      if (highlighted && !highlighted.isDisabled) toggle(highlighted.value);

      return true;
    }

    // A single choice answers with Enter or its number. Space, which ticks a multi-select's option,
    // answers nothing here.
    if (event.key === " ") return true;

    if (event.key === "Enter") {
      commitCurrent();
      return true;
    }

    return false;
  }

  function displayAnswer(index: number) {
    const candidate = questions[index];

    // A secret only says it was given; an option picked instead shows like any other answer.
    if (isSecretQuestion(index) && secret_values[index].trim()) return "Entered";

    const pick = resolvePick(index);
    const comment = readComment(index);
    let label = pick;

    if (pick !== null && candidate.inputType === "confirm") {
      label = createChoices(candidate).find((choice) => choice.value === pick)?.label ?? pick;
    }

    if (label === null || label === "(skipped)") return comment || label || "Not answered yet";

    return comment ? `${label} · ${comment}` : label;
  }

  // A row that appears under a resting pointer gets a hover event without the pointer moving; only
  // a real move takes the highlight, so Enter keeps its target, Submit or the recommended option.
  function isPointerMoving(event: PointerEvent) {
    return event.movementX !== 0 || event.movementY !== 0;
  }

  // As in a menu, a row the pointer moves onto takes the keys as well as the highlight, so the
  // arrows go on from that row. Never from someone typing, here in a field or anywhere else, nor
  // from an open popover holding them, such as a composer's opened paste on its Copy.
  function takeKeysFromPointer() {
    const active = document.activeElement;
    const is_typing =
      active instanceof HTMLElement &&
      active.matches("input, textarea, select, [contenteditable='true']");

    const is_in_popover =
      active instanceof Element && active.closest("[data-tg-popover-surface]") !== null;

    if (!root || is_typing || is_in_popover || root.contains(active)) return;

    root.focus({ preventScroll: true });
  }

  // With isFocused, takes focus when it appears, into the first question's field when it starts
  // with one, unless the member is typing somewhere else on the page. Checked after the render,
  // once the composer this prompt replaces is gone.
  function focusOnMount(node: HTMLDivElement) {
    tick().then(() => {
      // Only the card's own body: a card that appears never scrolls its host.
      const card_scroller = findActiveScroller();
      const row = card_scroller ? findHighlightedRow(card_scroller) : null;

      if (card_scroller && row) revealRow(row, card_scroller);

      measureOverflow();

      if (!isFocused) return;

      const active = document.activeElement;
      const is_typing_elsewhere =
        active instanceof HTMLElement &&
        !node.contains(active) &&
        active.matches("input, textarea, select, [contenteditable='true']");

      if (is_typing_elsewhere) return;

      const field = findAnswerField(active_index);

      if (field) focusField(field);
      else node.focus({ preventScroll: true });
    });
  }
</script>

{#snippet questionText(candidate: Question, text_class: string)}
  {#if customQuestionText}
    <div class={text_class} data-question-content>{@render customQuestionText(candidate)}</div>
  {:else if candidate.questionHtml}
    <div
      class={merge("prose prose-sm [&>:first-child]:mt-0 [&>:last-child]:mb-0", text_class)}
      data-question-content
    >
      {@html candidate.questionHtml}
    </div>
  {:else}
    <p class={text_class}>{candidate.question}</p>
  {/if}
{/snippet}

<!-- The question's detail behind an info button after it, so the card stays as short as its question.
     A tab stop of the question's own content: Enter and Space open it rather than pick. -->
{#snippet questionDetail(candidate: Question, index: number)}
  {@const detail_id = `${prompt_id}-detail-${index}`}
  <span class="flex shrink-0" data-question-content data-question-detail={index}>
    <DropdownWrapper id={detail_id}>
      <button
        type="button"
        aria-label="About this question"
        aria-haspopup="dialog"
        aria-expanded={app.dropdownId === detail_id}
        class="tg-touch-question-detail tg-pressable mt-0.5 rounded-sm p-0.5 text-gray-900 hover:bg-hover hover:text-gray-1000"
        onclick={(event) => openDetail(event.currentTarget, detail_id)}
      >
        <Info class="h-4 w-4" />
      </button>
      <!-- The text's own cap, not the popover's width, so the popover still fits a phone's screen. -->
      <DropdownPopover
        role="dialog"
        aria-label="About this question"
        verticalAlign="bottom"
        class="cursor-auto p-3"
        data-question-detail-panel
      >
        {#if candidate.detailHtml}
          <div
            class="prose prose-sm max-w-72 text-sm leading-5 text-gray-900 [&_p]:my-2 [&>:first-child]:mt-0 [&>:last-child]:mb-0"
          >
            {@html candidate.detailHtml}
          </div>
        {:else}
          <!-- Kept on one line, as any space around the text would show. -->
          <!-- prettier-ignore -->
          <p class="max-w-72 whitespace-pre-wrap text-sm leading-5 text-gray-900">{candidate.detail}</p>
        {/if}
      </DropdownPopover>
    </DropdownWrapper>
  </span>
{/snippet}

{#snippet recommendedTag(tag_class = "")}
  <span
    class={merge(
      "inline-block shrink-0 rounded-sm px-1.5 align-[1px] text-xs leading-[18px] font-medium whitespace-nowrap ring-1 ring-inset",
      CHIP_COLORS.green,
      tag_class
    )}
  >
    Recommended
  </span>
{/snippet}

{#snippet choiceList(candidate: Question, index: number, candidate_choices: Choice[])}
  <div
    role={candidate.multiSelect ? "group" : "radiogroup"}
    aria-label={candidate.question}
    class="-mx-2 flex flex-col gap-0.5"
  >
    {#each candidate_choices as choice, choice_index (choice_index)}
      {@const is_chosen = candidate.multiSelect
        ? multi_values[index].includes(choice.value)
        : answers[index] === choice.value}
      {@const is_recommended = choice.value === candidate.default}
      <!-- Held back, an option is drawn as Kit draws a disabled control and stays in the group, where
        a screen reader reads it as unavailable; the pointer lights nothing on it. -->
      <button
        type="button"
        role={candidate.multiSelect ? "checkbox" : "radio"}
        aria-checked={is_chosen}
        aria-disabled={choice.isDisabled ? "true" : undefined}
        tabindex={-1}
        disabled={is_submitting}
        data-question-choice={choice_index}
        class={merge(
          "tg-touch-row tg-touch-question-choice flex w-full items-start gap-3 rounded-md px-2 py-2 text-left text-sm transition-colors",
          highlights[index] === choice_index ? "bg-hover" : "",
          choice.isDisabled ? "cursor-not-allowed opacity-50" : ""
        )}
        onpointermove={(event) => {
          if (!isPointerMoving(event) || choice.isDisabled) return;

          highlights[index] = choice_index;
          takeKeysFromPointer();
        }}
        onclick={() => {
          if (choice.isDisabled) return;

          highlights[index] = choice_index;

          if (candidate.multiSelect) toggle(choice.value);
          else choose(choice.value);
        }}
      >
        {#if choice.key}
          <KBD keys={choice.key} size="small" hideOnTouch={false} class="shrink-0" />
        {:else}
          <span class="w-5 shrink-0" aria-hidden="true"></span>
        {/if}
        <span class="min-w-0 flex-1 leading-5">
          <span class="font-medium text-gray-1000"
            >{#if optionLabel}{@render optionLabel(
                choice.label,
                candidate
              )}{:else}{choice.label}{/if}</span
          >
          {#if is_recommended}{@render recommendedTag("ml-1.5")}{/if}
          {#if choice.description}
            <span class="mt-0.5 block text-gray-900"
              >{#if optionDescription}{@render optionDescription(
                  choice.description,
                  candidate
                )}{:else}{choice.description}{/if}</span
            >
          {/if}
        </span>
        <span
          class={merge(
            "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border",
            candidate.multiSelect ? "rounded-sm" : "rounded-full",
            is_chosen ? "border-primary bg-primary text-white" : "border-gray-500"
          )}
          aria-hidden="true"
        >
          {#if is_chosen}<Check class="h-3 w-3" />{/if}
        </span>
      </button>
    {/each}
  </div>
{/snippet}

<!-- Facts about the answer, each on its own line, such as where a secret is kept. -->
{#snippet questionCaption(candidate: Question)}
  {#if candidate.caption}
    <div class="mt-2 flex flex-col gap-0.5 text-xs leading-5 text-gray-900" data-question-caption>
      {#each Array.isArray(candidate.caption) ? candidate.caption : [candidate.caption] as line, line_index (line_index)}
        <p>{line}</p>
      {/each}
    </div>
  {/if}
{/snippet}

<!-- Off, a hint dims with the button whose key it names, as that button does. -->
{#snippet keyHint(keys: string[], label: string, is_off = false)}
  <span
    class={merge("inline-flex items-center gap-1 transition-opacity", is_off ? "opacity-50" : "")}
  >
    {#each keys as key (key)}<KBD keys={key} size="small" />{/each}
    <span>{label}</span>
  </span>
{/snippet}

<!-- The card takes focus and answers the keys itself, so options need no tab stops of their own. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  bind:this={root}
  {@attach focusOnMount}
  tabindex="-1"
  role="group"
  aria-label={header
    ? `${header.label}: ${header.detail ?? questions[0]?.question ?? ""}`
    : "Questions from the assistant"}
  data-tg-inline-question-prompt
  data-chat-box
  class={merge(
    "relative flex flex-col overflow-hidden rounded-lg border border-gray-300 bg-background-100 shadow-xs outline-hidden",
    media ? "min-h-0" : "",
    classes
  )}
  onkeydown={handleKeyDown}
  onpaste={takeCardFiles}
  onwheel={keepWheelForScrollers}
>
  <!-- Files dragged over the card cover it with its own overlay and go into the shown question's
       note where its caret was left, whatever sits under the pointer. -->
  <DropZone
    class="contents"
    label="Drop to add to your answer"
    isDisabled={!onfiles || !note_editors[active_index]}
    onfiles={(files) => note_editors[active_index]?.insertFiles(files)}
  >
    {#if header}
      {@const HeaderIcon = header.icon}
      <!-- Drawn from the first frame, so nothing moves when the card appears, and kept folded or not. -->
      <div
        class={merge(
          "flex min-h-9 shrink-0 items-center gap-2 px-4 py-2 text-xs",
          HEADER_COLORS[header.color ?? "gray"]
        )}
        data-question-header
      >
        {#if HeaderIcon}
          <span class="flex shrink-0" aria-hidden="true"><HeaderIcon class="h-3.5 w-3.5" /></span>
        {/if}
        <span class="shrink-0 font-semibold">{header.label}</span>
        {#if header.detail}
          <span class="min-w-0 truncate text-gray-1000">{header.detail}</span>
        {/if}
      </div>
    {/if}

    {#if media}
      <!-- The media takes the room the card is given and gives it up first; the question keeps its
    height. -->
      <div
        class="min-h-0 flex-1 overflow-hidden border-b border-gray-alpha-200"
        data-question-media
      >
        {@render media()}
      </div>
    {/if}

    {#if optionsCollapsed}
      <!-- Folded, the card is its header and this one bar, the question on a single line. -->
      <div class="flex shrink-0 items-start gap-3 px-4 py-3" data-question-bar>
        <div class="min-w-0 flex-1">
          {#if questions[folded_index]?.detail || questions[folded_index]?.detailHtml}
            <!-- The question truncates before its info button, which stays in view. -->
            <div class="flex min-w-0 items-start gap-1">
              <div class="min-w-0">
                {@render questionText(questions[folded_index], FOLDED_QUESTION_TEXT_CLASS)}
              </div>
              {@render questionDetail(questions[folded_index], folded_index)}
            </div>
          {:else}
            {@render questionText(questions[folded_index], FOLDED_QUESTION_TEXT_CLASS)}
          {/if}
          {#if is_multi_question}
            <p class="text-xs leading-5 text-gray-900" data-question-answer>
              {answered_count} of {questions.length} answered
            </p>
          {:else if resolveAnswer(0) !== null}
            <p
              class="flex min-w-0 items-center gap-1 text-xs leading-5 text-gray-900"
              data-question-answer
            >
              <Check class="h-3 w-3 shrink-0 text-green-800" aria-hidden="true" />
              <TitleTooltip text={displayAnswer(0)} showWhenTruncated>
                {#snippet children(tooltip)}
                  <span class="truncate" {@attach tooltip}>{displayAnswer(0)}</span>
                {/snippet}
              </TitleTooltip>
            </p>
          {/if}
        </div>
        <TitleTooltip text="Show options">
          {#snippet children(tooltip)}
            <button
              type="button"
              tabindex={-1}
              aria-expanded={false}
              aria-label="Show options"
              class="tg-touch-question-fold tg-pressable -mr-1 shrink-0 rounded-sm p-1 text-gray-900 hover:bg-hover hover:text-gray-1000"
              onclick={() => (optionsCollapsed = false)}
              {@attach tooltip}
            >
              <ChevronDown class="h-4 w-4 rotate-180" />
            </button>
          {/snippet}
        </TitleTooltip>
      </div>
    {:else}
      <div class={merge("flex min-h-0 flex-col", media ? "shrink-0" : "")} in:motionSlide>
        {#if is_multi_question}
          <TabsWrapper
            ariaLabel="Questions"
            bind:activeId={active_tab}
            theme="tabs"
            size="medium"
            class="shrink-0 border-gray-alpha-200 px-1"
          >
            <TabsActive />
            {#each questions as candidate, index (index)}
              <TabsButton
                id={question_tabs[index]}
                useIdAsLabel={false}
                class="px-3"
                tabindex={-1}
                onclick={() => openTab(question_tabs[index])}
              >
                <span class="inline-flex min-w-0 items-center gap-1.5">
                  {#if resolveAnswer(index) !== null}<Check
                      class="h-3.5 w-3.5 shrink-0 text-green-800"
                    />{/if}
                  <span class="max-w-40 truncate">{candidate.title || `Question ${index + 1}`}</span
                  >
                </span>
              </TabsButton>
            {/each}
            <TabsButton
              id={review_tab}
              useIdAsLabel={false}
              class="px-3"
              tabindex={-1}
              onclick={() => openTab(review_tab)}
            >
              Review
            </TabsButton>
          </TabsWrapper>
        {/if}

        <!-- Every question and Review sit in the same grid cell with only the open one visible, so the card
  keeps the tallest one's height and nothing below it moves between tabs. -->
        <!-- One column no wider than the card, so a line that will not wrap truncates instead of widening it. -->
        <div class={merge("grid min-h-0 grid-cols-[minmax(0,1fr)]", media ? "shrink-0" : "")}>
          {#each questions as candidate, index (index)}
            {@const candidate_choices = createChoices(candidate)}
            {@const is_open = index === active_index}
            <div
              class={merge(
                "col-start-1 row-start-1 flex min-h-0 min-w-0 flex-col",
                is_open ? "" : "invisible"
              )}
              inert={!is_open}
              data-question-panel={index}
            >
              <div class="flex shrink-0 items-start gap-3 px-4 pt-3">
                <div class="min-w-0 flex-1">
                  {#if candidate.detail || candidate.detailHtml}
                    <div class="flex items-start gap-1">
                      <div class="min-w-0">
                        {@render questionText(candidate, QUESTION_TEXT_CLASS)}
                      </div>
                      {@render questionDetail(candidate, index)}
                    </div>
                  {:else}
                    {@render questionText(candidate, QUESTION_TEXT_CLASS)}
                  {/if}
                  {#if candidate.multiSelect}
                    <p class="text-xs leading-5 text-gray-900">Choose any that apply.</p>
                  {:else if candidate.optional}
                    <p class="text-xs leading-5 text-gray-900">Optional.</p>
                  {/if}
                </div>
                {#if media}
                  <!-- Folding gives the options' room to the media. -->
                  <TitleTooltip text="Hide options">
                    {#snippet children(tooltip)}
                      <button
                        type="button"
                        tabindex={-1}
                        aria-expanded={true}
                        aria-label="Hide options"
                        class="tg-touch-question-fold tg-pressable -mr-1 shrink-0 rounded-sm p-1 text-gray-900 hover:bg-hover hover:text-gray-1000"
                        onclick={() => (optionsCollapsed = true)}
                        {@attach tooltip}
                      >
                        <ChevronDown class="h-4 w-4" />
                      </button>
                    {/snippet}
                  </TitleTooltip>
                {/if}
              </div>

              <!-- The question stays put while a long list of options scrolls under it. -->
              <div
                class="relative max-h-96 overflow-y-auto px-4 pt-2 pb-3"
                style:mask-image={is_open
                  ? createEdgeFade(has_more_above, has_more_below)
                  : undefined}
                onscroll={measureOverflow}
                {@attach observeOverflow}
                data-question-scroller={index}
              >
                {#if candidate_choices.length > 0 && !isTextQuestion(candidate)}
                  {@render choiceList(candidate, index, candidate_choices)}
                  <!-- A comment goes under the pick, or alone when no option fits. The row only moves the
            highlight; its input is what takes the keys. -->
                  <!-- svelte-ignore a11y_no_static_element_interactions -->
                  <div
                    class="-mx-2 mt-0.5 flex items-start gap-3 px-2"
                    data-question-choice={candidate_choices.length}
                    data-question-comment={index}
                    onpointermove={(event) => {
                      if (!isPointerMoving(event)) return;

                      highlights[index] = candidate_choices.length;
                      takeKeysFromPointer();
                    }}
                    onfocusin={() => (highlights[index] = candidate_choices.length)}
                    {@attach fitCommentHeight}
                  >
                    <!-- The key stays beside the comment's first line as the comment grows. -->
                    <KBD
                      keys="C"
                      size="small"
                      hideOnTouch={false}
                      class="tg-touch-question-key mt-2 shrink-0"
                    />
                    <div class="min-w-0 flex-1">
                      {#if isRichNote(index)}
                        <RichTextarea
                          bind:this={note_editors[index]}
                          bind:value={() => readDraft(index), (value) => writeDraft(index, value)}
                          placeholder="Add a comment"
                          rows={1}
                          aria-label="Comment"
                          isDisabled={is_submitting}
                          onfiles={(files) => onfiles?.(candidate, files) ?? []}
                          {describeFile}
                          {fileNameLength}
                          class="max-h-[6.75rem] overflow-y-auto"
                        />
                      {:else}
                        <TextareaInput
                          bind:value={() => readDraft(index), (value) => writeDraft(index, value)}
                          placeholder="Add a comment"
                          rows={1}
                          aria-label="Comment"
                          isDisabled={is_submitting}
                          class="max-h-[6.75rem] resize-none"
                        />
                      {/if}
                    </div>
                  </div>
                  {@render questionCaption(candidate)}
                {:else}
                  {#if candidate.inputType === "secret"}
                    <!-- Masked as it is typed, and kept out of the drafts a host may save. -->
                    <Input
                      type="secret"
                      autocomplete="off"
                      bind:value={() => readDraft(index), (value) => writeDraft(index, value)}
                      placeholder={candidate.placeholder ?? ""}
                    />
                  {:else if isRichNote(index)}
                    <RichTextarea
                      bind:this={note_editors[index]}
                      bind:value={() => readDraft(index), (value) => writeDraft(index, value)}
                      placeholder={candidate.placeholder ?? ""}
                      rows={candidate.inputType === "textarea" ? 3 : 1}
                      aria-label="Answer"
                      isDisabled={is_submitting}
                      onfiles={(files) => onfiles?.(candidate, files) ?? []}
                      {describeFile}
                      {fileNameLength}
                    />
                  {:else if candidate.inputType === "textarea"}
                    <Input
                      type="textarea"
                      bind:value={() => readDraft(index), (value) => writeDraft(index, value)}
                      placeholder={candidate.placeholder ?? ""}
                    />
                  {:else}
                    <Input
                      bind:value={() => readDraft(index), (value) => writeDraft(index, value)}
                      placeholder={candidate.placeholder ?? ""}
                    />
                  {/if}
                  {@render questionCaption(candidate)}
                  {#if candidate_choices.length > 0}
                    <div class="mt-2">
                      {@render choiceList(candidate, index, candidate_choices)}
                    </div>
                  {/if}
                {/if}
              </div>
            </div>
          {/each}

          {#if is_multi_question}
            {@const is_open = active_tab === review_tab}
            <!-- Answers stay on one line, so Review's height never changes as questions are answered. -->
            <div
              class={merge(
                "col-start-1 row-start-1 max-h-80 min-w-0 overflow-y-auto px-4 py-3",
                is_open ? "" : "invisible"
              )}
              inert={!is_open}
              style:mask-image={is_open
                ? createEdgeFade(has_more_above, has_more_below)
                : undefined}
              onscroll={measureOverflow}
              {@attach observeOverflow}
              data-question-scroller="review"
            >
              <div class="-mx-2 flex flex-col gap-1">
                {#each questions as candidate, index (index)}
                  <button
                    type="button"
                    tabindex={-1}
                    data-review-row={index}
                    class={merge(
                      "block w-full rounded-md px-2 py-1.5 text-left transition-colors",
                      review_highlight === index ? "bg-hover" : ""
                    )}
                    onpointermove={(event) => {
                      if (!isPointerMoving(event)) return;

                      review_highlight = index;
                      takeKeysFromPointer();
                    }}
                    onclick={() => openTab(question_tabs[index])}
                  >
                    {@render questionText(candidate, "text-xs leading-5 text-gray-900")}
                    <TitleTooltip text={displayAnswer(index)} showWhenTruncated>
                      {#snippet children(tooltip)}
                        <span
                          class={merge(
                            "block truncate text-sm leading-6 font-medium",
                            resolveAnswer(index) === null ? "text-gray-900" : "text-gray-1000"
                          )}
                          {@attach tooltip}
                        >
                          {displayAnswer(index)}
                        </span>
                      {/snippet}
                    </TitleTooltip>
                  </button>
                {/each}
              </div>
            </div>
          {/if}
        </div>
      </div>
    {/if}

    {#if !optionsCollapsed}
      <div
        class="tg-touch-question-bar flex min-h-10 shrink-0 items-center justify-between gap-3 border-t border-gray-alpha-200 px-4 py-1.5 text-xs text-gray-900"
      >
        <span class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {#if active_tab === review_tab}
            {@render keyHint(
              ["enter"],
              review_highlight < questions.length ? "Edit" : "Submit",
              review_highlight >= questions.length && !can_send
            )}
          {:else if question && is_picked_question}
            {@render keyHint(
              [question.multiSelect ? "space" : "enter"],
              question.multiSelect ? "Toggle" : "Pick"
            )}
          {:else if question}
            {@render keyHint(
              ["enter"],
              is_multi_question ? "Next" : "Submit",
              is_typed_answer_missing
            )}
          {/if}
          {#if is_multi_question}
            {@render keyHint(["tab"], "Questions")}
          {/if}
          {#if ondismiss}
            <!-- Dismiss takes a click as well as Esc; like the options, it needs no tab stop. -->
            <button
              type="button"
              tabindex={-1}
              class="tg-touch-question-dismiss tg-pressable -mx-1 rounded-sm px-1 py-0.5 hover:bg-hover hover:text-gray-1000 disabled:cursor-not-allowed"
              disabled={is_submitting}
              onclick={() => ondismiss?.(questions)}
            >
              {@render keyHint(["esc"], "Dismiss")}
            </button>
          {/if}
        </span>
        <span class="flex shrink-0 items-center gap-2" data-question-actions>
          {#if active_tab === review_tab}
            <Button
              label="Submit"
              size="small"
              isDisabled={!can_send}
              isLoading={is_submitting}
              onclick={submit}
            />
          {:else if question && (question.multiSelect || !is_picked_question)}
            <!-- Off while it waits for a typed answer, it stays a tab stop and its tooltip says why. -->
            <Tooltip label={is_typed_answer_missing ? MISSING_ANSWER_REASON : ""}>
              <Button
                label={is_multi_question ? "Next" : "Submit"}
                size="small"
                isDisabled={is_typed_answer_missing}
                isLoading={is_submitting}
                onclick={commitCurrent}
              />
            </Tooltip>
          {/if}
        </span>
      </div>
    {/if}
  </DropZone>
</div>
