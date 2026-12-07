import type { QuestionAnalysis } from "@/lib/router/agent-router";

export interface VerificationResult {
  passed: boolean;
  confidence: "high" | "medium" | "low";
  issues: string[];
  correctionHint?: string;
  verificationTimeMs: number;
}

/**
 * Safely evaluate simple arithmetic expressions like "347 * 28" or "15% of 240"
 * without using eval().
 */
function tryComputeDeterministicMath(question: string): number | null {
  const pctMatch = /(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)/i.exec(question);
  if (pctMatch) {
    const pct = parseFloat(pctMatch[1]);
    const base = parseFloat(pctMatch[2]);
    if (!Number.isNaN(pct) && !Number.isNaN(base)) {
      return Number(((pct / 100) * base).toFixed(6));
    }
  }

  const binMatch =
    /(?:^|[^\d.])(\d+(?:\.\d+)?)\s*([\+\-\*\/])\s*(\d+(?:\.\d+)?)(?:[^\d.]|$)/.exec(
      question,
    );
  if (binMatch) {
    const a = parseFloat(binMatch[1]);
    const op = binMatch[2];
    const b = parseFloat(binMatch[3]);
    if (!Number.isNaN(a) && !Number.isNaN(b)) {
      if (op === "+") return Number((a + b).toFixed(6));
      if (op === "-") return Number((a - b).toFixed(6));
      if (op === "*") return Number((a * b).toFixed(6));
      if (op === "/" && b !== 0) return Number((a / b).toFixed(6));
    }
  }

  return null;
}

/**
 * Lightweight, evidence-based verification of an AI response.
 * Checks completeness, malformed outputs, deterministic math consistency,
 * and unsupported web-search claims.
 */
export function verifyAnswer(options: {
  question: string;
  answer: string;
  analysis: QuestionAnalysis;
  webSearchUsed: boolean;
  hasDocuments: boolean;
}): VerificationResult {
  const start = Date.now();
  const { question, answer, analysis, webSearchUsed, hasDocuments } = options;
  const issues: string[] = [];
  const trimmed = answer.trim();

  if (!trimmed || trimmed.length < 2) {
    return {
      passed: false,
      confidence: "low",
      issues: ["Response was empty."],
      correctionHint: "Provide a complete, direct answer to the user's question.",
      verificationTimeMs: Date.now() - start,
    };
  }

  // Check for ungrounded web-search claims when no web search was executed
  if (
    !webSearchUsed &&
    /\b(i searched the web|according to my live web search|i browsed the internet)\b/i.test(
      trimmed,
    )
  ) {
    issues.push("Claimed live web search when no search was performed.");
  }

  // Deterministic math consistency check
  if (analysis.requiresCalculation) {
    const expected = tryComputeDeterministicMath(question);
    if (expected !== null) {
      const normalizedAnswer = trimmed.replace(/,/g, "");
      const expectedStr = String(expected);
      const expectedInt = Number.isInteger(expected)
        ? String(expected)
        : expected.toFixed(2).replace(/\.?0+$/, "");

      if (
        !normalizedAnswer.includes(expectedStr) &&
        !normalizedAnswer.includes(expectedInt)
      ) {
        issues.push(
          `Calculated value ${expectedStr} was not found in the response.`,
        );
        return {
          passed: false,
          confidence: "low",
          issues,
          correctionHint: `Double-check your arithmetic. Ensure the exact calculation result (${expectedStr}) is verified and clearly stated.`,
          verificationTimeMs: Date.now() - start,
        };
      }
    }
  }

  // Relevance check for non-trivial questions
  if (analysis.complexity !== "low" && trimmed.length < 15) {
    issues.push("Response appears overly brief or incomplete for a complex query.");
  }

  let confidence: "high" | "medium" | "low" = "high";
  if (issues.length > 0) {
    confidence = "low";
  } else if (
    (analysis.needsWebResearch && !webSearchUsed) ||
    (hasDocuments && !/source|page|sheet|document|section/i.test(trimmed))
  ) {
    confidence = "medium";
  }

  return {
    passed: issues.length === 0,
    confidence,
    issues,
    verificationTimeMs: Date.now() - start,
  };
}
