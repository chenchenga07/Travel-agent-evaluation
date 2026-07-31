# Travel Agent Evaluation

A compact data-science portfolio project that evaluates a grounded family
travel agent. The agent recommends five destinations from a prepared catalog;
an LLM explains the shortlist without choosing or re-ranking destinations.

**Live demo:** [wayfinder-family-travel.pages.dev](https://wayfinder-family-travel.pages.dev)

## How the agent works

![Travel agent workflow](docs/diagrams/agent-recommendation-flow.png)

## How the agent is evaluated

![Agent evaluation workflow](docs/diagrams/agent-evaluation-flow.png)

**Evaluation scope:** This project evaluates only the agent's response to the
user's first request (single-turn evaluation). It does not evaluate follow-up
questions, context updates, or complete multi-turn conversations.

## Evaluation design

- 60 simulated first-turn requests across origin, month, budget, child age,
  interest, and travel preference.
- An independent GLM judge assigns destination relevance grades and extracts
  atomic factual claims.
- Deterministic code verifies budget feasibility and checks claims against the
  saved recommendation evidence.
- Ranking quality, grounding, intent parsing, stability, latency, user slices,
  and failure cases are analyzed.
- A product iteration A/B test compares the previous and new agent versions.

## Results

| Core metric | Result |
| --- | ---: |
| Precision@5 | 61.3% |
| NDCG@5 | 0.556 |
| Budget feasibility | 73.6% |
| Claim-level Faithfulness | 99.7% |

Additional diagnostics: intent parsing accuracy `93.3%`, paraphrase Top-5
Jaccard `0.852`, no-result rate `5.0%`, and p95 latency `20.2s`.

## Key findings

1. **Recommendation relevance is the main weakness.** Precision@5 and NDCG@5
   are below the project targets of 70% and 0.70.
2. **Budget parsing needs better paraphrase coverage.** Standard prompts reach
   89.4% budget feasibility, while the ten paraphrased prompts fail to extract
   the budget.
3. **Grounding is strong but not perfect.** Code verification found four
   unsupported claims among 1,446 claims, mainly in cost, crowding, and
   transport statements.
4. **Latency is too high for a polished user experience.** p95 response time is
   20.2 seconds versus the project target of 10 seconds.

See the [full evaluation report](evaluation/results/report.md) and
[previous-vs-new agent A/B test design](evaluation/ab_test_design.md).

## Repository structure

```text
.
├── docs/diagrams/          # Agent and evaluation workflows
├── evaluation/             # Benchmark, judge, metrics, runs, and report
└── web/                    # Cloudflare-hosted agent and prepared catalog
```

## Reproduce

Recalculate metrics from the saved evaluation run:

```bash
node evaluation/compute_metrics.mjs
```

Run a new evaluation:

```bash
node evaluation/generate_benchmark.mjs
node evaluation/run_agent.mjs
GLM_API_KEY=your_key node evaluation/judge.mjs
node evaluation/compute_metrics.mjs
```

Build the web app:

```bash
cd web
npm ci
npm test
```

The benchmark uses simulated requests and LLM-generated silver relevance
labels. It demonstrates an evaluation workflow; it is not a production launch
decision or a source of live travel inventory, fares, routes, or weather.
