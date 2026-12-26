<script lang="ts">
  import { untrack } from "svelte";
  import type { Snippet } from "svelte";
  import type { HTMLInputAttributes } from "svelte/elements";
  import ComboboxInput from "../autocomplete/ComboboxInput.svelte";
  import InputCaption from "./Caption.svelte";
  import Checkbox from "./Checkbox.svelte";
  import DateInput from "./Date.svelte";
  import FileInput from "./File.svelte";
  import ImageInput from "./Image.svelte";
  import InputWrapper from "./InputWrapper.svelte";
  import InputLabel from "./Label.svelte";
  import NumberInput from "./Number.svelte";
  import OtpInput from "./OTP.svelte";
  import Radio from "./Radio.svelte";
  import Range from "./Range.svelte";
  import RichTextarea from "./RichTextarea.svelte";
  import Select from "./Select.svelte";
  import StepperInput from "./Stepper.svelte";
  import Switch from "./Switch.svelte";
  import TagInput from "./Tag.svelte";
  import TextInput from "./Text.svelte";
  import TextareaInput from "./Textarea.svelte";
  import TimeInput from "./Time.svelte";
  import TypeaheadInput from "./Typeahead.svelte";
  import type { FormFieldWidth } from "./types.d.ts";

  type InputType =
    | "text"
    | "number"
    | "stepper"
    | "email"
    | "password"
    | "secret"
    | "select"
    | "tag"
    | "date"
    | "time"
    | "checkbox"
    | "combobox"
    | "radio"
    | "switch"
    | "image"
    | "file"
    | "typeahead"
    | "otp"
    | "range"
    | "textarea"
    | "richtext";

  type InputProps = {
    id?: string;
    type?: InputType;
    /** Text input height and corner radius. */
    controlSize?: "small" | "medium" | "large" | "xlarge";
    label?: string;
    /** What the last Save found. It goes as the next Save starts, and after 5 s. */
    error?: string;
    /**
     * An error worked out from the field's own value or its neighbours, such as a schedule that
     * doesn't fit. It shows for as long as it is set: neither a Save start nor the 5 s timer hides
     * it. A save's `error` shows over it for its 5 s.
     */
    standingError?: string;
    value?: any;
    defaultValue?: any;
    query?: string;
    checked?: boolean;
    defaultChecked?: boolean;
    submissionValue?: string | number | boolean | null;
    group?: any;
    caption?: string;
    isLoading?: boolean;
    isDisabled?: boolean;
    isFocused?: boolean;
    isNumeric?: boolean;
    length?: number;
    placeholder?: string;
    autocomplete?: HTMLInputAttributes["autocomplete"];
    boolean?: boolean;
    /** Default is `true` */
    showErrorLabel?: boolean;
    /**
     * With `showErrorLabel` off, the id of the element that shows this field's error instead, such
     * as a summary above a group of fields. The control names it as its description while the error
     * shows.
     */
    errorSummaryId?: string;
    options?: any[];
    resetOptions?: { value: any; label: string };
    class?: string;
    onselect?: (...args: any[]) => any;
    units?: string;
    /** A stepper's words in place of values, such as `{ 0: "Off" }`. */
    valueLabels?: Record<number, string>;
    /** Why a stepper's − is off at its least, over − alone. See the StepperInput API. */
    decreaseReason?: string;
    /** Why a stepper's + is off at its most, over + alone. See the StepperInput API. */
    increaseReason?: string;
    /**
     * A number for number, stepper and range fields; "HH:mm" for a time field; a Date for a date
     * field, whose calendar shows the days past it disabled.
     */
    min?: number | string | Date;
    max?: number | string | Date;
    /** Default is `4` */
    rows?: number;
    step?: number;
    /** Default is `256` */
    cropSize?: number;
    /** Default is `10` */
    maxMb?: number;
    /** Default is `"circle"` */
    thumb?: "circle" | "rectangle";
    /** Default is `["image/jpeg", "image/png", "image/webp"]` */
    fileTypes?: Array<`image/${string}`>;
    /** Default is `".json,.csv"` */
    accept?: string;
    /** File object for file input type. Default is `null` */
    file?: File | null;
    /** Default is `"vertical"` */
    orientation?: "horizontal" | "vertical";
    onlyUseOptions?: boolean;
    /** Default is `"days"` */
    dateView?: "days" | "months" | "years";
    /** Default is `["days", "months", "years"]` */
    dateAllowedViews?: ("days" | "months" | "years")[];
    /** Default is `[]` */
    datePresets?: { label: string; value: Date }[];
    /** Twelfths of the form row this field takes. Unset, the field keeps its own row. */
    width?: FormFieldWidth;
    /** Select only: renders before each option's label (see Select's `leading`). */
    leading?: Snippet<[any]>;
    children?: Snippet;
  };

  const generated_id = $props.id();

  type Props = InputProps & Record<string, any>;

  let {
    id = generated_id,
    type = "text" as InputType,
    label = $bindable(""),
    error = $bindable(""),
    standingError = "",
    value = $bindable(),
    defaultValue = undefined,
    query = $bindable(""),
    checked = $bindable(),
    defaultChecked = undefined,
    group = $bindable(false),
    caption = $bindable(""),
    isLoading = $bindable(false),
    isDisabled = $bindable(false),
    isFocused = $bindable(false),
    isNumeric = false,
    length = 6,
    onselect = undefined,
    placeholder = $bindable(""),
    options = $bindable([]),
    class: classes = "",
    showErrorLabel = true,
    errorSummaryId = undefined,
    onlyUseOptions = false,
    thumb = "circle",
    dateView = "days",
    dateAllowedViews = ["days", "months", "years"],
    orientation = "vertical",
    datePresets = [],
    rows = 4,
    min = undefined,
    max = undefined,
    step = undefined,
    units = "",
    valueLabels = undefined,
    decreaseReason = undefined,
    increaseReason = undefined,
    fileTypes = ["image/jpeg", "image/png", "image/webp"],
    accept = ".json,.csv",
    file = $bindable(null),
    cropSize = 256,
    maxMb = 10,
    resetOptions,
    width = undefined,
    children,
    ...props
  }: Props = $props();

  untrack(() => {
    if (
      value === undefined &&
      !["number", "stepper", "select", "date", "checkbox", "radio", "switch"].includes(type)
    ) {
      value = "";
    }

    if (type === "tag" && !Array.isArray(value)) {
      value = [];
    }

    if (type === "checkbox" && checked === undefined) checked = defaultChecked ?? false;
    if (type === "checkbox" && !Array.isArray(value) && Array.isArray(options)) {
      const has_listed_values = Boolean(
        options.length || (Array.isArray(defaultValue) && defaultValue.length)
      );

      let initial_value: unknown[] = [];

      if (has_listed_values && Array.isArray(defaultValue)) initial_value = [...defaultValue];
      else if (!has_listed_values && checked) initial_value = [id];

      value = initial_value;
    }
  });

  // The control shows the save's error while it lasts, then a standing error that still holds. It
  // writes only the save's error, so a Save start or the 5 s timer leaves the standing one shown.
  const getShownError = () => error || standingError;
  const setError = (next: string) => {
    error = next;
  };
</script>

<!-- A stepper grows past a narrow width to keep room for its value; its wrapper grows with it. -->
<InputWrapper {id} class={type === "stepper" ? `min-w-min ${classes}` : classes} {width}>
  {#if type === "checkbox" && orientation === "horizontal"}
    <Checkbox
      {id}
      {label}
      bind:error={getShownError, setError}
      bind:options
      bind:value
      bind:checked
      {defaultValue}
      {defaultChecked}
      {isDisabled}
      {isFocused}
      {showErrorLabel}
      orientation="horizontal"
      {...props}
    />
  {:else if type === "switch"}
    <div class="flex flex-row justify-between">
      <InputLabel bind:label bind:error {standingError} {showErrorLabel} {errorSummaryId} />
      <Switch
        {id}
        bind:error={getShownError, setError}
        bind:value
        bind:checked
        {defaultChecked}
        bind:isLoading
        {isDisabled}
        {isFocused}
        {...props}
      />
    </div>
    <InputCaption bind:caption class="mt-1 w-full" />
  {:else if type === "range"}
    <div class="flex flex-row items-center justify-between">
      <InputLabel bind:label bind:error {standingError} {showErrorLabel} {errorSummaryId} />
      <div class="space-x-1 flex flex-row items-center">
        <p class="font-medium text-gray-900">{value}</p>
        <span class="text-xs text-gray-600">{units}</span>
      </div>
    </div>
  {:else if (label || error || standingError) && type !== "checkbox" && type !== "radio"}
    <InputLabel bind:label bind:error {standingError} {showErrorLabel} {errorSummaryId} />
  {/if}

  {#if type === "select"}
    <Select
      reset={resetOptions}
      {id}
      type="select"
      bind:value
      {defaultValue}
      bind:error={getShownError, setError}
      bind:isLoading
      bind:options
      {isFocused}
      {isDisabled}
      {children}
      {...props}
    />
  {:else if type === "combobox"}
    <ComboboxInput
      {id}
      items={options}
      bind:value
      bind:query
      bind:error={getShownError, setError}
      bind:isLoading
      {isFocused}
      {isDisabled}
      {placeholder}
      footer={children}
      {onselect}
      {...props}
    />
  {:else if type === "tag"}
    <TagInput
      type="tag"
      {id}
      bind:value
      bind:error={getShownError, setError}
      bind:isLoading
      bind:options
      {isFocused}
      {isDisabled}
      {placeholder}
      {onlyUseOptions}
      {children}
      {...props}
    />
  {:else if type === "number"}
    <NumberInput
      {id}
      bind:value
      bind:error={getShownError, setError}
      bind:isLoading
      {isFocused}
      {isDisabled}
      {placeholder}
      min={typeof min === "number" ? min : undefined}
      max={typeof max === "number" ? max : undefined}
      {step}
      {children}
      {...props}
    />
  {:else if type === "stepper"}
    <StepperInput
      {id}
      bind:value
      bind:error={getShownError, setError}
      bind:isLoading
      {isFocused}
      {isDisabled}
      {label}
      {placeholder}
      min={typeof min === "number" ? min : undefined}
      max={typeof max === "number" ? max : undefined}
      {step}
      {units}
      {valueLabels}
      {decreaseReason}
      {increaseReason}
      {...props}
    />
  {:else if type === "date"}
    <DateInput
      {id}
      bind:error={getShownError, setError}
      bind:value
      {defaultValue}
      {isFocused}
      {isDisabled}
      bind:isLoading
      {placeholder}
      allowedViews={dateAllowedViews}
      presets={datePresets}
      view={dateView}
      min={min instanceof Date ? min : undefined}
      max={max instanceof Date ? max : undefined}
      {children}
      {...props}
    />
  {:else if type === "time"}
    <TimeInput
      {id}
      bind:error={getShownError, setError}
      bind:value
      {isDisabled}
      min={typeof min === "string" ? min : undefined}
      max={typeof max === "string" ? max : undefined}
      {...props}
    />
  {:else if type === "otp"}
    <OtpInput
      {id}
      bind:error={getShownError, setError}
      bind:value
      {isFocused}
      {isDisabled}
      {isNumeric}
      {length}
      bind:isLoading
      {placeholder}
      {children}
      {...props}
    />
  {:else if type === "range"}
    <Range
      {id}
      bind:value
      bind:error={getShownError, setError}
      {isFocused}
      {isDisabled}
      {...props}
      min={typeof min === "number" ? min : undefined}
      max={typeof max === "number" ? max : undefined}
      {step}
      {thumb}
    />
  {:else if type === "checkbox" && orientation !== "horizontal"}
    <Checkbox
      {id}
      {label}
      bind:error={getShownError, setError}
      bind:options
      bind:value
      bind:checked
      {defaultValue}
      {defaultChecked}
      {isDisabled}
      {isFocused}
      {showErrorLabel}
      {orientation}
      {children}
      {...props}
    />
  {:else if type === "radio"}
    <Radio
      {id}
      {label}
      bind:error={getShownError, setError}
      bind:options
      bind:value
      {defaultValue}
      {isDisabled}
      {isFocused}
      {showErrorLabel}
      {...props}
    />
  {:else if type === "image"}
    <ImageInput {id} bind:value {fileTypes} {maxMb} {cropSize} {label} />
  {:else if type === "file"}
    <FileInput {id} bind:file {accept} {maxMb} {label} {isDisabled} />
  {:else if type === "typeahead"}
    <TypeaheadInput
      {id}
      bind:options
      bind:error={getShownError, setError}
      bind:value
      {isFocused}
      {isDisabled}
      bind:isLoading
      {placeholder}
      {children}
      {onselect}
      {...props}
    />
  {:else if type === "richtext"}
    <RichTextarea
      {id}
      bind:error={getShownError, setError}
      bind:value
      {isDisabled}
      {placeholder}
      {rows}
      {...props}
    />
  {:else if type === "textarea"}
    <TextareaInput
      {id}
      bind:error={getShownError, setError}
      bind:value
      {isFocused}
      {isDisabled}
      bind:isLoading
      {placeholder}
      {rows}
      {children}
      {...props}
    />
  {:else if type !== "checkbox" && type !== "switch"}
    <TextInput
      {id}
      {type}
      bind:error={getShownError, setError}
      bind:value
      {isFocused}
      {isDisabled}
      bind:isLoading
      {placeholder}
      {children}
      {...props}
    />
  {/if}

  {#if caption && type !== "switch"}
    <InputCaption bind:caption class="w-full" />
  {/if}
</InputWrapper>
