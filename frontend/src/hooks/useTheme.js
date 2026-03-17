import { useMemo } from "react";

import { getThemeFromCss } from "../lib/theme";

export function useTheme() {
  return useMemo(() => getThemeFromCss(), []);
}
