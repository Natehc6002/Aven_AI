import { execFileSync } from "node:child_process";

const checks = [
  ["node", ["--experimental-strip-types", "scripts/test-router.mjs"]],
  ["node", ["--experimental-strip-types", "scripts/test-rag.mjs"]],
  ["node", ["--experimental-strip-types", "scripts/test-verifier.mjs"]],
  ["git", ["check-ignore", "-q", ".env.local"]],
];

for (const [cmd, args] of checks) {
  execFileSync(cmd, args, { stdio: "inherit" });
}

const trackedEnv = execFileSync("git", ["ls-files", ".env*"], {
  encoding: "utf-8",
})
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter(Boolean);

if (trackedEnv.some((f) => f !== ".env.example")) {
  throw new Error(`Unsafe env file tracked by git: ${trackedEnv.join(", ")}`);
}

console.log("All AVEN AI unit & security checks passed.");
