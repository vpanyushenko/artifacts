import type { Snippet } from "svelte";
import type {
  DOMAttributes,
  HTMLAttributes,
  HTMLInputAttributes,
  HTMLSelectAttributes,
  HTMLTextareaAttributes
} from "svelte/elements";

export interface CaptionProps {
  caption?: string;
  children?: Snippet;
  class?: string;
}

export interface LabelProps {
  error?: string;
  /**
   * An error worked out from the field's own value or its neighbours, such as a schedule that
   * doesn't fit. It shows for as long as it is set: neither a Save start nor the 5 s timer hides
   * it. A save's `error` shows over it for its 5 s.
   */
  standingError?: string;
  label?: string;
  children?: Snippet;
  class?: string;
  showErrorLabel?: boolean;
  /**
   * With `showErrorLabel` off, the id of the element that shows this field's error instead, such as
   * a summary above a group of fields. The field's control names it as its description while the
   * error shows.
   */
  errorSummaryId?: string;
  /**
   * The id of the field this labels, when no Input around it gives one. Its error line takes
   * `${id}-error`.
   */
  id?: string;
}

/**
 * Twelfths of a form row a field takes. Fields share a row in markup order while their widths fit
 * in 12; under a 480px form every field takes the full row.
 */
export type FormFieldWidth =
  "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "11" | "12";

export interface RootInputComponentProps {
  id?: string;
  children?: Snippet;
  class?: string;
  /** Twelfths of the form row this field takes. Unset, the field keeps its own row. */
  width?: FormFieldWidth;
}

export type OptionObject<T extends string | number> = {
  value: T;
  label: string;
  caption?: string;
  disabled?: boolean;
};

export type TagOptionObject = OptionObject<string> & {
  tooltip?: string;
  color?: import("../../utils/types.d.ts").ChipColor;
};

export interface SelectProps<T extends string | number = string> extends Omit<
  HTMLSelectAttributes,
  "class" | "defaultValue" | "defaultvalue" | "disabled" | "id" | "multiple" | "type" | "value"
> {
  id?: string;
  error?: string;
  children?: Snippet;
  class?: string;
  type?: "select";
  controlSize?: "small" | "medium" | "large" | "xlarge";
  background?: "default" | "transparent";
  value?: T;
  defaultValue?: T;
  multiple?: never;
  isFocused?: boolean;
  isLoading?: boolean;
  isDisabled?: boolean;
  options?: T[] | OptionObject<T>[];
  reset?: T | OptionObject<T>;
  /**
   * Renders before an option's label: on the closed select for the chosen option, and on each
   * option in the open list where the browser supports the customizable select. Receives the option
   * object as passed, so it can read any other field the option carries. Render nothing to leave an
   * option without one.
   */
  leading?: Snippet<[any]>;
}

export interface TextProps
  extends DOMAttributes<HTMLInputElement>, HTMLAttributes<HTMLInputElement>, HTMLInputAttributes {
  id?: string;
  error?: string;
  children?: Snippet;
  class?: string;
  /**
   * `password` is the browser's credential for THIS site, and makes it offer to save one. Use
   * `secret` for a value that is merely hidden, such as an API key or an access code.
   */
  type?: "text" | "email" | "password" | "secret";
  controlSize?: "small" | "medium" | "large" | "xlarge";
  value: string;
  placeholder?: string;
  isFocused?: boolean;
  isLoading?: boolean;
  isDisabled?: boolean;
}

export interface TextareaProps extends Omit<
  HTMLTextareaAttributes,
  "class" | "disabled" | "id" | "placeholder" | "rows" | "value"
> {
  id?: string;
  error?: string;
  children?: Snippet;
  class?: string;
  value: string;
  rows?: number;
  placeholder?: string;
  isFocused?: boolean;
  isLoading?: boolean;
  isDisabled?: boolean;
}

export interface OtpInputProps
  extends DOMAttributes<HTMLDivElement>, HTMLAttributes<HTMLDivElement> {
  id?: string;
  error?: string;
  children?: Snippet;
  class?: string;
  type?: "otp";
  value: string;
  length?: number;
  placeholder?: string;
  isFocused?: boolean;
  isNumeric?: boolean;
  isLoading?: boolean;
  isDisabled?: boolean;
  /**
   * Fires once per distinct complete code, so a paste or the final keystroke can submit without a
   * separate tap. Re-editing a digit and completing the code again fires with the new value; the
   * same value never fires twice.
   */
  oncomplete?: (value: string) => void;
}

export interface NumberProps extends Omit<
  HTMLInputAttributes,
  "class" | "id" | "max" | "min" | "placeholder" | "step" | "type" | "value"
> {
  id?: string;
  ref?: HTMLInputElement;
  error?: string;
  label?: string;
  children?: Snippet;
  class?: string;
  type?: "number";
  value?: number;
  placeholder?: string;
  isFocused?: boolean;
  isLoading?: boolean;
  isDisabled?: boolean;
  min?: number;
  max?: number;
  step?: number | "any";
}

export interface StepperInputProps extends Omit<NumberProps, "step" | "type"> {
  type?: "stepper";
  step?: number;
  /** Shown after the number inside the field, such as "GB" or "%". */
  units?: string;
  /**
   * Words shown in place of values, such as `{ 0: "Off" }`: the field reads the word, unit and all,
   * and screen readers hear it. Typing still shows the number.
   */
  valueLabels?: Record<number, string>;
  /**
   * Why − is off once the value is at its least, such as "At its least", in a tooltip over − alone.
   * While the whole stepper is off, the reason around it (a Tooltip) shows instead.
   */
  decreaseReason?: string;
  /** Why + is off once the value is at its most, such as "At its most", in a tooltip over + alone. */
  increaseReason?: string;
  /**
   * Small is 24px, a small Button's height, with 24px step buttons and a text-sm value, for a row
   * of a dense settings screen. Large and xlarge, which Input hands every type, draw as medium.
   * Default is `"medium"`
   */
  controlSize?: "small" | "medium" | "large" | "xlarge";
}

export interface CheckboxGroupProps<T extends string | number = string> extends Omit<
  HTMLInputAttributes,
  "checked" | "class" | "defaultChecked" | "defaultchecked" | "disabled" | "id" | "type" | "value"
> {
  id?: string;
  error?: string;
  label?: string;
  showErrorLabel?: boolean;
  children?: Snippet;
  class?: string;
  type?: "checkbox";
  value?: T[];
  defaultValue?: T[];
  checked?: never;
  isDisabled?: boolean;
  isFocused?: boolean;
  orientation?: "horizontal" | "vertical";
  options?: T[] | OptionObject<T>[];
}

export interface CheckboxProps<T extends string | number = string> extends Omit<
  HTMLInputAttributes,
  "checked" | "class" | "defaultChecked" | "defaultchecked" | "disabled" | "id" | "type" | "value"
> {
  id?: string;
  error?: string;
  label?: string;
  showErrorLabel?: boolean;
  children?: Snippet;
  class?: string;
  type?: "checkbox";
  value?: T[];
  checked?: boolean;
  defaultChecked?: boolean;
  isDisabled?: boolean;
  isFocused?: boolean;
  orientation?: "horizontal" | "vertical";
  options?: T[];
}

export interface TagInputProps extends DOMAttributes<HTMLTextAreaElement> {
  id?: string;
  error?: string;
  children?: Snippet;
  class?: string;
  type?: "tag";
  value: string[];
  placeholder?: string;
  isFocused?: boolean;
  isLoading?: boolean;
  isDisabled?: boolean;
  options?: (string | TagOptionObject)[];
  onlyUseOptions?: boolean;
}

export interface TypeaheadInputProps extends Omit<DOMAttributes<HTMLInputElement>, "onselect"> {
  id?: string;
  error?: string;
  children?: Snippet;
  class?: string;
  type?: "typeahead";
  value: string;
  textarea?: string;
  placeholder?: string;
  autocomplete?: HTMLInputAttributes["autocomplete"];
  isFocused?: boolean;
  isLoading?: boolean;
  isDisabled?: boolean;
  onselect?: (
    value: number
  ) =>
    | { value: string; label: string }
    | false
    | null
    | undefined
    | Promise<{ value: string; label: string } | false | null | undefined>;
  options?: string[] | OptionObject<string>[];
}

export interface DateInputProps extends Omit<
  HTMLInputAttributes,
  | "class"
  | "defaultValue"
  | "defaultvalue"
  | "disabled"
  | "id"
  | "max"
  | "min"
  | "placeholder"
  | "type"
  | "value"
> {
  id?: string;
  error?: string;
  children?: Snippet;
  class?: string;
  type?: "date";
  value?: Date | string | null;
  defaultValue?: Date | string | null;
  placeholder?: string;
  isFocused?: boolean;
  isLoading?: boolean;
  isDisabled?: boolean;
  view?: "days" | "months" | "years";
  allowedViews?: ("days" | "months" | "years")[];
  presets?: { label: string; value: Date }[];
  /** The field's height, as a text field's. Left out, it keeps its standard 36px. */
  controlSize?: "small" | "medium" | "large" | "xlarge";
  /** The earliest day the calendar lets a person pick; earlier days show disabled. */
  min?: Date;
  /** The latest day the calendar lets a person pick; later days show disabled. */
  max?: Date;
}

export interface FileInputProps {
  selection?: "card" | "compact";
  caption?: string;
  id?: string;
  accept?: string;
  /** Maximum file size in MiB; null disables the picker size limit. */
  maxMb?: number | null;
  label?: string;
  isDisabled?: boolean;
  file: File | null;
}

export interface RangeInputProps extends Omit<
  HTMLInputAttributes,
  "class" | "disabled" | "id" | "max" | "min" | "step" | "type" | "value"
> {
  id?: string;
  error?: string;
  label?: string;
  children?: Snippet;
  class?: string;
  type?: "range";
  value: number;
  min?: number;
  max?: number;
  step?: number;
  isFocused?: boolean;
  isDisabled?: boolean;
  units?: string;
  thumb?: "circle" | "rectangle";
}

export interface SwitchInputProps extends Omit<
  HTMLInputAttributes,
  | "checked"
  | "class"
  | "defaultChecked"
  | "defaultchecked"
  | "disabled"
  | "id"
  | "size"
  | "type"
  | "value"
> {
  id?: string;
  error?: string;
  label?: string;
  children?: Snippet;
  class?: string;
  /**
   * "small" sits beside small buttons and in a small Table's rows: a 16 px track that takes 24 px
   * of height in a row, as they do, and is pressed anywhere in that.
   */
  size?: "small" | "medium";
  type?: "switch";
  value?: string | number | boolean | null;
  submissionValue?: string | number | boolean | null;
  checked?: boolean;
  defaultChecked?: boolean;
  isDisabled?: boolean;
  isFocused?: boolean;
  isLoading?: boolean;
}

export interface RadioGroupProps<T extends string | number = string> extends Omit<
  HTMLInputAttributes,
  "checked" | "class" | "defaultChecked" | "defaultchecked" | "disabled" | "id" | "type" | "value"
> {
  id?: string;
  error?: string;
  label?: string;
  showErrorLabel?: boolean;
  children?: Snippet;
  class?: string;
  type?: "radio";
  value?: T;
  defaultValue?: T;
  isDisabled?: boolean;
  isFocused?: boolean;
  options?: T[] | OptionObject<T>[];
}

export interface RadioCardGroupProps<T extends string | number = string> {
  id?: string;
  name?: string;
  form?: string;
  label?: string;
  error?: string;
  value?: T;
  defaultValue?: T;
  isDisabled?: boolean;
  class?: string;
  children?: Snippet;
}

export interface RadioCardOptionProps<T extends string | number = string> {
  value: T;
  label?: string;
  hint?: string;
  isDisabled?: boolean;
  class?: string;
  children?: Snippet;
}
