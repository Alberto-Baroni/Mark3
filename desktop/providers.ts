export const cloudProviders = {
  openai: {
    name: "OpenAI",
    base: "https://api.openai.com/v1",
    model: "gpt-4.1-mini",
  },
  anthropic: {
    name: "Claude (Anthropic)",
    base: "https://api.anthropic.com/v1",
    model: "claude-sonnet-5-6",
  },
};

export function cloudProvider(profile: string) {
  return profile === "openai" || profile === "anthropic"
    ? cloudProviders[profile]
    : undefined;
}
