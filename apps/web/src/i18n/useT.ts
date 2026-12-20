import hinglish from "./hinglish.json";
import en from "./en.json";
import { useUiStore } from "@/store/uiStore";

type Dict = Record<string, string>;
const DICTS: Record<"hinglish" | "en", Dict> = { hinglish, en };

export type TKey = keyof typeof hinglish;

function format(s: string, vars?: Record<string, string | number>): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

/** Non-hook translator for code outside React (queue, toasts). */
export function t(key: TKey, vars?: Record<string, string | number>): string {
  const lang = useUiStore.getState().prefs.lang;
  return format(DICTS[lang][key] ?? DICTS.hinglish[key] ?? key, vars);
}

/** Hook translator: re-renders when the language toggle changes (design 2.2: copy swaps, fonts do not). */
export function useT() {
  const lang = useUiStore((s) => s.prefs.lang);
  return (key: TKey, vars?: Record<string, string | number>) =>
    format(DICTS[lang][key] ?? DICTS.hinglish[key] ?? key, vars);
}
