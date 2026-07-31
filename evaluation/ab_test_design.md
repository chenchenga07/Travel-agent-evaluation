# A/B Test: Previous Agent vs New Agent

## Goal and setup

Test whether the new agent improves recommendation quality **and** produces
better user and business outcomes.

- **Control A:** frozen previous agent.
- **Treatment B:** new agent.
- Randomize users 50/50 by stable user ID and keep the assignment across
  sessions.
- Keep the UI, traffic sources, destination catalog, inventory, and event
  logging identical. Only the agent version changes.
- Log the experiment arm, agent version, user/session/request IDs,
  recommendation rank, response, evidence, latency, and downstream events.

The experiment has two complementary measurement layers:

1. **Agent-quality metrics:** measured before launch on the same benchmark and
   during the experiment on a random sample of conversations.
2. **Online business metrics:** measured on all eligible experiment traffic.

## 1. Agent-quality metrics

These are the same four core metrics used in the evaluation workflow diagram.
They show whether the new version produces better recommendations, even when
business KPIs need more traffic to move.

| Metric | Calculation | Experiment comparison |
| --- | --- | --- |
| Precision@5 | Relevant Top-5 destinations (judge grade >= 2) / 5 | Mean per user request: B − A |
| NDCG@5 | DCG of the five relevance grades / ideal DCG for the same grades | Mean per user request: B − A |
| Budget feasibility | Returned destinations within the parsed trip budget / returned destinations with a checkable budget | Pooled rate: B − A |
| Claim-level Faithfulness | Claims supported by saved catalog and recommendation evidence / verifiable factual claims | Pooled rate: B − A |

Before launch, run both versions on the fixed 60-case benchmark. During the
A/B test, randomly sample an equal number of responses from A and B for the
same AI-judge and deterministic-verification pipeline. Keep the judge prompt,
model, evidence, and grading rubric fixed across variants.

## 2. Online business metrics

These show whether an improvement in agent quality creates user or business
value. Predeclare one primary metric.

| Role | Metric | Definition | Desired direction |
| --- | --- | --- | --- |
| **Primary** | Destination-card CTR | Exposed users who click at least one recommended destination / users shown recommendations | Higher |
| Secondary | Hotel-search start rate | Users who start a hotel search from a recommendation / exposed users | Higher |
| Secondary | Booking conversion rate | Users with an attributed completed booking / exposed users | Higher |
| Secondary | Gross booking value per exposed user | Attributed gross booking value / exposed users | Higher |

Destination-card CTR is the practical primary metric for this mock project.
Booking conversion and booking value normally require more traffic and a
longer attribution window.

## 3. Diagnostic / funnel metrics

These explain where and why the core metrics changed; they are not independent
success criteria.

| Funnel step or behavior | Metric |
| --- | --- |
| Request → recommendations | Successful result-view rate |
| Recommendations → click | CTR by rank 1–5; cards viewed; time to first click |
| Click → hotel search | Search continuation rate |
| Hotel search → property selection | Property-selection rate |
| Property selection → checkout | Checkout-start rate |
| Checkout → booking | Checkout completion rate |
| Conversation behavior | Follow-up rate, reformulation rate, turns per session |
| User segments | Quality and business metrics by origin, budget, child age, interest, and device |

Report both step conversion and cumulative conversion from recommendation
exposure. A higher follow-up rate can mean engagement or confusion, so
interpret it with downstream behavior.

## 4. Operational guardrails

| Area | Metric | Example rule |
| --- | --- | --- |
| Availability | No-recommendation rate | B must not increase by more than 1 percentage point |
| Reliability | API error and fallback rates | No meaningful increase |
| Latency | p50 and p95 response latency | B p95 must not exceed A by more than 10% |
| User trust | Complaint, dislike, and immediate-exit rates | No meaningful increase |
| Cost | Model cost per exposed user and per destination click | Stay within the agreed budget |
| Experiment health | Sample-ratio mismatch, missing events, variant contamination | Must pass before reading results |

Faithfulness is listed under agent quality rather than repeated here.

## Analysis and decision rule

1. Predefine the baseline, minimum detectable effect, attribution window,
   sample size, duration, and one online primary metric.
2. Validate instrumentation and sample-ratio balance.
3. Compare the four agent-quality metrics for A and B, with overall and major
   user-segment results.
4. Compare Destination-card CTR, then the secondary business and funnel
   metrics.
5. Report absolute difference, relative lift, and 95% confidence interval.
6. Ship B only when it improves the primary business metric, shows a credible
   improvement in recommendation quality, and causes no material operational
   or important-segment regression.

Offline quality improvements do not guarantee more bookings. Observing both
layers is how the experiment tests whether better recommendations translate
into better product outcomes.
