import fs from "node:fs/promises";
import path from "node:path";

const benchmarkPath = path.join(import.meta.dirname, "benchmark.jsonl");
const outputDir = path.join(import.meta.dirname, "runs");
const outputPath = path.join(outputDir, "agent_runs.jsonl");
const endpoint =
  process.env.AGENT_ENDPOINT ??
  "https://wayfinder-family-travel.pages.dev/api/recommend";
const concurrency = Number(process.env.CONCURRENCY ?? 4);

const cases = (await fs.readFile(benchmarkPath, "utf8"))
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line));

const results = new Array(cases.length);
let nextIndex = 0;

async function callAgent(testCase, payload) {
  let lastError;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const startedAt = performance.now();
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(45_000),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return {
        output: await response.json(),
        latencyMs: Math.round((performance.now() - startedAt) * 100) / 100,
      };
    } catch (error) {
      lastError = error;
      console.warn(
        `${testCase.case_id} attempt ${attempt} failed: ${error.message}`,
      );
    }
  }
  throw lastError;
}

async function worker() {
  while (true) {
    const index = nextIndex;
    nextIndex += 1;
    if (index >= cases.length) return;
    const testCase = cases[index];
    const payload = {
      adultCount: testCase.request.adult_count,
      children: testCase.request.children.map((child) => ({
        ageYears: child.age_years,
        interests: child.interests,
        strollerRequired: child.stroller_required,
      })),
      conversationContext: testCase.prompt,
      resultLimit: 5,
    };
    try {
      const { output, latencyMs } = await callAgent(testCase, payload);
      results[index] = {
        case_id: testCase.case_id,
        pair_id: testCase.pair_id,
        prompt: testCase.prompt,
        expected_context: testCase.expected_context,
        slices: testCase.slices,
        recorded_at: new Date().toISOString(),
        endpoint,
        runner_latency_ms: latencyMs,
        parsed_context: output.parsedContext,
        recommendations: output.recommendations ?? [],
        agent_answer: output.agentAnswer ?? null,
        agent_status: output.agentStatus ?? "unknown",
        agent_model: output.agentModel ?? null,
        agent_usage: output.agentUsage ?? null,
        agent_error: output.agentError ?? null,
      };
    } catch (error) {
      results[index] = {
        case_id: testCase.case_id,
        pair_id: testCase.pair_id,
        prompt: testCase.prompt,
        expected_context: testCase.expected_context,
        slices: testCase.slices,
        recorded_at: new Date().toISOString(),
        endpoint,
        runner_latency_ms: 90_000,
        parsed_context: null,
        recommendations: [],
        agent_answer: null,
        agent_status: "request_failed",
        agent_model: null,
        agent_usage: null,
        agent_error: error.message,
      };
    }
    console.log(`${index + 1}/${cases.length} ${testCase.case_id}`);
  }
}

await Promise.all(
  Array.from({ length: Math.max(1, concurrency) }, () => worker()),
);
await fs.mkdir(outputDir, { recursive: true });
await fs.writeFile(
  outputPath,
  `${results.map((row) => JSON.stringify(row)).join("\n")}\n`,
);
console.log(`Saved ${results.length} agent runs at ${outputPath}`);
