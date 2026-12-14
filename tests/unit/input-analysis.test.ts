import { describe, expect, it } from "vitest";
import { analyzeInput } from "@/lib/agents/input-analysis";

describe("input analysis", () => {
  it("classifies a single word", () => {
    expect(analyzeInput("  portfolio ").kind).toBe("single_word");
  });
  it("classifies a short idea and a detailed request", () => {
    expect(analyzeInput("landing page for my turf booking business").kind).toBe("short_idea");
    expect(analyzeInput(Array(40).fill("word").join(" ")).kind).toBe("detailed_request");
  });
  it("recognises an existing prompt", () => {
    const p = "You are a senior copywriter. Act as my editor.\n## Constraints\nDo not include emojis. Output format: markdown.";
    expect(analyzeInput(p).kind).toBe("existing_prompt");
  });
  it("recognises code", () => {
    expect(analyzeInput("```ts\nconst x = () => {\n  return 1;\n}\n```").kind).toBe("code");
  });
  it("detects Tamil, Tanglish and mixed input", () => {
    expect(analyzeInput("எனக்கு ஒரு இணையதளம் வேண்டும்").language).toBe("ta");
    expect(analyzeInput("enaku oru website venum romba simple ah irukanum").language).toBe("tanglish");
    expect(analyzeInput("website for my shop, எனக்கு simple design venum please make it fast").language).toBe("mixed");
    expect(analyzeInput("build a website for my bakery").language).toBe("en");
  });
  it("extracts links", () => {
    expect(analyzeInput("match the style of https://example.com/about and https://example.com/about").urls).toEqual(["https://example.com/about"]);
  });
});
