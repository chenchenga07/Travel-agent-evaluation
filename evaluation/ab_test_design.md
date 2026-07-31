# Online A/B Test: Previous Agent vs New Agent

## Goal and setup

Test whether a new travel-agent version improves meaningful destination
engagement without harming reliability, user trust, or cost.

- **Control A:** the frozen previous production agent.
- **Treatment B:** the new agent version.
- Keep UI, traffic sources, catalog availability, and event logging identical;
  only the agent version changes.
- Randomize 50/50 by stable user ID and keep assignment sticky across sessions.
- Analyze users according to their assigned version (intention-to-treat).
- Log `experiment_id`, `variant`, `agent_version`, `user_id`, `session_id`,
  `request_id`, timestamp, and recommendation rank on every event.

“Observing metrics” is not the usual term. **Diagnostic metrics** or
**funnel metrics** is clearer: they explain where and why the primary metric
changed.

## 1. Core metrics

These decide whether the new version creates more business or user value.
Predeclare one primary metric to avoid selecting whichever result looks best.

| Role | Metric | Definition | Desired direction |
| --- | --- | --- | --- |
| **Primary** | Destination-card CTR | Unique exposed users who click at least one recommended destination / users shown at least one recommendation | Higher |
| Secondary | Hotel-search start rate | Users who start a hotel search from an agent recommendation / exposed users | Higher |
| Secondary | Booking conversion rate | Users with a completed booking within the attribution window / exposed users | Higher |
| Secondary | Gross booking value per exposed user | Total attributed booking value / exposed users | Higher |

For an early-stage mock project, Destination-card CTR is the practical primary
metric. Booking conversion and booking value usually require much more traffic
and a longer attribution window.

## 2. Diagnostic / funnel metrics

These locate the step responsible for a gain or loss. They are not independent
success criteria.

| Funnel step or behavior | Metric definition | Interpretation |
| --- | --- | --- |
| Request submitted → results shown | Successful result-view rate = users shown recommendations / users submitting a request | Detects API, parser, and empty-result losses |
| Results shown → destination clicked | Destination-card CTR, also split by rank 1–5 | Shows shortlist and ranking attractiveness |
| Destination clicked → hotel search | Search continuation rate = hotel-search starters / destination clickers | Tests whether the destination is actionable |
| Hotel search → property selected | Property-selection rate = users selecting a property / hotel-search starters | Finds downstream inventory or relevance issues |
| Property selected → checkout | Checkout-start rate = checkout starters / property selectors | Diagnoses price and product-detail friction |
| Checkout → booking | Checkout completion rate = bookings / checkout starters | Separates recommendation effects from checkout issues |
| Conversation behavior | Follow-up rate, reformulation rate, turns per session | More turns can mean engagement or confusion; interpret with downstream conversion |
| Recommendation usage | CTR by rank, number of cards viewed, time to first click | Diagnoses ranking position and choice overload |
| Segment performance | Core and funnel metrics by origin, budget, child age, interest, device | Detects heterogeneous effects hidden by the average |

Report both conversion at each step and cumulative conversion from exposure.
Do not treat a higher follow-up rate as automatically good.

## 3. Guardrail metrics

The treatment must not improve clicks by degrading trust, reliability, or
economics.

| Area | Metric | Example decision threshold |
| --- | --- | --- |
| Availability | No-recommendation rate | Treatment must not increase by more than 1 percentage point |
| Reliability | API error rate and deterministic-fallback rate | No statistically or practically meaningful increase |
| Latency | p50 and p95 end-to-end response latency | p95 must not exceed control by >10%; project ceiling 10s |
| Grounding | Unsupported-claim and destination-hallucination rates on a sampled log set | No increase; hallucination target <=1% |
| User trust | Complaint, hide, dislike, and immediate-exit rates | No meaningful increase |
| Cost | Model cost per exposed user and per destination click | Stay within the pre-agreed budget |
| Experiment health | Sample-ratio mismatch, missing-event rate, cross-variant contamination | Must pass before reading business results |

## Analysis and decision rule

1. Define the baseline rate, minimum detectable effect, attribution window,
   sample size, and test duration before launch.
2. Report absolute difference, relative lift, and 95% confidence interval.
3. Check sample-ratio mismatch and instrumentation before interpreting outcomes.
4. Read the primary metric first, then guardrails, then diagnostic metrics.
5. Ship B only if the primary metric improves by the predeclared practical
   threshold, the confidence interval supports the decision, and no guardrail
   or important user segment materially regresses.
6. Do not claim that offline Precision@5 gains guarantee online booking gains;
   the A/B test exists to validate that link.

Google’s commerce experimentation guidance similarly treats the existing
system as the control, logs the experiment arm with user events, and compares
business metrics with lift and confidence intervals:
https://docs.cloud.google.com/retail/docs/a-b-testing
