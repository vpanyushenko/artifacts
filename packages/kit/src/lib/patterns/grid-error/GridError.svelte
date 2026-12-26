<script lang="ts">
  // @ts-nocheck
  import { onMount } from "svelte";
  import { prefersReducedMotion } from "svelte/motion";
  import { app } from "../../index.js";

  type Props = {
    squareSize?: number;
    gridGap?: number;
    class?: string;
    flickerSpeed?: number;
    text?: string;
    verticalBias?: number;
  };

  let {
    squareSize = 4,
    gridGap = 6,
    class: classes = "",
    flickerSpeed = 0.2,
    text = "404",
    verticalBias = 0.5
  }: Props = $props();

  // Render the glyph strokes two dots thick.
  const GLYPH_SCALE = 2;

  // 5x7 dot-matrix digits. The glyph cells are forced to the primary (orange)
  // color so `text` is spelled out of the same blips that dance across the field.
  const FONT = {
    "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
    "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"]
  };
  const GLYPH_ROWS = 7;

  // One blank column between digits.
  const maskRows = (() => {
    const out = [];

    for (let r = 0; r < GLYPH_ROWS; r++) {
      let row = "";

      for (let c = 0; c < text.length; c++) {
        const glyph = FONT[text[c]] || FONT["0"];

        row += (c > 0 ? "0" : "") + glyph[r];
      }

      out.push(row);
    }

    return out;
  })();
  const maskCols = maskRows[0]?.length || 0;

  let canvas: HTMLCanvasElement;
  let ctx = $state(null);
  let canvasWidth = $state(0);
  let canvasHeight = $state(0);
  let cols = $state(0);
  let rows = $state(0);
  let dpr = $state(1);

  let scale = $state(1);
  let startCol = $state(0);
  let startRow = $state(0);

  let isInView = $state(false);
  // Plain (non-reactive) so it can be read+cancelled inside the scheduling
  // effect without creating a reactive read/write cycle.
  let animationFrameId;
  let gridColors = $state([]);
  let lastTime = $state(0);

  let primaryColor = $state();
  let gray100 = $state();
  let gray200 = $state();
  let gray300 = $state();
  let gray400 = $state();
  let gray500 = $state();

  let resize_timer: ReturnType<typeof setTimeout> | null = $state(null);
  let is_resizing = $state(false);

  function resizing() {
    is_resizing = true;

    if (resize_timer) clearTimeout(resize_timer);

    resize_timer = setTimeout(() => {
      is_resizing = false;
    }, 100);
  }

  function isGlyphCell(i, j) {
    const gx = i - startCol;
    const gy = j - startRow;

    if (gx < 0 || gy < 0) return false;
    if (gx >= maskCols * scale || gy >= GLYPH_ROWS * scale) return false;

    const fx = Math.floor(gx / scale);
    const fy = Math.floor(gy / scale);

    return maskRows[fy]?.[fx] === "1";
  }

  function setupCanvas() {
    if (!canvas) return;

    const parent = canvas.parentElement || canvas;
    const newWidth = parent.clientWidth;
    const newHeight = parent.clientHeight;
    const newDpr = window.devicePixelRatio || 1;

    canvas.width = newWidth * newDpr;
    canvas.height = newHeight * newDpr;
    canvas.style.width = `${newWidth}px`;
    canvas.style.height = `${newHeight}px`;

    const pitch = squareSize + gridGap;
    const newCols = Math.ceil(newWidth / pitch) + 1;
    const newRows = Math.ceil(newHeight / pitch) + 1;

    canvasWidth = newWidth;
    canvasHeight = newHeight;
    cols = newCols;
    rows = newRows;
    dpr = newDpr;

    // Fixed two-thick strokes, centered in the field.
    scale = GLYPH_SCALE;
    startCol = Math.floor((newCols - maskCols * scale) / 2);
    startRow = Math.floor((newRows - GLYPH_ROWS * scale) * verticalBias);

    gridColors = Array(newCols)
      .fill()
      .map(() => Array(newRows).fill(null));

    ctx = canvas.getContext("2d");
  }

  function getRandomColor() {
    const num = Math.random();

    if (num < 0.008) return primaryColor;
    if (num < 0.2) return gray100;
    if (num < 0.4) return gray200;
    if (num < 0.6) return gray300;
    if (num < 0.8) return gray400;

    return gray500;
  }

  function updateGridColors(deltaTime) {
    if (is_resizing) return;

    const updateProbability = flickerSpeed * deltaTime;

    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        if (Math.random() < updateProbability) {
          gridColors[i][j] = getRandomColor();
        }
      }
    }
  }

  function drawGrid(currentTime, deltaTime) {
    if (!ctx) return;

    ctx.clearRect(0, 0, canvasWidth * dpr, canvasHeight * dpr);

    if (!prefersReducedMotion.current) updateGridColors(deltaTime);

    const size = squareSize * dpr;
    const pitch = (squareSize + gridGap) * dpr;

    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        if (isGlyphCell(i, j)) {
          const shimmer = prefersReducedMotion.current
            ? 1
            : 0.78 + 0.22 * Math.sin(currentTime / 320 + (i + j) * 0.6);

          ctx.globalAlpha = shimmer;
          ctx.fillStyle = primaryColor;
        } else {
          if (gridColors[i][j] === null) gridColors[i][j] = getRandomColor();

          ctx.globalAlpha = 1;
          ctx.fillStyle = gridColors[i][j];
        }

        ctx.fillRect(i * pitch, j * pitch, size, size);
      }
    }

    ctx.globalAlpha = 1;
  }

  function animate(time) {
    if (!isInView) return;

    const fps = is_resizing ? 0 : 12;
    const frameInterval = 1000 / fps;
    const timeElapsed = time - lastTime;

    if (timeElapsed < frameInterval) {
      animationFrameId = requestAnimationFrame(animate);
      return;
    }

    const deltaTime = timeElapsed / 1000;

    lastTime = time;

    drawGrid(time, deltaTime);

    if (prefersReducedMotion.current) return;

    animationFrameId = requestAnimationFrame(animate);
  }

  const handleResize = async () => {
    resizing();
    await new Promise((resolve) => setTimeout(resolve, 300));

    if (is_resizing) return;

    setupCanvas();
  };

  function updateSemanticColors() {
    const styles = getComputedStyle(document.documentElement);

    primaryColor = styles.getPropertyValue("--color-primary").trim();
    gray100 = styles.getPropertyValue("--gray-alpha-100").trim();
    gray200 = styles.getPropertyValue("--gray-alpha-200").trim();
    gray300 = styles.getPropertyValue("--gray-alpha-300").trim();
    gray400 = styles.getPropertyValue("--gray-alpha-400").trim();
    gray500 = styles.getPropertyValue("--gray-alpha-500").trim();

    if (cols > 0 && rows > 0) {
      gridColors = Array(cols)
        .fill()
        .map(() => Array(rows).fill(null));
    }
  }

  onMount(() => {
    updateSemanticColors();

    if (!canvas) return;

    setupCanvas();

    const observer = new IntersectionObserver(
      (entries) => {
        // One callback can carry several crossings, out and back in; the newest one is now.
        const entry = entries[entries.length - 1];

        if (entry) isInView = entry.isIntersecting;
      },
      { threshold: 0 }
    );

    observer.observe(canvas);

    return () => {
      cancelAnimationFrame(animationFrameId);
      observer.disconnect();
    };
  });

  $effect(() => {
    void prefersReducedMotion.current;

    if (isInView) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = requestAnimationFrame(animate);
    }
  });

  $effect(() => {
    void app.theme;
    updateSemanticColors();
  });
</script>

<svelte:window onresize={handleResize} />

<canvas bind:this={canvas} class="pointer-events-none relative size-full h-full w-full {classes}"
></canvas>
