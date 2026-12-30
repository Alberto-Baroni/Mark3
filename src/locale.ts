import { english } from "./english";

// The Markdown worker receives the same locale as its parent via the worker name.
export const language = typeof window === "undefined"
  ? (self.name === "markdown-en" ? "en" : "it")
  : window.mark3.language;

export function ui(text: string): string {
  return language === "en" && Object.hasOwn(english, text) ? english[text] : text;
}
