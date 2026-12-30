import { english } from "./english";

export type Language = "it" | "en";
export type Preference = Language | "system";
export let language: Language = "it";

export function resolveLanguage(system: string, preference: Preference): Language {
  if (preference !== "system") return preference;
  return /^it(?:[-_]|$)/i.test(system) ? "it" : "en";
}

export function setLanguage(value: Language) {
  language = value;
}

export function ui(text: string): string {
  return language === "en" && Object.hasOwn(english, text) ? english[text] : text;
}
