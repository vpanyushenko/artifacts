<script lang="ts">
  import { fade } from "svelte/transition";
  import { Button, IconUpload, Range, Spinner } from "../../index.js";
  import { joinFormErrorClear } from "../form/join-form-error-clear.svelte.js";

  const generated_id = $props.id();

  type Props = {
    id?: string;
    cropSize?: number;
    maxMb?: number;
    fileTypes?: Array<`image/${string}`>;
    label?: string;
    isDisabled?: boolean;
    value: string;
    showZoomControls?: boolean;
    /**
     * What a save found wrong with the image (the API refusing it), shown in the upload area as its
     * own file errors are. It clears as a new save starts, after 5 s, or once another image is
     * chosen.
     */
    error?: string;
  };

  let {
    id = `image-${generated_id}`,
    cropSize = 256,
    maxMb = 10,
    fileTypes = ["image/jpeg", "image/png", "image/webp"],
    label = "Drag and drop an image here, or click to select",
    isDisabled = false,
    value = $bindable(""),
    showZoomControls = true,
    error = $bindable("")
  }: Props = $props();

  const error_id = $derived(`${id}-error`);

  let preview_url: string | null = $state(null);
  let scale = $state(1);
  let prev_scale = $state(1);
  let is_dragging = $state(false);
  let drag_start = $state({ x: 0, y: 0 });
  let image_ref = $state<HTMLImageElement | null>();
  let file_input_ref = $state<HTMLInputElement>();
  let container_ref = $state<HTMLDivElement>();
  let midpoint = $state({ x: 0, y: 0 });
  let position = $state({ x: 0, y: 0 });
  let prev_x_offset_percent = $state(50);
  let prev_y_offset_percent = $state(50);
  let min_scale = $state(1);
  // What the chosen file got wrong (too big, too small, unreadable), apart from a save's error.
  let file_error = $state("");
  let reader_loading = $state(false);

  // The save's error first: it's what the last press of Save answered.
  const shown_error = $derived(error || file_error);

  // The Form it sits in clears a save's error as a new submit starts, as it does every field's.
  joinFormErrorClear(() => {
    error = "";
  });

  // Each save's error shows its own 5 s, as a field's does.
  $effect(() => {
    if (!error) return;

    const current_error = error;
    const timeout = setTimeout(() => {
      if (error === current_error) error = "";
    }, 5000);

    return () => clearTimeout(timeout);
  });

  $effect(() => {
    if (image_ref) {
      min_scale = calculateInitialScale();
    } else {
      min_scale = 1;
    }
  });

  $effect(() => {
    if (position && image_ref) {
      value = getCroppedBase64String();
      // console.log("updated position", value.substring(0, 50));
    }
  });

  function calculateInitialScale() {
    if (!image_ref) return 1;

    const img_width = image_ref.naturalWidth;
    const img_height = image_ref.naturalHeight;

    const scale_to_fit_width = cropSize / img_width;
    const scale_to_fit_height = cropSize / img_height;

    return Math.max(scale_to_fit_width, scale_to_fit_height);
  }

  function updateOffsetPercentages() {
    if (!image_ref || !container_ref) return;

    const container_rect = container_ref.getBoundingClientRect();
    const img_width = image_ref.naturalWidth * scale;
    const img_height = image_ref.naturalHeight * scale;

    const image_center_x = position.x + img_width / 2;
    const image_center_y = position.y + img_height / 2;

    const container_center_x = container_rect.width / 2;
    const container_center_y = container_rect.height / 2;

    const max_x_offset = Math.max((img_width - cropSize) / 2, 0.1);
    const max_y_offset = Math.max((img_height - cropSize) / 2, 0.1);

    const x_offset = container_center_x - image_center_x;
    const y_offset = container_center_y - image_center_y;

    const new_x_percent = 50 + (x_offset / max_x_offset) * 50;
    const new_y_percent = 50 + (y_offset / max_y_offset) * 50;

    if (!isNaN(new_x_percent) && isFinite(new_x_percent)) {
      prev_x_offset_percent = Math.max(0, Math.min(100, new_x_percent));
    }

    if (!isNaN(new_y_percent) && isFinite(new_y_percent)) {
      prev_y_offset_percent = Math.max(0, Math.min(100, new_y_percent));
    }
  }

  function centerImage() {
    if (!image_ref || !container_ref) return;

    const container_rect = container_ref.getBoundingClientRect();
    const img_width = image_ref.naturalWidth * scale;
    const img_height = image_ref.naturalHeight * scale;

    midpoint = {
      x: container_rect.left + container_rect.width / 2,
      y: container_rect.top + container_rect.height / 2
    };

    const new_position = {
      x: (container_rect.width - img_width) / 2 - 2,
      y: (container_rect.height - img_height) / 2
    };

    position = new_position;
    prev_x_offset_percent = 50;
    prev_y_offset_percent = 50;
  }

  function handleFile(file: File) {
    if (isDisabled) return;

    // Another image answers what the last save found wrong with this one.
    error = "";

    // Check file size
    const fileSizeInMb = file.size / (1024 * 1024);

    if (fileSizeInMb > maxMb) {
      file_error = `File size too large. Please choose an image under ${maxMb}MB`;
      return;
    }

    const reader = new FileReader();

    reader.onloadstart = () => {
      file_error = "";
      reader_loading = true;
    };

    reader.onloadend = () => {
      reader_loading = false;
    };

    reader.onerror = () => {
      file_error = "Failed to load image, please try again";
    };

    reader.onload = (e) => {
      preview_url = e.target?.result?.toString() ?? null;

      if (!preview_url) {
        file_error = "Failed to load image, please try again";
        return;
      }

      const img = new Image();

      img.onload = () => {
        if (img.naturalWidth < cropSize || img.naturalHeight < cropSize) {
          file_error = `Image too small. Minimum dimensions are ${cropSize}x${cropSize}px`;
          preview_url = null;
          image_ref = null;

          if (file_input_ref) file_input_ref.value = "";

          return;
        }

        if (image_ref) {
          image_ref.onload = () => {
            const initial_scale = calculateInitialScale();

            scale = initial_scale;
            prev_scale = initial_scale;

            position = { ...position };

            centerImage();

            // setTimeout(centerImage, 0);
          };
        }
      };

      img.src = preview_url;
    };

    reader.readAsDataURL(file);
  }

  function handleFileInput(event: Event & { currentTarget: EventTarget & HTMLInputElement }) {
    if (isDisabled) return;

    const files = event.currentTarget?.files;

    if (files && files.length > 0) {
      handleFile(files[0]);
    }
  }

  function handleMouseDown(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();

    if (isDisabled || !image_ref) return;

    is_dragging = true;
    drag_start = {
      x: event.clientX - position.x,
      y: event.clientY - position.y
    };

    // Add document-level listeners when dragging starts
    addDragListeners();
  }

  function handleMouseMove(event: MouseEvent) {
    if (isDisabled || !is_dragging || !image_ref || !container_ref) return;

    event.preventDefault();
    event.stopPropagation();

    const container_rect = container_ref.getBoundingClientRect();
    const img_width = image_ref.naturalWidth * scale;
    const img_height = image_ref.naturalHeight * scale;

    const new_x = event.clientX - drag_start.x;
    const new_y = event.clientY - drag_start.y;

    const crop_left = (container_rect.width - cropSize) / 2 - 2;
    const crop_top = (container_rect.height - cropSize) / 2;
    const min_x = -img_width + cropSize + crop_left;
    const max_x = crop_left;
    const min_y = -img_height + cropSize + crop_top;
    const max_y = crop_top;

    const bounded_position = {
      x: Math.min(max_x, Math.max(min_x, new_x)),
      y: Math.min(max_y, Math.max(min_y, new_y))
    };

    position = bounded_position;
    updateOffsetPercentages();
  }

  function handleMouseUp(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();

    if (!is_dragging) return;

    is_dragging = false;

    // Remove document-level listeners when dragging ends
    removeDragListeners();
  }

  function handleScaleChange(event: Event) {
    if (isDisabled || !image_ref || !container_ref) return;

    const input = event.target as HTMLInputElement;
    const min_scale = calculateInitialScale();
    const new_scale = Math.max(min_scale, parseFloat(input.value));

    if (new_scale !== scale) {
      const container_rect = container_ref.getBoundingClientRect();
      const img_width = image_ref.naturalWidth * new_scale;
      const img_height = image_ref.naturalHeight * new_scale;

      const max_x_offset = (img_width - cropSize) / 2;
      const max_y_offset = (img_height - cropSize) / 2;

      const x_offset = ((prev_x_offset_percent - 50) * max_x_offset) / 50;
      const y_offset = ((prev_y_offset_percent - 50) * max_y_offset) / 50;

      const new_position = {
        x: (container_rect.width - img_width) / 2 - x_offset - 2,
        y: (container_rect.height - img_height) / 2 - y_offset
      };

      prev_scale = scale;
      scale = new_scale;
      position = new_position;
    }
  }

  function handleDelete() {
    if (isDisabled) return;

    preview_url = null;
    image_ref = null;

    if (file_input_ref) file_input_ref.value = "";

    value = "";
    position = { x: 0, y: 0 };
    scale = 1;
    prev_scale = 1;
  }

  function addDragListeners() {
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  }

  function removeDragListeners() {
    document.removeEventListener("mousemove", handleMouseMove);
    document.removeEventListener("mouseup", handleMouseUp);
  }

  function handleDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();

    if (isDisabled) return;

    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "copy";
    }
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();

    if (isDisabled) return;

    const files = event.dataTransfer?.files;

    if (files && files.length > 0) {
      handleFile(files[0]);
    }
  }

  function handleWheel(event: WheelEvent) {
    if (isDisabled) return;
    if (!event.ctrlKey) return; // Only handle pinch gestures (ctrl + wheel)

    event.preventDefault();
    event.stopPropagation();

    if (!image_ref || !container_ref) return;

    const min_scale = calculateInitialScale();
    const zoom_speed = 0.005;
    const delta = -event.deltaY * zoom_speed;
    const new_scale = Math.max(min_scale, Math.min(3, scale + delta));

    if (new_scale !== scale) {
      const container_rect = container_ref.getBoundingClientRect();
      const img_width = image_ref.naturalWidth * new_scale;
      const img_height = image_ref.naturalHeight * new_scale;

      const max_x_offset = (img_width - cropSize) / 2;
      const max_y_offset = (img_height - cropSize) / 2;

      const x_offset = ((prev_x_offset_percent - 50) * max_x_offset) / 50;
      const y_offset = ((prev_y_offset_percent - 50) * max_y_offset) / 50;

      const new_position = {
        x: (container_rect.width - img_width) / 2 - x_offset - 2,
        y: (container_rect.height - img_height) / 2 - y_offset
      };

      prev_scale = scale;
      scale = new_scale;
      position = new_position;
    }
  }

  function getCroppedBase64String() {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    if (!ctx || !image_ref || !container_ref) return "";

    // Set output dimensions
    canvas.width = cropSize;
    canvas.height = cropSize;

    // Get image and container dimensions
    const container_rect = container_ref.getBoundingClientRect();
    const scale_factor = image_ref.naturalWidth / image_ref.width;

    // Calculate the visible crop region
    const crop_window_x = (container_rect.width - cropSize) / 2;
    const crop_window_y = (container_rect.height - cropSize) / 2;

    // Calculate the scaled offset from the crop window to the image
    const offset_x = crop_window_x - position.x;
    const offset_y = crop_window_y - position.y;

    // Convert to source coordinates in the original image
    const source_x = (offset_x * scale_factor) / scale;
    const source_y = (offset_y * scale_factor) / scale;
    const source_size = (cropSize * scale_factor) / scale;

    // Draw the cropped area
    ctx.drawImage(
      image_ref,
      source_x,
      source_y,
      source_size,
      source_size,
      0,
      0,
      cropSize,
      cropSize
    );

    const dataUrl = canvas.toDataURL("image/png");

    // Clean up
    canvas.width = 0;
    canvas.height = 0;

    return dataUrl;
  }
</script>

<div class="flex w-full min-w-0 flex-col gap-4" {id}>
  <div
    class="relative h-96 w-full rounded-lg border-2 border-dashed border-gray-300 bg-gray-100"
    class:cursor-not-allowed={isDisabled}
    class:opacity-50={isDisabled}
    bind:this={container_ref}
    ondragover={handleDragOver}
    ondrop={handleDrop}
    role="button"
    tabindex={isDisabled ? -1 : 0}
    aria-label="Image upload area"
    aria-disabled={isDisabled ? "true" : undefined}
    aria-describedby={shown_error ? error_id : undefined}
  >
    <input
      type="file"
      class="hidden"
      accept={fileTypes.join(",")}
      bind:this={file_input_ref}
      onchange={handleFileInput}
      disabled={isDisabled}
    />

    {#if !preview_url}
      <div
        class="flex h-full min-w-0 flex-col items-center justify-center px-4"
        role="button"
        tabindex={isDisabled ? -1 : 0}
        onclick={() => !isDisabled && file_input_ref?.click()}
        onkeydown={(e) => e.key === "Enter" && !isDisabled && file_input_ref?.click()}
        aria-label="Click or drag to upload image"
        aria-disabled={isDisabled ? "true" : undefined}
        aria-describedby={shown_error ? error_id : undefined}
      >
        {#if reader_loading}
          <Spinner class="h-8 w-8 text-gray-800" />
        {:else if shown_error}
          <p id={error_id} class="mt-2 text-center text-sm text-red-500">{shown_error}</p>
        {:else}
          <IconUpload class="text-gray-800" />
          <p class="mt-2 max-w-full text-center text-sm text-gray-500">{label}</p>
        {/if}
      </div>
    {:else}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <div class="relative h-full w-full overflow-hidden rounded-lg">
        <div
          class="absolute inset-0 cursor-grab"
          onmousedown={handleMouseDown}
          onwheel={handleWheel}
          role="figure"
          aria-label="Drag to pan image"
        >
          <img
            bind:this={image_ref}
            src={preview_url}
            alt="Upload"
            class="absolute touch-none object-contain select-none"
            style="
                max-width: none;
                max-height: none;
                width: auto;
                height: auto;
                transform: translate({position.x}px, {position.y}px) scale({scale});
                cursor: {is_dragging ? 'grabbing' : 'grab'};
                transform-origin: 0 0;
              "
            ondragstart={(event) => {
              event.preventDefault();
            }}
          />
        </div>

        <div class="pointer-events-none absolute inset-0">
          <!-- Create dark overlay edges with 4 rectangles -->
          <div class="absolute inset-0">
            <!-- Top overlay -->
            <div
              class="absolute top-0 right-0 left-0 bg-black/50"
              style={`height: calc(50% - ${cropSize / 2}px)`}
            ></div>
            <!-- Bottom overlay -->
            <div
              class="absolute right-0 bottom-0 left-0 bg-black/50"
              style={`height: calc(50% - ${cropSize / 2}px)`}
            ></div>
            <!-- Left overlay -->
            <div
              class="absolute top-1/2 left-0 bg-black/50"
              style={`
        height: ${cropSize}px; 
        width: calc(50% - ${cropSize / 2}px);
        transform: translateY(-50%);
      `}
            ></div>
            <!-- Right overlay -->
            <div
              class="absolute top-1/2 right-0 bg-black/50"
              style={`
        height: ${cropSize}px; 
        width: calc(50% - ${cropSize / 2}px);
        transform: translateY(-50%);
      `}
            ></div>
          </div>

          <!-- Crop window with grid -->
          <div
            style={`
      width: ${cropSize}px; 
      height: ${cropSize}px; 
    `}
            class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
          >
            <div class="absolute inset-0 overflow-hidden border-2 border-white">
              <div class="absolute inset-y-0 left-1/3 w-px bg-white/40"></div>
              <div class="absolute inset-y-0 right-1/3 w-px bg-white/40"></div>
              <div class="absolute inset-x-0 top-1/3 h-px bg-white/40"></div>
              <div class="absolute inset-x-0 bottom-1/3 h-px bg-white/40"></div>
            </div>
          </div>
        </div>

        <Button
          icon="trash"
          ariaLabel="Remove image"
          onclick={handleDelete}
          {isDisabled}
          theme="error"
          class="absolute top-2 right-2 z-10"
          size="medium"
        ></Button>

        <!-- Over the image's foot, inside the area, so nothing around it moves. -->
        {#if shown_error}
          <p
            id={error_id}
            class="pointer-events-none absolute inset-x-2 bottom-2 z-10 rounded-md bg-background-100 px-3 py-1.5 text-sm text-error shadow-xs"
          >
            {shown_error}
          </p>
        {/if}
      </div>
    {/if}
  </div>

  {#if preview_url && showZoomControls}
    <div class="flex items-center gap-4" transition:fade>
      <Range
        min={min_scale}
        max={3}
        step={0.01}
        value={scale}
        onchange={handleScaleChange}
        oninput={handleScaleChange}
        {isDisabled}
      />
    </div>
  {/if}
</div>
