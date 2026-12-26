<script lang="ts">
  import { onMount } from "svelte";
  import { prefersReducedMotion } from "svelte/motion";
  import { merge } from "../../utils/css.js";
  import type { GridAnimatedHoverAnimation, GridAnimatedTone } from "./types.d.ts";

  type Props = {
    squareSize?: number;
    gridGap?: number;
    class?: string;
    waveSpeed?: number;
    flickerSpeed?: number;
    primaryDensity?: number;
    hoverAnimation?: GridAnimatedHoverAnimation;
  };

  let {
    squareSize = 4,
    gridGap = 6,
    class: classes = "",
    waveSpeed = 50,
    flickerSpeed = 0.5,
    primaryDensity = 0.025,
    hoverAnimation
  }: Props = $props();

  const FRAME_INTERVAL_MS = 1000 / 10;
  const GRAY_TONES: readonly GridAnimatedTone[] = [
    "gray100",
    "gray200",
    "gray300",
    "gray400",
    "gray500"
  ];
  const GRID_TONE_SET: ReadonlySet<GridAnimatedTone> = new Set(["primary", ...GRAY_TONES]);

  let canvas: HTMLCanvasElement | undefined;
  let context: CanvasRenderingContext2D | null = null;
  let canvas_width = 0;
  let canvas_height = 0;
  let columns = 0;
  let rows = 0;
  let pixel_ratio = 1;

  let is_in_view = false;
  let is_hovered = false;
  let wave_position = -1;
  let animation_frame_id: number | undefined;
  let grid_tones: (GridAnimatedTone | null)[][] = [];
  let last_wave_update_time = 0;
  let last_frame_time = 0;

  let tone_colors: Record<GridAnimatedTone, string> = {
    primary: "transparent",
    gray100: "transparent",
    gray200: "transparent",
    gray300: "transparent",
    gray400: "transparent",
    gray500: "transparent"
  };

  /**
   * Preserve cells that still fit when the canvas changes size, then initialize any newly exposed
   * rows or columns lazily on the next draw.
   */
  function resizeGridTones(next_columns: number, next_rows: number) {
    const previous_tones = grid_tones;

    grid_tones = Array.from({ length: next_columns }, (_, column) =>
      Array.from({ length: next_rows }, (_, row) => previous_tones[column]?.[row] ?? null)
    );
  }

  function setupCanvas() {
    if (!canvas) return;

    const parent = canvas.parentElement || canvas;
    const next_width = parent.clientWidth;
    const next_height = parent.clientHeight;
    const next_pixel_ratio = window.devicePixelRatio || 1;
    const pitch = Math.max(1, squareSize + gridGap);
    const next_columns = Math.ceil(next_width / pitch) + 1;
    const next_rows = Math.ceil(next_height / pitch) + 1;

    const backing_width = Math.round(next_width * next_pixel_ratio);
    const backing_height = Math.round(next_height * next_pixel_ratio);

    if (canvas.width !== backing_width) canvas.width = backing_width;
    if (canvas.height !== backing_height) canvas.height = backing_height;

    canvas.style.width = `${next_width}px`;
    canvas.style.height = `${next_height}px`;

    if (next_columns !== columns || next_rows !== rows) {
      resizeGridTones(next_columns, next_rows);
    }

    canvas_width = next_width;
    canvas_height = next_height;
    columns = next_columns;
    rows = next_rows;
    pixel_ratio = next_pixel_ratio;
    context = canvas.getContext("2d");

    // Resizing clears the bitmap. Repaint before the browser can display that empty frame.
    drawGrid(performance.now(), 0);
    scheduleAnimation(true);
  }

  function getRandomTone(): GridAnimatedTone {
    const density = Math.min(
      1,
      Math.max(0, Number.isFinite(primaryDensity) ? primaryDensity : 0.025)
    );

    const random = Math.random();

    if (random < density) return "primary";

    const gray_position = (random - density) / Math.max(1 - density, Number.EPSILON);
    const gray_index = Math.min(
      GRAY_TONES.length - 1,
      Math.floor(gray_position * GRAY_TONES.length)
    );

    return GRAY_TONES[gray_index];
  }

  function updateGridTones(delta_time: number) {
    const update_probability = flickerSpeed * delta_time;

    for (let column = 0; column < columns; column++) {
      for (let row = 0; row < rows; row++) {
        if (Math.random() < update_probability) {
          grid_tones[column][row] = getRandomTone();
        }
      }
    }
  }

  function isGridTone(value: unknown): value is GridAnimatedTone {
    return typeof value === "string" && GRID_TONE_SET.has(value as GridAnimatedTone);
  }

  function transformColumn(column: number) {
    if (!hoverAnimation) return;

    const current_column = grid_tones[column].map((tone) => tone ?? getRandomTone());
    const safe_context = Object.freeze({
      column: Object.freeze([...current_column]),
      columnIndex: column,
      columnCount: columns,
      rowCount: rows
    });

    let next_column: readonly GridAnimatedTone[];

    try {
      next_column = hoverAnimation(safe_context);
    } catch {
      return;
    }

    if (!Array.isArray(next_column)) return;

    grid_tones[column] = current_column.map((tone, row) =>
      isGridTone(next_column[row]) ? next_column[row] : tone
    );
  }

  function drawGrid(current_time: number, delta_time: number) {
    if (!context) return;

    context.clearRect(0, 0, canvas_width * pixel_ratio, canvas_height * pixel_ratio);

    if (!is_hovered || !hoverAnimation) {
      wave_position = -1;
      last_wave_update_time = current_time;

      if (!prefersReducedMotion.current) updateGridTones(delta_time);
    } else {
      const elapsed_seconds = (current_time - last_wave_update_time) / 1000;
      const columns_to_update = Math.floor(elapsed_seconds * Math.max(0, waveSpeed));

      if (columns_to_update > 0) {
        const next_wave_position = Math.min(wave_position + columns_to_update, columns);

        for (let column = wave_position; column < next_wave_position; column++) {
          transformColumn(column);
        }

        wave_position = next_wave_position;
        last_wave_update_time = current_time;
      }
    }

    const square_size = Math.max(0, squareSize) * pixel_ratio;
    const pitch = Math.max(1, squareSize + gridGap) * pixel_ratio;

    for (let column = 0; column < columns; column++) {
      for (let row = 0; row < rows; row++) {
        const tone = grid_tones[column][row] ?? getRandomTone();

        grid_tones[column][row] = tone;
        context.fillStyle = tone_colors[tone];
        context.fillRect(column * pitch, row * pitch, square_size, square_size);
      }
    }
  }

  function animate(time: number) {
    animation_frame_id = undefined;

    if (!is_in_view) return;

    const elapsed = last_frame_time === 0 ? FRAME_INTERVAL_MS : time - last_frame_time;

    if (elapsed >= FRAME_INTERVAL_MS) {
      drawGrid(time, elapsed / 1000);
      last_frame_time = time;
    }

    if (!prefersReducedMotion.current) animation_frame_id = requestAnimationFrame(animate);
  }

  function scheduleAnimation(reset_time: boolean = false) {
    if (animation_frame_id !== undefined) cancelAnimationFrame(animation_frame_id);

    animation_frame_id = undefined;

    if (reset_time) last_frame_time = 0;
    if (is_in_view) animation_frame_id = requestAnimationFrame(animate);
  }

  function refreshSemanticColors() {
    const styles = getComputedStyle(document.documentElement);
    const next_tone_colors: Record<GridAnimatedTone, string> = {
      primary: styles.getPropertyValue("--color-primary").trim() || "transparent",
      gray100: styles.getPropertyValue("--gray-alpha-100").trim() || "transparent",
      gray200: styles.getPropertyValue("--gray-alpha-200").trim() || "transparent",
      gray300: styles.getPropertyValue("--gray-alpha-300").trim() || "transparent",
      gray400: styles.getPropertyValue("--gray-alpha-400").trim() || "transparent",
      gray500: styles.getPropertyValue("--gray-alpha-500").trim() || "transparent"
    };

    const did_change = [...GRID_TONE_SET].some(
      (tone) => next_tone_colors[tone] !== tone_colors[tone]
    );

    tone_colors = next_tone_colors;

    if (did_change && columns > 0 && rows > 0) {
      scheduleAnimation(true);
    }
  }

  function handleMouseEnter() {
    if (prefersReducedMotion.current) return;

    is_hovered = true;
    wave_position = 0;
    last_wave_update_time = performance.now();
    scheduleAnimation();
  }

  function handleMouseLeave() {
    is_hovered = false;
    scheduleAnimation();
  }

  onMount(() => {
    if (!canvas) return;

    refreshSemanticColors();

    const parent = canvas.parentElement || canvas;
    const resize_observer = new ResizeObserver(setupCanvas);

    resize_observer.observe(parent);

    const intersection_observer = new IntersectionObserver(
      (entries) => {
        // One callback can carry several crossings, out and back in; the newest one is now.
        const entry = entries[entries.length - 1];

        if (!entry) return;

        is_in_view = entry.isIntersecting;
        scheduleAnimation(true);
      },
      { threshold: 0 }
    );

    intersection_observer.observe(canvas);

    const theme_observer = new MutationObserver(refreshSemanticColors);

    theme_observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"]
    });

    function handleWindowResize() {
      setupCanvas();
    }

    window.addEventListener("resize", handleWindowResize);
    setupCanvas();

    return () => {
      is_in_view = false;

      if (animation_frame_id !== undefined) cancelAnimationFrame(animation_frame_id);

      resize_observer.disconnect();
      intersection_observer.disconnect();
      theme_observer.disconnect();
      window.removeEventListener("resize", handleWindowResize);
    };
  });

  $effect(() => {
    if (prefersReducedMotion.current) is_hovered = false;

    void squareSize;
    void gridGap;

    if (canvas) setupCanvas();
  });
</script>

<canvas
  aria-hidden="true"
  onmouseenter={handleMouseEnter}
  onmouseleave={handleMouseLeave}
  bind:this={canvas}
  class={merge("pointer-events-auto relative size-full h-full w-full rounded-lg", classes)}
></canvas>
