import fs from "node:fs/promises";
import path from "node:path";

const apiKey = process.env.GLM_API_KEY;
if (!apiKey) {
  throw new Error("GLM_API_KEY is required.");
}

const judgeModel = process.env.JUDGE_MODEL ?? "glm-4.5-air";
const baseUrl =
  process.env.GLM_BASE_URL ?? "https://open.bigmodel.cn/api/paas/v4";
const requestGapMs = Number(process.env.JUDGE_REQUEST_GAP_MS ?? 3000);
const concurrency = Number(process.env.JUDGE_CONCURRENCY ?? 4);
const timeoutMs = Number(process.env.JUDGE_TIMEOUT_MS ?? 90_000);
const runsPath = path.join(import.meta.dirname, "runs", "agent_runs.jsonl");
const outputPath = path.join(import.meta.dirname, "runs", "judge_labels.jsonl");
const catalogPath = path.resolve(
  import.meta.dirname,
  "..",
  "web",
  "data",
  "catalog.json",
);

const runs = (await fs.readFile(runsPath, "utf8"))
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const catalogNames = JSON.parse(
  await fs.readFile(catalogPath, "utf8"),
).destinations.map((row) => row.nameZh);

const systemPrompt = `You are an experienced Mainland China family-travel
planner acting as an independent evaluator. Produce silver evaluation labels,
not marketing copy.

Judge each returned destination against the user request:
3 = excellent fit; passes constraints and strongly matches the main interest.
2 = acceptable fit; passes constraints and matches an important preference.
1 = weak fit; plausible but misses an important preference or has a caution.
0 = irrelevant or violates a hard constraint.

Use the supplied destination evidence first. You may use broad travel knowledge
to nominate at most 3 clearly better missed destinations, but names must come
from allowed_catalog_names. Do not reward popularity alone. Do not infer live
fares, weather, schedules, inventory, or opening hours.

Also split the final answer into atomic, independently verifiable factual
claims. Exclude subjective recommendations and generic limitations. A sentence
may contain multiple claims: destination/rank, province, attraction, climate,
cost, transport, crowding, and other facts must be checked separately.

A claim is supported only when the same entity, attribute, and value appear in
the supplied evidence. A matching number in a different field is not support:
for example, an access-cost range cannot support a claim labeled as activity
cost. Copy the supporting field or value into evidence; use a short explanation
when unsupported.

Also check whether the final answer preserves the tool rank or invents a
destination. Return every verifiable factual claim, including supported claims.
Return valid JSON only.`;

function compactRun(run) {
  return {
    case_id: run.case_id,
    user_request: run.prompt,
    expected_context: run.expected_context,
    parsed_context: run.parsed_context,
    returned_destinations: run.recommendations.map((item) => ({
      rank: item.rank,
      name: item.nameZh,
      province: item.provinceNameZh,
      matched_interests: item.matchedInterests,
      attractions: item.matchingAttractions.slice(0, 3).map((poi) => poi.nameZh),
      trip_cost_estimate: item.tripCostEstimate ?? null,
      crowding: item.crowdingPressureLevel,
      climate: item.climateContext,
      distance_km: item.distanceKm,
      transport: item.transportOptions,
    })),
    final_answer: run.agent_answer,
    allowed_catalog_names: catalogNames,
    required_output: {
      case_id: "string",
      destination_judgments: [
        {
          destination_name_zh: "string",
          relevance_grade: "integer 0-3",
          constraint_pass: "boolean",
          reason: "short string",
        },
      ],
      missed_relevant_destinations: [
        {
          destination_name_zh: "allowed catalog name",
          relevance_grade: "integer 2-3",
          reason: "short string",
        },
      ],
      answer_grounding: {
        rank_order_consistent: "boolean",
        atomic_claims: [
          {
            claim: "one independently verifiable factual claim",
            claim_type:
              "destination_rank|province|attraction|climate|cost|transport|distance|crowding|other",
            supported: "boolean",
            evidence: "matching evidence field/value or short failure reason",
          },
        ],
        hallucinated_destinations: ["string"],
      },
      primary_error_type:
        "none|intent_parsing|constraint_violation|weak_relevance|ranking|unsupported_claim|agent_failure",
    },
  };
}

async function judge(run) {
  let lastError;
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: judgeModel,
          temperature: 0,
          max_tokens: 2400,
          thinking: { type: "disabled" },
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: JSON.stringify(compactRun(run)) },
          ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`);
        error.status = response.status;
        error.retryAfterSeconds = Number(
          response.headers.get("retry-after") ?? 0,
        );
        throw error;
      }
      const payload = await response.json();
      const label = JSON.parse(
        payload.choices?.[0]?.message?.content ?? "{}",
      );
      if (
        label.answer_grounding &&
        label.answer_grounding.hallucinated_destinations == null
      ) {
        label.answer_grounding.hallucinated_destinations = [];
      }
      const returnedNames = new Set(
        run.recommendations.map((item) => item.nameZh),
      );
      const judgedNames = new Set(
        (label.destination_judgments ?? []).map(
          (item) => item.destination_name_zh,
        ),
      );
      const valid =
        label.case_id === run.case_id &&
        Array.isArray(label.destination_judgments) &&
        label.destination_judgments.length === run.recommendations.length &&
        [...returnedNames].every((name) => judgedNames.has(name)) &&
        label.destination_judgments.every(
          (item) =>
            Number.isInteger(item.relevance_grade) &&
            item.relevance_grade >= 0 &&
            item.relevance_grade <= 3 &&
            typeof item.constraint_pass === "boolean",
        ) &&
        typeof label.answer_grounding?.rank_order_consistent === "boolean" &&
        Array.isArray(label.answer_grounding?.atomic_claims) &&
        (run.recommendations.length === 0 ||
          label.answer_grounding.atomic_claims.length > 0) &&
        label.answer_grounding.atomic_claims.every(
          (item) =>
            typeof item.claim === "string" &&
            item.claim.trim().length > 0 &&
            typeof item.claim_type === "string" &&
            typeof item.supported === "boolean" &&
            typeof item.evidence === "string",
        ) &&
        Array.isArray(label.answer_grounding?.hallucinated_destinations);
      if (!valid) {
        console.warn(
          "Judge schema summary:",
          JSON.stringify({
            case_id: label.case_id,
            destination_judgments:
              label.destination_judgments?.length ?? null,
            expected_destinations: run.recommendations.length,
            rank_order_type:
              typeof label.answer_grounding?.rank_order_consistent,
            atomic_claims:
              label.answer_grounding?.atomic_claims?.length ?? null,
            hallucinated_destinations_is_array:
              Array.isArray(
                label.answer_grounding?.hallucinated_destinations,
              ),
          }),
        );
        throw new Error("invalid judge JSON");
      }
      return {
        ...label,
        label_schema_version: 2,
        judge_model: judgeModel,
        judge_usage: payload.usage ?? null,
      };
    } catch (error) {
      lastError = error;
      console.warn(
        `${run.case_id} attempt ${attempt} failed: ${error.message}`,
      );
      if (
        attempt < 6 &&
        (error.status === 429 || error.status >= 500)
      ) {
        const waitMs = Math.max(
          error.retryAfterSeconds * 1000,
          Math.min(30_000, attempt * 10_000),
        );
        console.warn(`Waiting ${Math.round(waitMs / 1000)}s before retry`);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }
  }
  throw new Error(`${run.case_id}: ${lastError.message}`);
}

let labels = [];
try {
  labels = (await fs.readFile(outputPath, "utf8"))
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
labels = labels.filter(
  (row) =>
    row.label_schema_version === 2 &&
    Array.isArray(row.answer_grounding?.atomic_claims),
);
const completed = new Set(labels.map((row) => row.case_id));
const pendingRuns = runs.filter((run) => !completed.has(run.case_id));
let nextIndex = 0;
let finished = completed.size;
let saveChain = Promise.resolve();

function saveLabels() {
  const content =
    `${labels.map((row) => JSON.stringify(row)).join("\n")}\n`;
  saveChain = saveChain.then(() => fs.writeFile(outputPath, content));
  return saveChain;
}

async function worker() {
  while (true) {
    const index = nextIndex;
    nextIndex += 1;
    if (index >= pendingRuns.length) return;
    const run = pendingRuns[index];
    const label = await judge(run);
    labels.push(label);
    await saveLabels();
    finished += 1;
    console.log(`${finished}/${runs.length} ${run.case_id}`);
    await new Promise((resolve) => setTimeout(resolve, requestGapMs));
  }
}

await Promise.all(
  Array.from(
    { length: Math.max(1, Math.min(concurrency, pendingRuns.length || 1)) },
    () => worker(),
  ),
);
console.log(`Saved ${labels.length} silver labels at ${outputPath}`);
