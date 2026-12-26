import type { ZodType } from "zod";

export type FormData<T> = {
  [P in keyof T]: {
    value: T[P];
    schema: ZodType<any>;
    error: string;
  };
};

export type ExtractValues<T> = {
  [P in keyof T]: T[P] extends { value: infer V } ? V : never;
};

export type Color =
  | "blue"
  | "red"
  | "amber"
  | "green"
  | "teal"
  | "purple"
  | "pink"
  | "gray"
  | "lime"
  | "indigo"
  | "fuchsia"
  | "orange";

/** A badge's color: the palette, plus the theme's `primary`. */
export type BadgeColor = Color | "primary";

/** A badge's style, as a Button's: `solid`, `soft` (a chip's tint), `outline` or `ghost`. */
export type BadgeTheme = "solid" | "soft" | "outline" | "ghost";

/** A chart series color: the palette, plus `ink` (the main measured line) and `primary`. */
export type SeriesColor = Color | "ink" | "primary";

/** `primary` is the theme accent, the default for chips a person adds (a tag input's values). */
export type ChipColor =
  | "primary"
  | "gray"
  | "green"
  | "red"
  | "amber"
  | "blue"
  | "teal"
  | "purple"
  | "pink"
  | "lime"
  | "indigo"
  | "fuchsia"
  | "orange";

export type BannerColor = "gray" | "green" | "red" | "amber" | "blue" | "purple";

export type FormDraftValue =
  string | number | boolean | null | FormDraftValue[] | { [key: string]: FormDraftValue };
