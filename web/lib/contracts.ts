export const INTEREST_OPTIONS = [
  {
    value: "animals_nature",
    labelEn: "Animals & nature",
    labelZh: "动物与自然",
  },
  {
    value: "science_machines",
    labelEn: "Science & machines",
    labelZh: "科学与机械",
  },
  {
    value: "history_civilization",
    labelEn: "History & civilization",
    labelZh: "历史与文明",
  },
  {
    value: "arts_design",
    labelEn: "Arts & design",
    labelZh: "艺术与设计",
  },
  {
    value: "parks_entertainment",
    labelEn: "Parks & entertainment",
    labelZh: "乐园与娱乐",
  },
  {
    value: "outdoor_adventure",
    labelEn: "Outdoor adventure",
    labelZh: "户外与运动",
  },
  {
    value: "beach_water",
    labelEn: "Beach & water",
    labelZh: "海滨与水上",
  },
  {
    value: "food_local_culture",
    labelEn: "Food & local life",
    labelZh: "美食与在地文化",
  },
] as const;

export type InterestValue = (typeof INTEREST_OPTIONS)[number]["value"];
export type Locale = "zh-CN" | "en";

export type ChildInput = {
  ageYears: number;
  interests: InterestValue[];
  strollerRequired: boolean;
};

export type RecommendationRequest = {
  adultCount: number;
  children: ChildInput[];
  conversationContext: string;
  resultLimit?: number;
};

export type AttractionReference = {
  attractionId: string;
  nameZh: string;
  nameRomanized: string;
  addressZh: string | null;
  addressRomanized: string | null;
  attractionType: string | null;
  interestTags: string[];
  rating: number | null;
  sourceName: string;
  sourceUrl: string;
  sourceSnapshotAt: string | null;
  dataStatus: string;
  matchedInterests: InterestValue[];
};

export type CostRange = {
  minCny: number;
  maxCny: number;
};

export type TripCostEstimate = {
  currency: "CNY";
  status:
    | "within_budget"
    | "borderline"
    | "over_budget"
    | "unavailable";
  durationDays: number;
  travelerEquivalent: number;
  access: CostRange | null;
  accommodation: CostRange;
  meals: CostRange;
  localTransport: CostRange;
  activities: CostRange;
  total: CostRange | null;
  modelVersion: "trip_cost_floor_v1";
};

export type TransportOption = {
  mode: "driving" | "high_speed_rail" | "regular_rail" | "flight";
  durationMinutes: number;
  status: "modeled";
  routeVerified: false;
};

export type Recommendation = {
  rank: number;
  destinationId: string;
  nameZh: string;
  nameEn: string;
  provinceNameZh: string;
  provinceNameEn: string;
  reasonCodes: string[];
  cautionCodes: string[];
  matchedInterests: InterestValue[];
  matchingAttractions: AttractionReference[];
  peakSeasonPeriods: string[];
  peakSeasonOverlap: boolean | null;
  crowdingPressureLevel: "low" | "middle" | "high" | null;
  climateContext: {
    month: number;
    temperatureMinC: number | null;
    temperatureMeanC: number | null;
    temperatureMaxC: number | null;
    precipitationMm: number | null;
    status: "historical_monthly_normal";
    referencePeriod: "1970-2000";
  } | null;
  distanceKm: number | null;
  transportOptions: TransportOption[];
  tripCostEstimate: TripCostEstimate | null;
};

export type RecommendationResponse = {
  requestId: string;
  generatedAt: string;
  latencyMs: number;
  mode: "stable_reference_fallback";
  liveRetrievalStatus: "not_configured";
  catalogSchemaVersion: string;
  parsedContext: {
    originCityZh: string | null;
    originCityEn: string | null;
    travelMonth: number | null;
    durationDays: number | null;
    totalBudgetCny: number | null;
    detectedPreferences: string[];
  };
  recommendations: Recommendation[];
  limitations: string[];
  agentAnswer?: string;
  agentStatus?: "glm_grounded" | "deterministic_fallback";
  agentModel?: string;
  agentError?: string;
  agentUsage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
};
