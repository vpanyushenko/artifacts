export type GridAnimatedTone =
  "primary" | "gray100" | "gray200" | "gray300" | "gray400" | "gray500";

export type GridAnimatedHoverContext = {
  column: readonly GridAnimatedTone[];
  columnIndex: number;
  columnCount: number;
  rowCount: number;
};

export type GridAnimatedHoverAnimation = (
  context: Readonly<GridAnimatedHoverContext>
) => readonly GridAnimatedTone[];
