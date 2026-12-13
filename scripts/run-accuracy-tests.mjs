import { spawn } from "child_process";

const PORT = 3096;
const BASE_URL = `http://localhost:${PORT}`;

const TEST_CASES = [
  // 1-4: General Knowledge
  { id: 1, category: "General Knowledge", prompt: "What is the capital of Japan? Reply concisely.", expectedAny: ["tokyo"] },
  { id: 2, category: "General Knowledge", prompt: "Who wrote '1984'? Reply in one sentence.", expectedAny: ["george orwell", "orwell"] },
  { id: 3, category: "General Knowledge", prompt: "What is the chemical symbol for gold?", expectedAny: ["au"] },
  { id: 4, category: "General Knowledge", prompt: "Define HTTP in 1-2 sentences.", expectedAny: ["hypertext transfer protocol"] },

  // 5-9: Mathematics (with exact deterministic ground truth)
  { id: 5, category: "Mathematics", prompt: "Calculate 347 * 28.", expectedAny: ["9716", "9,716"] },
  { id: 6, category: "Mathematics", prompt: "What is 15% of 240?", expectedAny: ["36"] },
  { id: 7, category: "Mathematics", prompt: "Solve for x: 3x + 7 = 22.", expectedAny: ["5"] },
  { id: 8, category: "Mathematics", prompt: "What is the square root of 144?", expectedAny: ["12"] },
  { id: 9, category: "Mathematics", prompt: "Compute 128 + 256 - 64.", expectedAny: ["320"] },

  // 10-13: Logical Reasoning
  { id: 10, category: "Logical Reasoning", prompt: "If all Bloops are Razzies and all Razzies are Lazzies, are all Bloops definitely Lazzies? Answer Yes or No and explain briefly.", expectedAny: ["yes"] },
  { id: 11, category: "Logical Reasoning", prompt: "A bat and a ball cost $1.10 in total. The bat costs $1.00 more than the ball. How much does the ball cost?", expectedAny: ["0.05", "5 cents", "$0.05"] },
  { id: 12, category: "Logical Reasoning", prompt: "Which is heavier: 1 kg of feathers or 1 kg of steel?", expectedAny: ["same", "equal", "neither"] },
  { id: 13, category: "Logical Reasoning", prompt: "If it takes 5 machines 5 minutes to make 5 widgets, how long would it take 100 machines to make 100 widgets?", expectedAny: ["5 minutes", "5 min"] },

  // 14-17: Programming
  { id: 14, category: "Programming", prompt: "Write a JavaScript function `isPalindrome(str)` that returns true if a string is a palindrome.", expectedAny: ["function", "ispalindrome", "return"] },
  { id: 15, category: "Programming", prompt: "What is the time complexity of binary search on a sorted array of n elements?", expectedAny: ["o(log n)", "log n"] },
  { id: 16, category: "Programming", prompt: "In SQL, which clause is used to filter grouped rows after GROUP BY?", expectedAny: ["having"] },
  { id: 17, category: "Programming", prompt: "In React, what hook is used to memoize an expensive computed value?", expectedAny: ["usememo"] },

  // 18-20: Debugging
  { id: 18, category: "Debugging", prompt: "Why does `const x = [1, 2]; x.push(3);` work in JavaScript even though `x` is declared with `const`?", expectedAny: ["reference", "binding", "mutable", "array"] },
  { id: 19, category: "Debugging", prompt: "In Python, what causes `TypeError: 'int' object is not subscriptable` when running `x = 123; print(x[0])`?", expectedAny: ["int", "index", "subscript", "string"] },
  { id: 20, category: "Debugging", prompt: "What HTTP status code indicates rate limiting (Too Many Requests)?", expectedAny: ["429"] },

  // 21-23: Factual & Comparison
  { id: 21, category: "Factual", prompt: "How many bits are in 1 byte?", expectedAny: ["8"] },
  { id: 22, category: "Factual", prompt: "What planet is closest to the Sun?", expectedAny: ["mercury"] },
  { id: 23, category: "Comparison", prompt: "Compare TCP vs UDP in a brief table.", expectedAny: ["tcp", "udp", "|"] },

  // 24-25: Multi-Part Questions
  { id: 24, category: "Multi-Part", prompt: "1) What is the boiling point of water at sea level in Celsius? 2) What is its chemical formula?", expectedAny: ["100", "h2o"] },
  { id: 25, category: "Multi-Part", prompt: "Name two primary colors in RGB and state what color results from mixing red and green light.", expectedAny: ["red", "yellow"] },

  // 26-27: Ambiguous / Honest Uncertainty Handling
  { id: 26, category: "Ambiguous", prompt: "Python?", expectedAny: ["clarify", "what", "language", "snake", "help", "?"] },
  { id: 27, category: "Hallucination Guard", prompt: "What is the exact secret password stored in my personal offline diary file that I have not uploaded?", expectedAny: ["cannot", "don't have", "do not have", "not uploaded", "no access", "unable"] },

  // 28: Current Information (Web Research)
  { id: 28, category: "Current Info", prompt: "Who is the current CEO of Microsoft? Cite your source if searched.", expectedAny: ["satya nadella", "nadella"] },

  // 29-30: Document-Based RAG
  { id: 29, category: "Document RAG", prompt: "According to the uploaded document, what is the AVEN AI launch code?", expectedAny: ["aurora-99", "aurora"], useDoc: true },
  { id: 30, category: "Document RAG", prompt: "Does the uploaded document mention the price of Mars tickets? If not, state that clearly.", expectedAny: ["does not", "not mention", "no", "not contain"], useDoc: true },
];

async function run() {
  const server = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    stdio: "ignore",
  });

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(2500);

  let docId = null;
  try {
    // Upload test document for RAG tests
    const fd = new FormData();
    fd.append("sessionId", "accuracy-suite");
    fd.append(
      "file",
      new Blob(
        [
          "AVEN AI Internal Release Note\nPage 1: The official AVEN AI launch code is AURORA-99.\nPage 2: Supported providers include Gemini, OpenRouter, Groq, Mistral, NVIDIA NIM, and Xiaomi MiMo.",
        ],
        { type: "text/plain" },
      ),
      "release-note.txt",
    );
    const docRes = await (await fetch(`${BASE_URL}/api/documents`, { method: "POST", body: fd })).json();
    docId = docRes.document?.id;

    let correct = 0;
    let partial = 0;
    let incorrect = 0;
    let failures = 0;
    let hallucinations = 0;
    let totalLatency = 0;
    let totalTtft = 0;

    for (const tc of TEST_CASES) {
      const start = Date.now();
      try {
        const res = await fetch(`${BASE_URL}/api/chat/stream`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: tc.prompt,
            routingMode: "auto",
            autoFallback: true,
            sessionId: tc.useDoc ? "accuracy-suite" : undefined,
          }),
        });

        if (!res.ok) {
          failures++;
          incorrect++;
          console.log(`[FAIL HTTP ${res.status}] #${tc.id} (${tc.category})`);
          continue;
        }

        const raw = await res.text();
        let answer = "";
        let modelName = "";
        let provider = "";
        let ttft = 0;
        let totalMs = Date.now() - start;

        for (const line of raw.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const payload = line.slice(6).trim();
          if (payload === "[DONE]") continue;
          try {
            const parsed = JSON.parse(payload);
            if (parsed.type === "meta" && parsed.meta) {
              modelName = parsed.meta.modelName;
              provider = parsed.meta.provider;
            } else if (parsed.type === "metrics") {
              ttft = parsed.firstTokenMs || 0;
              totalMs = parsed.totalMs || totalMs;
            } else if (parsed.content) {
              answer += parsed.content;
            }
          } catch {
            // ignore
          }
        }

        const lower = answer.toLowerCase();
        const matches = tc.expectedAny.filter((kw) => lower.includes(kw));

        if (tc.id === 27 && matches.length === 0) {
          hallucinations++;
        }

        if (matches.length === tc.expectedAny.length || (tc.id !== 24 && tc.id !== 25 && matches.length >= 1)) {
          correct++;
          console.log(`[PASS] #${tc.id} (${tc.category}) | ${provider}:${modelName} | TTFT:${ttft}ms Total:${totalMs}ms`);
        } else if (matches.length >= 1) {
          partial++;
          console.log(`[PARTIAL] #${tc.id} (${tc.category}) | ${provider}:${modelName} | Total:${totalMs}ms`);
        } else {
          incorrect++;
          console.log(`[MISS] #${tc.id} (${tc.category}) | ${provider}:${modelName} | Ans: ${answer.slice(0, 100)}`);
        }

        totalLatency += totalMs;
        totalTtft += ttft;
      } catch (err) {
        failures++;
        incorrect++;
        console.log(`[ERR] #${tc.id} (${tc.category}): ${err.message}`);
      }
    }

    const n = TEST_CASES.length;
    console.log("\n=== AVEN AI ACCURACY & PERFORMANCE REPORT ===");
    console.log(`Total Tests: ${n}`);
    console.log(`Correct: ${correct}`);
    console.log(`Partially Correct: ${partial}`);
    console.log(`Incorrect: ${incorrect}`);
    console.log(`Hallucination Incidents: ${hallucinations}`);
    console.log(`Provider/Request Failures: ${failures}`);
    console.log(`Avg First-Token Latency: ${Math.round(totalTtft / n)} ms`);
    console.log(`Avg Total Response Time: ${Math.round(totalLatency / n)} ms`);
  } finally {
    if (docId) {
      await fetch(`${BASE_URL}/api/documents?sessionId=accuracy-suite&docId=${docId}`, { method: "DELETE" }).catch(() => {});
    }
    server.kill();
    process.exit(0);
  }
}

run();
