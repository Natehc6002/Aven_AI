import assert from "node:assert/strict";
import { analyzeQuestion, selectModelWithRouter } from "../lib/router/agent-router.ts";

const mockModels = [
  {
    id: "groq:qwen/qwen3.8-27b",
    modelId: "qwen/qwen3.8-27b",
    displayName: "Qwen 3.8 27B (Groq)",
    provider: "groq",
    providerName: "Groq",
    pricing: "free-tier",
    contextWindow: 131072,
    capabilities: { streaming: true, vision: false, toolCalling: true },
    available: true,
  },
  {
    id: "groq:openai/gpt-oss-120b",
    modelId: "openai/gpt-oss-120b",
    displayName: "GPT-OSS 120B (Groq)",
    provider: "groq",
    providerName: "Groq",
    pricing: "free-tier",
    contextWindow: 131072,
    capabilities: { streaming: true, vision: false, toolCalling: true },
    available: true,
  },
  {
    id: "gemini:gemini-3.5-flash",
    modelId: "gemini-3.5-flash",
    displayName: "Gemini 3.5 Flash",
    provider: "gemini",
    providerName: "Google Gemini",
    pricing: "free-tier",
    contextWindow: 1048576,
    capabilities: { streaming: true, vision: true, toolCalling: true },
    available: true,
  },
];

// 1. Simple greeting -> fast Qwen 3.8 27B, no web research
const simple = analyzeQuestion({ text: "hi", hasImages: false, hasDocuments: false });
assert.equal(simple.taskType, "simple");
assert.equal(simple.needsWebResearch, false);
const simplePick = selectModelWithRouter({
  mode: "auto",
  models: mockModels,
  analysis: simple,
  freeMode: true,
  hasImages: false,
  autoFallback: true,
  voiceMode: true,
  metrics: [],
  fallbackOrder: ["groq", "gemini"],
});
assert.equal(simplePick.selectedModel.id, "groq:qwen/qwen3.8-27b");

// 2. Coding -> GPT-OSS 120B
const coding = analyzeQuestion({
  text: "Write a TypeScript debounce function",
  hasImages: false,
  hasDocuments: false,
});
assert.equal(coding.taskType, "coding");
const codingPick = selectModelWithRouter({
  mode: "auto",
  models: mockModels,
  analysis: coding,
  freeMode: true,
  hasImages: false,
  autoFallback: true,
  metrics: [],
  fallbackOrder: ["groq", "gemini"],
});
assert.equal(codingPick.selectedModel.id, "groq:openai/gpt-oss-120b");

// 3. Vision -> selects vision-capable model only
const vision = analyzeQuestion({
  text: "What is in this screenshot?",
  hasImages: true,
  hasDocuments: false,
});
assert.equal(vision.taskType, "vision");
const visionPick = selectModelWithRouter({
  mode: "auto",
  models: mockModels,
  analysis: vision,
  freeMode: true,
  hasImages: true,
  autoFallback: true,
  metrics: [],
  fallbackOrder: ["groq", "gemini"],
});
assert.equal(visionPick.selectedModel.capabilities.vision, true);
assert.equal(visionPick.selectedModel.id, "gemini:gemini-3.5-flash");

// 4. Live weather -> triggers web research
const weather = analyzeQuestion({
  text: "What is the weather in Bangalore today?",
  hasImages: false,
  hasDocuments: false,
});
assert.equal(weather.needsWebResearch, true);

console.log("Router unit tests passed (4/4).");
