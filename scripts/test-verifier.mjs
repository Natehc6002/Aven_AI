import assert from "node:assert/strict";
import { analyzeQuestion } from "../lib/router/agent-router.ts";
import { verifyAnswer } from "../lib/verification/verifier.ts";

// 1. Valid math calculation passes
const mathAnalysis = analyzeQuestion({
  text: "Calculate 347 * 28",
  hasImages: false,
  hasDocuments: false,
});
const mathPass = verifyAnswer({
  question: "Calculate 347 * 28",
  answer: "347 * 28 = 9716.",
  analysis: mathAnalysis,
  webSearchUsed: false,
  hasDocuments: false,
});
assert.equal(mathPass.passed, true);
assert.equal(mathPass.confidence, "high");

// 2. Wrong math calculation is caught
const mathFail = verifyAnswer({
  question: "Calculate 347 * 28",
  answer: "The answer is 9000.",
  analysis: mathAnalysis,
  webSearchUsed: false,
  hasDocuments: false,
});
assert.equal(mathFail.passed, false);
assert.equal(mathFail.confidence, "low");

// 3. Ungrounded web-search claim is caught
const simpleAnalysis = analyzeQuestion({
  text: "Tell me about React",
  hasImages: false,
  hasDocuments: false,
});
const webClaimFail = verifyAnswer({
  question: "Tell me about React",
  answer: "According to my live web search, React is a UI library.",
  analysis: simpleAnalysis,
  webSearchUsed: false,
  hasDocuments: false,
});
assert.equal(webClaimFail.passed, false);

// 4. Empty output fails
const emptyFail = verifyAnswer({
  question: "Hi",
  answer: "   ",
  analysis: simpleAnalysis,
  webSearchUsed: false,
  hasDocuments: false,
});
assert.equal(emptyFail.passed, false);

console.log("Verifier unit tests passed (4/4).");
