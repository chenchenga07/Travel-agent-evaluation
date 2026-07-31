import {
  recommend,
} from "../../lib/recommender";
import type {
  RecommendationRequest,
  RecommendationResponse,
} from "../../lib/contracts";

type Env = {
  GLM_API_KEY?: string;
  GLM_BASE_URL?: string;
  GLM_MODEL?: string;
};

const SYSTEM_PROMPT = `You are a grounded family travel destination assistant.
The application has already run its deterministic recommendation tool and
provided the result below. Answer in the same language as the user's request.
Preserve the exact destination rank order. Mention only facts explicitly
present in the provided result. Historical climate is not a forecast. Modeled costs
and transport durations are not live quotes, schedules, or verified routes.
Do not add generic advice or invent POIs, comfort claims, availability, opening
hours, prices, weather, or schedules. Keep the answer concise.`;

type GlmMessage = {
  role: "system" | "user";
  content: string | null;
};

type GlmResponse = {
  choices?: Array<{ message?: GlmMessage }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
};

function compactEvidence(response: RecommendationResponse) {
  return {
    parsedContext: response.parsedContext,
    recommendations: response.recommendations.map((item) => ({
      rank: item.rank,
      nameZh: item.nameZh,
      nameEn: item.nameEn,
      provinceNameZh: item.provinceNameZh,
      matchedInterests: item.matchedInterests,
      matchingAttractions: item.matchingAttractions.slice(0, 3).map((poi) => ({
        nameZh: poi.nameZh,
        nameRomanized: poi.nameRomanized,
        matchedInterests: poi.matchedInterests,
        sourceName: poi.sourceName,
      })),
      climateContext: item.climateContext,
      crowdingPressureLevel: item.crowdingPressureLevel,
      distanceKm: item.distanceKm,
      transportOptions: item.transportOptions,
      tripCostEstimate: item.tripCostEstimate,
      cautionCodes: item.cautionCodes,
    })),
    limitations: response.limitations,
  };
}

async function glmCompletion(
  apiKey: string,
  messages: GlmMessage[],
  env: Env,
): Promise<GlmResponse> {
  const baseUrl =
    env.GLM_BASE_URL ?? "https://open.bigmodel.cn/api/paas/v4";
  const model = env.GLM_MODEL ?? "glm-4-flash";
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.1,
      max_tokens: 600,
      thinking: { type: "disabled" },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`GLM returned HTTP ${response.status}`);
  }
  return (await response.json()) as GlmResponse;
}

function usageOf(response: GlmResponse) {
  return {
    promptTokens: response.usage?.prompt_tokens ?? 0,
    completionTokens: response.usage?.completion_tokens ?? 0,
    totalTokens: response.usage?.total_tokens ?? 0,
  };
}

async function runGroundedAgent(
  payload: RecommendationRequest,
  recommendation: RecommendationResponse,
  apiKey: string,
  env: Env,
) {
  const messages: GlmMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: JSON.stringify({
        userRequest: {
          adultCount: payload.adultCount,
          children: payload.children,
          conversationContext: payload.conversationContext,
        },
        recommendationResult: compactEvidence(recommendation),
      }),
    },
  ];
  const completion = await glmCompletion(apiKey, messages, env);
  const answer = completion.choices?.[0]?.message?.content?.trim();
  if (!answer) throw new Error("GLM returned an empty answer");
  return {
    answer,
    usage: usageOf(completion),
  };
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

export async function onRequestPost({
  request,
  env,
}: {
  request: Request;
  env: Env;
}) {
  const payload = (await request.json()) as RecommendationRequest;
  if (
    !Number.isInteger(payload.adultCount) ||
    payload.adultCount < 1 ||
    !Array.isArray(payload.children) ||
    payload.children.length < 1 ||
    typeof payload.conversationContext !== "string" ||
    payload.conversationContext.trim().length === 0
  ) {
    return json(
      {
        error: "A valid family profile and conversation context are required.",
      },
      422,
    );
  }
  const recommendation = recommend(payload);
  const apiKey = env.GLM_API_KEY;
  if (!apiKey) {
    return json({
      ...recommendation,
      agentStatus: "deterministic_fallback",
    });
  }
  try {
    const agent = await runGroundedAgent(
      payload,
      recommendation,
      apiKey,
      env,
    );
    return json({
      ...recommendation,
      agentAnswer: agent.answer,
      agentStatus: "glm_grounded",
      agentModel: env.GLM_MODEL ?? "glm-4-flash",
      agentUsage: agent.usage,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "unknown error";
    console.error(
      "GLM agent fallback:",
      errorMessage,
    );
    return json({
      ...recommendation,
      agentStatus: "deterministic_fallback",
      agentError: errorMessage,
    });
  }
}
