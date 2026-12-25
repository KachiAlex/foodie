import { useEffect } from "react";

const DEFAULT_TITLE = "ChopVela - Authentic Home-Cooked Meals from Local Chefs";
const DEFAULT_DESC =
  "Discover and order authentic, freshly prepared home-cooked meals from talented chefs in your neighborhood. ChopVela connects you with real food and real people.";

export function usePageMeta(title?: string, description?: string) {
  useEffect(() => {
    document.title = title ? `${title} | ChopVela` : DEFAULT_TITLE;
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", description || DEFAULT_DESC);
    return () => {
      document.title = DEFAULT_TITLE;
      const m = document.querySelector('meta[name="description"]');
      if (m) m.setAttribute("content", DEFAULT_DESC);
    };
  }, [title, description]);
}
