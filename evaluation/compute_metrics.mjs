import fs from "node:fs/promises";
import path from "node:path";
import { verifyAtomicClaim } from "./verify_claims.mjs";

const readJsonl = async (filePath) =>
  (await fs.readFile(filePath, "utf8"))
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));

const runs = await readJsonl(
  path.join(import.meta.dirname, "runs", "agent_runs.jsonl"),
);
const labels = await readJsonl(
  path.join(import.meta.dirname, "runs", "judge_labels.jsonl"),
);
const labelByCase = new Map(labels.map((row) => [row.case_id, row]));

const mean = (values) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
const meanDefined = (values) =>
  mean(values.filter((value) => Number.isFinite(value)));
const percentile = (values, probability) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * probability))];
};
const dcg = (grades) =>
  grades.slice(0, 5).reduce(
    (sum, grade, index) =>
      sum + (2 ** grade - 1) / Math.log2(index + 2),
    0,
  );

const perCase = runs.map((run) => {
  const label = labelByCase.get(run.case_id);
  const grades = run.recommendations.map((recommendation) => {
    const judgment = label.destination_judgments.find(
      (item) => item.destination_name_zh === recommendation.nameZh,
    );
    return judgment?.relevance_grade ?? 0;
  });
  const relevantReturned = grades.filter((grade) => grade >= 2).length;
  const missed = (label.missed_relevant_destinations ?? []).filter(
    (item) => item.relevance_grade >= 2,
  );
  const denominator = relevantReturned + missed.length;
  const idealGrades = [
    ...grades,
    ...missed.map((item) => item.relevance_grade),
  ]
    .sort((a, b) => b - a)
    .slice(0, 5);
  const contextFields = [
    ["originCityZh", "origin_city_zh"],
    ["travelMonth", "travel_month"],
    ["durationDays", "duration_days"],
    ["totalBudgetCny", "total_budget_cny"],
  ];
  const contextCorrect = contextFields.map(
    ([actual, expected]) =>
      run.parsed_context?.[actual] === run.expected_context?.[expected],
  );
  const budgetStatuses = run.recommendations.map(
    (recommendation) =>
      recommendation.tripCostEstimate?.status ?? "unavailable",
  );
  const budgetFeasibleCount = budgetStatuses.filter(
    (status) => status === "within_budget" || status === "borderline",
  ).length;
  const atomicClaims = label.answer_grounding?.atomic_claims ?? [];
  const verifiedClaims = atomicClaims.map((claim) =>
    verifyAtomicClaim(claim, run),
  );
  const supportedClaimCount = verifiedClaims.filter(
    (claim) => claim.supported,
  ).length;
  const hasUnsupportedClaim =
    supportedClaimCount < verifiedClaims.length;
  const judgePrimaryErrorType = label.primary_error_type ?? "none";
  const primaryErrorType =
    hasUnsupportedClaim && judgePrimaryErrorType === "none"
      ? "unsupported_claim"
      : judgePrimaryErrorType;
  return {
    case_id: run.case_id,
    pair_id: run.pair_id,
    precision_at_5: relevantReturned / 5,
    recall_at_5_silver_pool: denominator ? relevantReturned / denominator : 1,
    ndcg_at_5: dcg(idealGrades) ? dcg(grades) / dcg(idealGrades) : 1,
    context_field_accuracy:
      contextCorrect.filter(Boolean).length / contextCorrect.length,
    judge_constraint_pass_rate: mean(
      label.destination_judgments.map((item) =>
        item.constraint_pass ? 1 : 0,
      ),
    ),
    budget_feasible_count: budgetFeasibleCount,
    budget_checked_count: budgetStatuses.length,
    budget_feasibility:
      budgetStatuses.length > 0
        ? budgetFeasibleCount / budgetStatuses.length
        : null,
    rank_order_consistent:
      label.answer_grounding?.rank_order_consistent ? 1 : 0,
    supported_claim_count: supportedClaimCount,
    verifiable_claim_count: verifiedClaims.length,
    claim_level_faithfulness:
      verifiedClaims.length > 0
        ? supportedClaimCount / verifiedClaims.length
        : null,
    has_unsupported_claim: hasUnsupportedClaim ? 1 : 0,
    verified_claims: verifiedClaims,
    has_hallucinated_destination:
      (label.answer_grounding?.hallucinated_destinations?.length ?? 0) > 0
        ? 1
        : 0,
    primary_error_type: primaryErrorType,
    recommendation_count: run.recommendations.length,
    slices: run.slices,
  };
});

const pairGroups = new Map();
for (const run of runs.filter((item) => item.pair_id)) {
  const group = pairGroups.get(run.pair_id) ?? [];
  group.push(run);
  pairGroups.set(run.pair_id, group);
}
const pairOverlaps = [];
for (const pair of pairGroups.values()) {
  if (pair.length !== 2) continue;
  const left = new Set(pair[0].recommendations.map((item) => item.nameZh));
  const right = new Set(pair[1].recommendations.map((item) => item.nameZh));
  const intersection = [...left].filter((name) => right.has(name)).length;
  const union = new Set([...left, ...right]).size;
  pairOverlaps.push(intersection / union);
}

const latencies = runs.map((run) => run.runner_latency_ms);
const tokenTotals = runs
  .map((run) => run.agent_usage?.totalTokens)
  .filter((value) => Number.isFinite(value));
const judgeTokenTotals = labels
  .map((label) => label.judge_usage?.total_tokens)
  .filter((value) => Number.isFinite(value));
const errorCounts = {};
for (const row of perCase) {
  errorCounts[row.primary_error_type] =
    (errorCounts[row.primary_error_type] ?? 0) + 1;
}
function failureReasons(label, errorType, row) {
  if (errorType === "unsupported_claim") {
    return (row.verified_claims ?? [])
      .filter((claim) => !claim.supported)
      .slice(0, 2)
      .map(
        (claim) =>
          `${claim.claim}: ${claim.verified_evidence}`,
      );
  }
  const weakReturned = label.destination_judgments
    .filter(
      (item) => item.relevance_grade <= 1 || !item.constraint_pass,
    )
    .slice(0, 2)
    .map((item) => `${item.destination_name_zh}: ${item.reason}`);
  if (weakReturned.length) return weakReturned;
  return (label.missed_relevant_destinations ?? [])
    .slice(0, 2)
    .map(
      (item) =>
        `Missed ${item.destination_name_zh}: ${item.reason}`,
    );
}
const errorExamples = perCase
  .filter((row) => row.primary_error_type !== "none")
  .slice(0, 5)
  .map((row) => {
    const run = runs.find((item) => item.case_id === row.case_id);
    const label = labelByCase.get(row.case_id);
    return {
      case_id: row.case_id,
      prompt: run.prompt,
      primary_error_type: row.primary_error_type,
      judge_reasons: failureReasons(
        label,
        row.primary_error_type,
        row,
      ),
    };
  });

const contextFieldAccuracy = {};
for (const [actual, expected] of [
  ["originCityZh", "origin_city_zh"],
  ["travelMonth", "travel_month"],
  ["durationDays", "duration_days"],
  ["totalBudgetCny", "total_budget_cny"],
]) {
  contextFieldAccuracy[expected] = mean(
    runs.map((run) =>
      run.parsed_context?.[actual] === run.expected_context?.[expected]
        ? 1
        : 0,
    ),
  );
}

function sliceSummary(dimension) {
  const groups = new Map();
  for (const row of perCase) {
    const value = row.slices[dimension];
    const group = groups.get(value) ?? [];
    group.push(row);
    groups.set(value, group);
  }
  return Object.fromEntries(
    [...groups.entries()]
      .sort(([left], [right]) => String(left).localeCompare(String(right)))
      .map(([value, group]) => [
        value,
        {
          cases: group.length,
          precision_at_5: mean(
            group.map((row) => row.precision_at_5),
          ),
          ndcg_at_5: mean(group.map((row) => row.ndcg_at_5)),
          budget_feasibility: meanDefined(
            group.map((row) => row.budget_feasibility),
          ),
          claim_level_faithfulness: meanDefined(
            group.map((row) => row.claim_level_faithfulness),
          ),
          context_field_accuracy: mean(
            group.map((row) => row.context_field_accuracy),
          ),
        },
      ]),
  );
}

const totalBudgetFeasible = perCase.reduce(
  (sum, row) => sum + row.budget_feasible_count,
  0,
);
const totalBudgetChecked = perCase.reduce(
  (sum, row) => sum + row.budget_checked_count,
  0,
);
const totalSupportedClaims = perCase.reduce(
  (sum, row) => sum + row.supported_claim_count,
  0,
);
const totalVerifiableClaims = perCase.reduce(
  (sum, row) => sum + row.verifiable_claim_count,
  0,
);
const claimTypeSummary = {};
for (const row of perCase) {
  for (const claim of row.verified_claims ?? []) {
    const type = claim.claim_type || "other";
    const row = claimTypeSummary[type] ?? { supported: 0, total: 0 };
    row.total += 1;
    row.supported += claim.supported ? 1 : 0;
    claimTypeSummary[type] = row;
  }
}

const metrics = {
  evaluation_cases: runs.length,
  label_type: "independent LLM judge silver relevance and claim labels",
  recommendation_quality: {
    precision_at_5: mean(perCase.map((row) => row.precision_at_5)),
    recall_at_5_silver_pool: mean(
      perCase.map((row) => row.recall_at_5_silver_pool),
    ),
    ndcg_at_5: mean(perCase.map((row) => row.ndcg_at_5)),
  },
  intent_and_constraints: {
    context_field_accuracy: mean(
      perCase.map((row) => row.context_field_accuracy),
    ),
    budget_feasibility_rate:
      totalBudgetChecked > 0
        ? totalBudgetFeasible / totalBudgetChecked
        : 0,
    budget_feasible_recommendations: totalBudgetFeasible,
    budget_checked_recommendations: totalBudgetChecked,
    judge_constraint_pass_rate: mean(
      perCase.map((row) => row.judge_constraint_pass_rate),
    ),
    context_field_accuracy_by_field: contextFieldAccuracy,
  },
  stability: {
    perturbation_pairs: pairOverlaps.length,
    mean_top5_jaccard: mean(pairOverlaps),
  },
  llm_reliability: {
    agent_success_rate:
      runs.filter((run) => run.agent_status === "glm_grounded").length /
      runs.length,
    rank_order_consistency_rate: mean(
      perCase.map((row) => row.rank_order_consistent),
    ),
    answers_with_unsupported_claim_rate: mean(
      perCase.map((row) => row.has_unsupported_claim),
    ),
    faithfulness_pass_rate: mean(
      perCase.map((row) => 1 - row.has_unsupported_claim),
    ),
    claim_level_faithfulness:
      totalVerifiableClaims > 0
        ? totalSupportedClaims / totalVerifiableClaims
        : 0,
    supported_claims: totalSupportedClaims,
    verifiable_claims: totalVerifiableClaims,
    claim_type_summary: claimTypeSummary,
    destination_hallucination_rate: mean(
      perCase.map((row) => row.has_hallucinated_destination),
    ),
    full_top5_response_rate: mean(
      perCase.map((row) => (row.recommendation_count === 5 ? 1 : 0)),
    ),
    no_recommendation_rate: mean(
      perCase.map((row) => (row.recommendation_count === 0 ? 1 : 0)),
    ),
    latency_p50_ms: percentile(latencies, 0.5),
    latency_p95_ms: percentile(latencies, 0.95),
    mean_total_tokens: mean(tokenTotals),
    judge_total_tokens: judgeTokenTotals.reduce(
      (sum, value) => sum + value,
      0,
    ),
  },
  slice_analysis: {
    budget_band: sliceSummary("budget_band"),
    age_band: sliceSummary("age_band"),
    interest: sliceSummary("interest"),
    prompt_style: sliceSummary("prompt_style"),
  },
  error_counts: errorCounts,
  error_examples: errorExamples,
};

const percent = (value) => `${(value * 100).toFixed(1)}%`;
const unsupportedClaimExamples = perCase
  .flatMap((row) =>
    row.verified_claims
      .filter((claim) => !claim.supported)
      .map((claim) => ({
        case_id: row.case_id,
        claim: claim.claim,
        claim_type: claim.claim_type,
        evidence: claim.verified_evidence,
      })),
  )
  .slice(0, 8);
const report = `# Evaluation Results

This report evaluates ${metrics.evaluation_cases} simulated first-turn requests.
Relevance labels are silver labels generated by an independent LLM judge.
For faithfulness, the judge extracts atomic claims and deterministic code
checks each claim against the saved recommendation evidence.

## Headline metrics

| Area | Metric | Result |
| --- | --- | ---: |
| Recommendation | Precision@5 | ${percent(metrics.recommendation_quality.precision_at_5)} |
| Recommendation | Recall@5, silver pool | ${percent(metrics.recommendation_quality.recall_at_5_silver_pool)} |
| Recommendation | NDCG@5 | ${metrics.recommendation_quality.ndcg_at_5.toFixed(3)} |
| Constraints | Budget feasibility | ${percent(metrics.intent_and_constraints.budget_feasibility_rate)} |
| Grounding | Claim-level Faithfulness | ${percent(metrics.llm_reliability.claim_level_faithfulness)} |
| Intent | Context-field accuracy | ${percent(metrics.intent_and_constraints.context_field_accuracy)} |
| Stability | Mean Top-5 Jaccard | ${metrics.stability.mean_top5_jaccard.toFixed(3)} |
| LLM | Successful grounded response | ${percent(metrics.llm_reliability.agent_success_rate)} |
| LLM | Rank-order consistency | ${percent(metrics.llm_reliability.rank_order_consistency_rate)} |
| LLM | Fully faithful answers | ${percent(metrics.llm_reliability.faithfulness_pass_rate)} |
| LLM | Destination hallucination | ${percent(metrics.llm_reliability.destination_hallucination_rate)} |
| Coverage | Complete Top-5 response | ${percent(metrics.llm_reliability.full_top5_response_rate)} |
| Coverage | No recommendations | ${percent(metrics.llm_reliability.no_recommendation_rate)} |
| Operations | p50 / p95 latency | ${Math.round(metrics.llm_reliability.latency_p50_ms)} / ${Math.round(metrics.llm_reliability.latency_p95_ms)} ms |
| Operations | Mean total tokens | ${Math.round(metrics.llm_reliability.mean_total_tokens)} |

**Budget feasibility definition:** returned recommendations labeled
\`within_budget\` or \`borderline\` by the deterministic trip-cost model,
divided by all returned recommendations. This is calculated in code, not by
the LLM judge.

**Faithfulness definition:** supported atomic factual claims divided by all
verifiable factual claims extracted from the answers. The pooled result is
${metrics.llm_reliability.supported_claims} / ${metrics.llm_reliability.verifiable_claims}
= ${percent(metrics.llm_reliability.claim_level_faithfulness)}. The stricter
fully-faithful-answer rate is ${percent(metrics.llm_reliability.faithfulness_pass_rate)}.

## Faithfulness by claim type

| Claim type | Supported | Total | Faithfulness |
| --- | ---: | ---: | ---: |
${Object.entries(metrics.llm_reliability.claim_type_summary)
  .sort(([left], [right]) => left.localeCompare(right))
  .map(
    ([type, row]) =>
      `| ${type} | ${row.supported} | ${row.total} | ` +
      `${percent(row.total ? row.supported / row.total : 0)} |`,
  )
  .join("\n")}

## Intent extraction by field

| Field | Accuracy |
| --- | ---: |
${Object.entries(contextFieldAccuracy)
  .map(([field, score]) => `| ${field} | ${percent(score)} |`)
  .join("\n")}

## Prompt-style slice

| Style | Cases | Precision@5 | NDCG@5 | Context accuracy |
| --- | ---: | ---: | ---: | ---: |
${Object.entries(metrics.slice_analysis.prompt_style)
  .map(
    ([name, row]) =>
      `| ${name} | ${row.cases} | ${percent(row.precision_at_5)} | ` +
      `${row.ndcg_at_5.toFixed(3)} | ${percent(row.context_field_accuracy)} |`,
  )
  .join("\n")}

## Key insights for future iterations

There is no universal industry cutoff for Precision@5 or NDCG@5: both depend
on the candidate catalog, query mix, and label policy. Microsoft publishes
risk-based **example starting points**, not universal standards, including
75%+ for capability checks and 85%+ for core-business checks for a
medium-risk customer-facing agent. For this portfolio project, the table below
uses explicit **next-iteration targets**, not claimed industry benchmarks.

| Priority | Evidence from this run | Next-iteration target | Recommended change |
| --- | --- | --- | --- |
| Improve destination relevance | Precision@5 ${percent(metrics.recommendation_quality.precision_at_5)}, Recall@5 ${percent(metrics.recommendation_quality.recall_at_5_silver_pool)}, NDCG@5 ${metrics.recommendation_quality.ndcg_at_5.toFixed(3)} | Precision@5 >= 70%, Recall@5 >= 60%, NDCG@5 >= 0.70 | Rework interest evidence and ranking weights before changing the LLM prose. |
| Fix weak slices | Low-budget Precision@5 ${percent(metrics.slice_analysis.budget_band.low.precision_at_5)}; outdoor-adventure Precision@5 ${percent(metrics.slice_analysis.interest.outdoor_adventure.precision_at_5)} | Every major slice Precision@5 >= 50%; gap versus overall <= 10 percentage points | Add better outdoor POI evidence and tune budget filtering/fallbacks using slice-level tests. |
| Make intent parsing robust | Overall context accuracy ${percent(metrics.intent_and_constraints.context_field_accuracy)}; paraphrase accuracy ${percent(metrics.slice_analysis.prompt_style.paraphrase.context_field_accuracy)}; budget-field accuracy ${percent(metrics.intent_and_constraints.context_field_accuracy_by_field.total_budget_cny)} | Overall >= 95%; paraphrases >= 90%; each field >= 95% | Expand parser patterns such as “一共约 X 块”, or add a small structured LLM parser with deterministic validation. |
| Improve budget feasibility | Overall ${percent(metrics.intent_and_constraints.budget_feasibility_rate)}; paraphrase prompts ${percent(metrics.slice_analysis.prompt_style.paraphrase.budget_feasibility)}; standard prompts ${percent(metrics.slice_analysis.prompt_style.standard.budget_feasibility)} | Overall >= 90%; every prompt style >= 85% | Fix budget parsing first, then retune the deterministic budget fallback only if the gap remains. |
| Preserve grounding | Claim-level Faithfulness ${percent(metrics.llm_reliability.claim_level_faithfulness)}; fully faithful answers ${percent(metrics.llm_reliability.faithfulness_pass_rate)}; destination hallucination ${percent(metrics.llm_reliability.destination_hallucination_rate)} | Claim-level Faithfulness >= 98%; destination hallucination <= 1% | Focus fixes on the lowest-performing claim type; retain the current rank-preservation prompt. |
| Reduce empty results | Complete Top-5 ${percent(metrics.llm_reliability.full_top5_response_rate)}; no recommendations ${percent(metrics.llm_reliability.no_recommendation_rate)} | Complete Top-5 >= 98%; no recommendations <= 1% | Relax only soft constraints when fewer than five candidates remain and explain the compromise. |
| Improve response speed | p95 end-to-end latency ${Math.round(metrics.llm_reliability.latency_p95_ms / 100) / 10}s | Project target p95 <= 10s | Shorten evidence, cache deterministic results, and stream the GLM answer. |

The current release is therefore best classified as **iterate**: grounding is
strong, but recommendation relevance—the core user value—is below the chosen
portfolio target. The strongest first engineering priority is the
outdoor_adventure evidence/ranking path, followed by paraphrase-aware budget
parsing.

Threshold guidance:
https://learn.microsoft.com/en-us/microsoft-copilot-studio/guidance/evaluation-triage-readiness

## Error distribution

${Object.entries(errorCounts)
  .sort((a, b) => b[1] - a[1])
  .map(([name, count]) => `- ${name}: ${count}`)
  .join("\n")}

## Example failures

${errorExamples.length
  ? errorExamples
      .map(
        (item) =>
          `- **${item.case_id} · ${item.primary_error_type}:** ${item.prompt}\n` +
          `  ${item.judge_reasons.join("；") || "See silver label for details."}`,
      )
      .join("\n")
  : "- No primary failures assigned by the judge."}

## Unsupported claim examples

${unsupportedClaimExamples.length
  ? unsupportedClaimExamples
      .map(
        (item) =>
          `- **${item.case_id} · ${item.claim_type}:** ${item.claim}\n` +
          `  Saved evidence: ${item.evidence}`,
      )
      .join("\n")
  : "- No unsupported claims found."}

## Interpretation limits

- The judge labels are simulated expert judgements, not human ground truth.
- Atomic claims are extracted by the independent judge; structured facts are
  then checked by deterministic code against saved evidence. A small manual
  spot-check is still recommended.
- Recall uses returned relevant destinations plus up to three judge-nominated
  missed destinations.
- Slice sizes are small and should be read as diagnostic signals, not
  statistically conclusive differences.
- Results demonstrate an evaluation workflow and should not be used as a real
  launch decision.
`;

const resultsDir = path.join(import.meta.dirname, "results");
await fs.mkdir(resultsDir, { recursive: true });
await fs.writeFile(
  path.join(resultsDir, "metrics.json"),
  `${JSON.stringify({ metrics, per_case: perCase }, null, 2)}\n`,
);
await fs.writeFile(path.join(resultsDir, "report.md"), report);
console.log(`Saved metrics and report to ${resultsDir}`);
