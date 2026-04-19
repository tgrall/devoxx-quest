import i18next from "i18next";
import en from "./locales/en.json";
import fr from "./locales/fr.json";
import it from "./locales/it.json";

const LANG_KEY = "devoxx-quest:lang";

/** Detect initial language: localStorage → browser → fallback to English */
function detectLanguage(): string {
  try {
    const stored = localStorage.getItem(LANG_KEY);
    if (stored && (stored === "en" || stored === "fr" || stored === "it")) return stored;
  } catch { /* noop */ }
  const nav = navigator.language?.slice(0, 2);
  if (nav === "fr") return "fr";
  if (nav === "it") return "it";
  return "en";
}

i18next.init({
  lng: detectLanguage(),
  fallbackLng: "en",
  initAsync: false,
  interpolation: { escapeValue: false },
  resources: {
    en: { translation: en },
    fr: { translation: fr },
    it: { translation: it },
  },
});

/** Shorthand for i18next.t() */
export const t = i18next.t.bind(i18next);

/** Current language code */
export function currentLanguage(): string {
  return i18next.language;
}

/**
 * Change the active language. Persists to localStorage.
 * Listen for changes with `onLanguageChanged()` / `offLanguageChanged()` in scenes.
 */
export async function changeLanguage(lng: string): Promise<void> {
  await i18next.changeLanguage(lng);
  try {
    localStorage.setItem(LANG_KEY, lng);
  } catch { /* noop */ }
}

/** Subscribe to language change events */
export function onLanguageChanged(cb: (lng: string) => void): void {
  i18next.on("languageChanged", cb);
}

export function offLanguageChanged(cb: (lng: string) => void): void {
  i18next.off("languageChanged", cb);
}

export default i18next;
