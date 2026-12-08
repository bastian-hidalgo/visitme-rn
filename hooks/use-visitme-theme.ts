import { VisitmeTheme, VisitmeThemes } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";

export function useVisitmeTheme(): VisitmeTheme {
  const scheme = useColorScheme();
  return scheme === "dark" ? VisitmeThemes.dark : VisitmeThemes.light;
}
