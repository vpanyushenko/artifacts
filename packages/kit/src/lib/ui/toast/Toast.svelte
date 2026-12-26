<script lang="ts">
  import { CircleCheck, CircleX, TriangleAlert } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { Button, hideToast } from "../../index.js";
  import { merge } from "../../utils/css.js";
  import { motionFly } from "../../utils/motion.js";
  import { getContext } from "./context.svelte.js";

  const generated_id = $props.id();

  type Props = {
    id?: string;
    text?: string;
    caption?: string;
    type?: "default" | "success" | "warning" | "error";
    layout?: "top" | "bottom";
    durationMs?: number;
    class?: string;
    action?: { label: string; onclick: () => void } | null;
    /**
     * `surface`, the page's, or `frame`, the color the app's frame wears, its labels, buttons and
     * icons in the frame's own shades. Left out, the ToastContainer's tone.
     */
    tone?: "surface" | "frame" | null;
  };

  let {
    id = generated_id,
    text = undefined,
    caption = undefined,
    type = "default",
    layout = "top",
    durationMs = 5000,
    class: classes = "",
    action = null,
    tone = null
  }: Props = $props();

  // Every kind sits on the toast's surface; only this icon says what kind a toast is. On the frame
  // it takes the frame's own shade, which reads on the tint.
  const KIND_ICONS = {
    success: { icon: CircleCheck, class: "text-green-900", frame_class: "text-frame-green" },
    warning: { icon: TriangleAlert, class: "text-amber-900", frame_class: "text-frame-amber" },
    error: { icon: CircleX, class: "text-red-900", frame_class: "text-frame-red" }
  };

  let kind_icon = $derived(type === "default" ? null : KIND_ICONS[type]);

  const context = getContext();
  if (!context) throw new Error("Toast must be used within ToastContainer");

  let is_frame = $derived((tone ?? context.tone) === "frame");

  // On the frame, the buttons hover, press and take focus in the frame's hues, never a neutral gray;
  // the action is outlined in the frame's muted label.
  const FRAME_BUTTON_STATES =
    "hover:bg-frame-hover active:bg-frame-pressed focus-visible:ring-frame-label";
  const FRAME_ACTION_CLASS = `text-frame-label ring-frame-muted ${FRAME_BUTTON_STATES}`;
  const FRAME_CLOSE_CLASS = FRAME_BUTTON_STATES;
  let show = $state(false);

  class Timer {
    remaining: number;
    callback: () => void;
    timer_id: ReturnType<typeof setTimeout> | undefined = undefined;
    start = 0;

    constructor(callback: () => void, delay: number) {
      this.remaining = delay;
      this.callback = callback;
      this.resume();
    }

    pause() {
      window.clearTimeout(this.timer_id);
      this.timer_id = undefined;
      this.remaining -= Date.now() - this.start;
    }

    resume() {
      if (this.timer_id) {
        return;
      }

      this.start = Date.now();
      this.timer_id = setTimeout(this.callback, this.remaining);
    }

    destroy() {
      clearTimeout(this.timer_id);
      this.timer_id = undefined;
    }
  }

  let timer: Timer | undefined = $state();

  onMount(() => {
    show = true;
    timer = new Timer(() => {
      hideToast(id);
    }, durationMs);

    return () => timer?.destroy();
  });

  $effect(() => {
    if (!timer) return;
    if (context.expanded) {
      timer.pause();
    } else {
      timer.resume();
    }
  });
</script>

{#if show}
  <div
    transition:motionFly|global={{ duration: "gentle", y: layout === "top" ? -100 : 100 }}
    aria-live="assertive"
    class={merge(
      "pointer-events-none relative inset-0 flex items-end px-4 sm:items-start",
      classes
    )}
  >
    <div class="space-y-4 flex w-full flex-col items-center sm:items-end">
      <!-- Blurred behind, so in a theme whose background lets the page through (a tinted window)
           nothing under the toast reads; in Kit's own themes the background is solid already. -->
      <div
        {id}
        data-toast-card
        class={[
          "pointer-events-auto w-full max-w-sm overflow-hidden rounded-lg shadow-lg ring-1 backdrop-blur-xl backdrop-saturate-150",
          is_frame ? "bg-frame-surface ring-frame-ring" : "bg-background-100 ring-gray-alpha-400"
        ]}
        data-toast-tone={is_frame ? "frame" : "surface"}
      >
        <div class="p-4">
          <div class="flex items-start">
            {#if kind_icon}
              <kind_icon.icon
                data-toast-icon={type}
                class="mt-1 mr-3 h-4 w-4 shrink-0 stroke-[2.25] {is_frame
                  ? kind_icon.frame_class
                  : kind_icon.class}"
              />
            {/if}
            <div class="w-0 flex-1 pt-0.5">
              <p
                class={[
                  "text-sm font-medium [overflow-wrap:anywhere]",
                  is_frame ? "text-frame-label" : "text-gray-1000"
                ]}
                class:truncate={classes && classes.includes("truncate")}
              >
                {text}
              </p>
              {#if caption}
                <p
                  class={[
                    "mt-1 text-sm [overflow-wrap:anywhere]",
                    is_frame ? "text-frame-muted" : "text-gray-900"
                  ]}
                  class:truncate={classes && classes.includes("truncate")}
                >
                  {caption}
                </p>
              {/if}
            </div>
            <div class="ml-4 flex shrink-0 items-center gap-1">
              {#if action}
                <Button
                  label={action.label}
                  theme="outline"
                  size="small"
                  class={is_frame ? FRAME_ACTION_CLASS : ""}
                  onclick={() => {
                    action.onclick();
                    hideToast(id);
                  }}
                ></Button>
              {/if}
              <Button
                icon="close"
                ariaLabel="Dismiss notification"
                onclick={() => hideToast(id)}
                theme="ghost"
                size="small"
                iconClass={is_frame ? "text-frame-muted" : undefined}
                class={[
                  "inline-flex min-w-0 rounded-md border-0 bg-transparent px-1 ring-0",
                  is_frame ? FRAME_CLOSE_CLASS : ""
                ].join(" ")}
              ></Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}
