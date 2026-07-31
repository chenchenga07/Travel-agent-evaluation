import catalogJson from "../data/catalog.json";
import type {
  AttractionReference,
  InterestValue,
  RecommendationRequest,
  RecommendationResponse,
  TripCostEstimate,
  TransportOption,
} from "./contracts";

type Attraction = AttractionReference & {
  rank: number;
};

type ClimateMonth = {
  temperatureMinC: number | null;
  temperatureMeanC: number | null;
  temperatureMaxC: number | null;
  precipitationMm: number | null;
};

type Destination = {
  destinationId: string;
  nameZh: string;
  nameEn: string | null;
  nameRomanized: string;
  provinceNameZh: string;
  provinceNameEn: string;
  destinationType: string;
  latitude: number | null;
  longitude: number | null;
  elevationM: number | null;
  altitudeRiskLevel: string;
  modeledConvenienceScore: number | null;
  modeledPriorConfidence: string;
  peakSeasonPeriods: string[];
  crowdingPressureIndex: number | null;
  crowdingPressureLevel: "low" | "middle" | "high" | null;
  crowdingStatus: string;
  climate: Record<string, ClimateMonth>;
  attractions: Attraction[];
};

type Catalog = {
  schemaVersion: string;
  dataMode: string;
  destinationCount: number;
  destinations: Destination[];
};

const catalog = catalogJson as unknown as Catalog;

const INTEREST_TO_TAGS: Record<InterestValue, string[]> = {
  animals_nature: [
    "wildlife",
    "nature_and_scenery",
    "gardens",
    "dinosaurs",
  ],
  science_machines: [
    "science_and_technology",
    "cars",
    "engineering",
    "airplanes",
    "railways",
  ],
  history_civilization: [
    "history_and_culture",
    "traditional_culture",
    "archaeology",
    "religion",
  ],
  arts_design: ["art", "architecture"],
  parks_entertainment: ["theme_parks", "interactive_play"],
  outdoor_adventure: ["mountains", "waterfalls"],
  beach_water: ["beach_and_island"],
  food_local_culture: ["food", "urban_leisure"],
};

const SPECIALIZED_INTEREST_EVIDENCE: Partial<
  Record<InterestValue, RegExp>
> = {
  animals_nature:
    /动物|熊猫|虎|鸟|海洋馆|动物园|湿地|森林|公园|湖|山|瀑布|洞|峡谷|草原|植物|自然|wildlife|zoo|forest|park|lake|mountain|waterfall|nature/i,
  science_machines:
    /科技|科学|汽车|航空|航天|铁路|火车|工程|工业|天文|science|technology|automobile|aviation|railway|engineering|industrial/i,
  history_civilization:
    /博物馆|纪念馆|遗址|古城|古镇|故居|陵|墓|祠|寺|宫|历史|文化|museum|memorial|heritage|historic|temple|palace/i,
  arts_design:
    /美术|艺术|画|雕塑|建筑|设计|剧院|戏台|古城|古镇|桥|塔|宫|art|gallery|architecture|design|theatre/i,
  parks_entertainment:
    /乐园|游乐|主题公园|欢乐谷|迪士尼|方特|水世界|theme park|amusement|disney/i,
  outdoor_adventure:
    /登山|滑雪|漂流|徒步|攀岩|峡谷|山|瀑布|草原|户外|hiking|ski|rafting|climbing|adventure/i,
  beach_water:
    /海滩|沙滩|海岛|岛$|海湾|滨海|海洋|水上乐园|beach|island|coast|water park/i,
  food_local_culture:
    /美食|小吃|夜市|市场|民俗|村|苗寨|侗寨|老街|food|market|folk|village/i,
};

const SPECIALIZED_INTEREST_EXCLUSIONS: Partial<
  Record<InterestValue, RegExp>
> = {
  animals_nature: /电影公社|影视城|影城|cinema|film studio/i,
  beach_water: /温泉|hot spring|spa/i,
};

const CONVERSATION_PREFERENCES: Record<string, string[]> = {
  avoid_extreme_heat: ["避暑", "怕热", "不要太热", "cool weather"],
  quiet: ["人少", "不要拥挤", "安静", "quiet", "less crowded"],
  relaxed: ["悠闲", "不要太赶", "轻松", "relaxed", "slow pace"],
  beach_water: ["海边", "沙滩", "海岛", "beach", "island"],
  history_civilization: ["历史", "古迹", "博物馆", "history", "museum"],
  animals_nature: ["动物", "恐龙", "自然", "wildlife", "dinosaur", "nature"],
  science_machines: [
    "汽车",
    "飞机",
    "铁路",
    "工程",
    "科学",
    "cars",
    "airplanes",
    "railways",
    "engineering",
    "science",
  ],
  parks_entertainment: ["主题公园", "乐园", "theme park"],
};

const CHINESE_MONTHS: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
  十一: 11,
  十二: 12,
};

const ENGLISH_MONTHS: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

const MONTH_NAMES = Object.keys(ENGLISH_MONTHS);
const LAND_TYPES = new Set([
  "city",
  "local_destination",
  "tourism_region",
  "mountain_or_scenic_area",
  "heritage_or_scenic_area",
]);
const RAIL_TYPES = new Set(["city", "local_destination", "tourism_region"]);
const AIR_TYPES = new Set(["city", "tourism_region"]);

function parseContext(text: string) {
  const normalized = text.toLowerCase();
  const origin =
    [...catalog.destinations]
      .sort((a, b) => b.nameZh.length - a.nameZh.length)
      .find(
        (destination) =>
          text.includes(`从${destination.nameZh}`) ||
          text.includes(`${destination.nameZh}出发`) ||
          normalized.includes(`origin ${destination.nameZh.toLowerCase()}`) ||
          (destination.nameEn !== null &&
            (normalized.includes(`origin ${destination.nameEn.toLowerCase()}`) ||
              normalized.includes(`from ${destination.nameEn.toLowerCase()}`) ||
              normalized.includes(
                `depart from ${destination.nameEn.toLowerCase()}`,
              ))),
      ) ?? null;
  const numericMonth = text.match(/(?:^|\D)(1[0-2]|[1-9])\s*月/);
  const chineseMonth = text.match(/(十一|十二|十|[一二三四五六七八九])月/);
  const englishMonth =
    Object.entries(ENGLISH_MONTHS).find(([name]) =>
      new RegExp(`\\b${name}\\b`).test(normalized),
    )?.[1] ?? null;
  const travelMonth = numericMonth
    ? Number(numericMonth[1])
    : chineseMonth
      ? CHINESE_MONTHS[chineseMonth[1]]
      : englishMonth;
  const durationMatch = text.match(/(?:^|\D)([1-9]|[12]\d|30)\s*天/);
  const durationDaysMatch = normalized.match(
    /\b([1-9]|[12]\d|30)\s*days?\b/,
  );
  const budgetMatch = text.match(
    /(?:预算|budget)[^\d]{0,12}([\d,]+(?:\.\d+)?)\s*(?:元|CNY|RMB)?/i,
  );
  const detectedPreferences = Object.entries(CONVERSATION_PREFERENCES)
    .filter(([, keywords]) =>
      keywords.some((keyword) => normalized.includes(keyword.toLowerCase())),
    )
    .map(([preference]) => preference);
  return {
    originCityZh: origin?.nameZh ?? null,
    originCityEn: origin?.nameEn ?? null,
    travelMonth,
    durationDays: durationMatch
      ? Number(durationMatch[1])
      : durationDaysMatch
        ? Number(durationDaysMatch[1])
        : null,
    totalBudgetCny: budgetMatch
      ? Number(budgetMatch[1].replaceAll(",", ""))
      : null,
    detectedPreferences,
  };
}

function haversineKm(
  originLatitude: number,
  originLongitude: number,
  destinationLatitude: number,
  destinationLongitude: number,
) {
  const earthRadiusKm = 6371.0088;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const originLat = toRadians(originLatitude);
  const destinationLat = toRadians(destinationLatitude);
  const deltaLat = destinationLat - originLat;
  const deltaLon = toRadians(destinationLongitude - originLongitude);
  const value =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(originLat) *
      Math.cos(destinationLat) *
      Math.sin(deltaLon / 2) ** 2;
  return (
    earthRadiusKm *
    2 *
    Math.atan2(Math.sqrt(value), Math.sqrt(1 - value))
  );
}

function roundQuarterHour(hours: number) {
  return Math.max(15, Math.round(hours * 4) * 15);
}

function fastestModeledDuration(hours: number) {
  return roundQuarterHour(Math.max(0.25, hours * 0.88));
}

function estimateTravelTimes(
  distanceKm: number,
  destinationType: string,
): TransportOption[] {
  const options: TransportOption[] = [];
  const routeDistance = distanceKm * 1.18;

  if (LAND_TYPES.has(destinationType) && distanceKm <= 1200) {
    const driving = fastestModeledDuration(
      routeDistance / 72 + Math.floor(routeDistance / 300) * 0.3,
    );
    if (driving <= 360) {
      options.push({
        mode: "driving",
        durationMinutes: driving,
        status: "modeled",
        routeVerified: false,
      });
    }
  }
  if (
    RAIL_TYPES.has(destinationType) &&
    distanceKm >= 45 &&
    distanceKm <= 1800
  ) {
    const highSpeedRail = fastestModeledDuration(1.25 + routeDistance / 230);
    options.push({
      mode: "high_speed_rail",
      durationMinutes: highSpeedRail,
      status: "modeled",
      routeVerified: false,
    });
  }
  if (
    RAIL_TYPES.has(destinationType) &&
    distanceKm >= 160 &&
    distanceKm <= 2200
  ) {
    const regularRail = fastestModeledDuration(1.4 + routeDistance / 90);
    options.push({
      mode: "regular_rail",
      durationMinutes: regularRail,
      status: "modeled",
      routeVerified: false,
    });
  }
  if (
    AIR_TYPES.has(destinationType) &&
    distanceKm >= 650 &&
    distanceKm <= 3200
  ) {
    const flight = fastestModeledDuration(3.2 + distanceKm / 720);
    options.push({
      mode: "flight",
      durationMinutes: flight,
      status: "modeled",
      routeVerified: false,
    });
  }
  return options;
}

function attractionMatchesInterest(
  attraction: Attraction,
  interest: InterestValue,
) {
  const targetTags = new Set(INTEREST_TO_TAGS[interest]);
  if (!attraction.interestTags.some((tag) => targetTags.has(tag))) {
    return false;
  }
  const evidencePattern = SPECIALIZED_INTEREST_EVIDENCE[interest];
  if (!evidencePattern) return true;
  const evidenceText = [
    attraction.nameZh,
    attraction.nameRomanized,
  ].join(" ");
  const exclusionPattern = SPECIALIZED_INTEREST_EXCLUSIONS[interest];
  return (
    evidencePattern.test(evidenceText) &&
    !(exclusionPattern?.test(evidenceText) ?? false)
  );
}

function estimateAccessCostCny(
  distanceKm: number,
  options: TransportOption[],
  travelerEquivalent: number,
  youngestAge: number,
) {
  const routeDistance = distanceKm * 1.18;
  const costs = options
    .filter(
      (option) =>
        option.mode !== "regular_rail" ||
        option.durationMinutes <= (youngestAge <= 5 ? 480 : 720),
    )
    .map((option) => {
      if (option.mode === "driving") return routeDistance * 0.75 * 2;
      if (option.mode === "high_speed_rail") {
        return routeDistance * 0.46 * travelerEquivalent * 2;
      }
      if (option.mode === "regular_rail") {
        return routeDistance * 0.24 * travelerEquivalent * 2;
      }
      return (
        Math.max(450, 280 + distanceKm * 0.35) *
        travelerEquivalent *
        2
      );
    });
  return costs.length > 0 ? Math.min(...costs) : null;
}

function roundMoney(value: number) {
  return Math.max(0, Math.round(value / 50) * 50);
}

function estimateTripCost(
  request: RecommendationRequest,
  parsedContext: ReturnType<typeof parseContext>,
  distanceKm: number | null,
  transportOptions: TransportOption[],
  destination: Destination,
): TripCostEstimate | null {
  if (parsedContext.durationDays === null) return null;
  const durationDays = parsedContext.durationDays;
  const nights = Math.max(1, durationDays - 1);
  const travelerEquivalent =
    request.adultCount +
    request.children.reduce(
      (sum, child) =>
        sum + (child.ageYears < 2 ? 0.15 : child.ageYears <= 5 ? 0.5 : child.ageYears <= 11 ? 0.75 : 1),
      0,
    );
  const youngestAge = Math.min(
    ...request.children.map((child) => child.ageYears),
  );
  const roomCount = Math.max(
    1,
    Math.ceil((request.adultCount + request.children.length) / 3),
  );
  const peakOverlap = peakSeasonOverlaps(
    destination.peakSeasonPeriods,
    parsedContext.travelMonth,
  );
  const demandMultiplier =
    peakOverlap === true
      ? 1.15
      : destination.crowdingPressureLevel === "high"
        ? 1.08
        : 1;
  const accessMedian =
    distanceKm === null
      ? null
      : estimateAccessCostCny(
          distanceKm,
          transportOptions,
          travelerEquivalent,
          youngestAge,
        );
  const access =
    accessMedian === null
      ? null
      : {
          minCny: roundMoney(accessMedian * 0.75),
          maxCny: roundMoney(accessMedian * 1.35 * demandMultiplier),
        };
  const accommodation = {
    minCny: roundMoney(280 * roomCount * nights),
    maxCny: roundMoney(480 * roomCount * nights * demandMultiplier),
  };
  const meals = {
    minCny: roundMoney(90 * travelerEquivalent * durationDays),
    maxCny: roundMoney(150 * travelerEquivalent * durationDays),
  };
  const localTransport = {
    minCny: roundMoney(70 * durationDays),
    maxCny: roundMoney(130 * durationDays * demandMultiplier),
  };
  const activities = {
    minCny: roundMoney(40 * travelerEquivalent * durationDays),
    maxCny: roundMoney(100 * travelerEquivalent * durationDays),
  };
  const total =
    access === null
      ? null
      : {
          minCny:
            access.minCny +
            accommodation.minCny +
            meals.minCny +
            localTransport.minCny +
            activities.minCny,
          maxCny:
            access.maxCny +
            accommodation.maxCny +
            meals.maxCny +
            localTransport.maxCny +
            activities.maxCny,
        };
  const budget = parsedContext.totalBudgetCny;
  const midpoint =
    total === null ? null : (total.minCny + total.maxCny) / 2;
  const status =
    budget === null || total === null
      ? "unavailable"
      : total.maxCny <= budget
          ? "within_budget"
          : total.minCny <= budget &&
              midpoint !== null &&
              midpoint <= budget
            ? "borderline"
            : "over_budget";
  return {
    currency: "CNY",
    status,
    durationDays,
    travelerEquivalent: Math.round(travelerEquivalent * 100) / 100,
    access,
    accommodation,
    meals,
    localTransport,
    activities,
    total,
    modelVersion: "trip_cost_floor_v1",
  };
}

function peakSeasonOverlaps(periods: string[], month: number | null) {
  if (month === null) return null;
  const monthName = MONTH_NAMES[month - 1];
  return periods.some((period) => period.toLowerCase().includes(monthName));
}

function scoreDestination(
  destination: Destination,
  request: RecommendationRequest,
  parsedContext: ReturnType<typeof parseContext>,
  interests: InterestValue[],
  tripCostEstimate: TripCostEstimate | null,
) {
  let score = 45;
  const reasonCodes: string[] = [];
  const cautionCodes: string[] = ["modeled_family_convenience"];
  const matchedInterests: InterestValue[] = [];
  const matchingAttractions: Attraction[] = [];

  const matchesByInterest = new Map<InterestValue, Attraction[]>();
  for (const interest of interests) {
    const matches = destination.attractions.filter((attraction) =>
      attractionMatchesInterest(attraction, interest),
    );
    matchesByInterest.set(interest, matches);
    if (matches.length > 0) {
      matchedInterests.push(interest);
      for (const attraction of matches.slice(0, 2)) {
        const existing = matchingAttractions.find(
          (item) => item.attractionId === attraction.attractionId,
        );
        if (existing) {
          if (!existing.matchedInterests.includes(interest)) {
            existing.matchedInterests.push(interest);
          }
        } else {
          matchingAttractions.push({
            ...attraction,
            matchedInterests: [interest],
          });
        }
      }
    }
  }

  const explicitChildCoverages = request.children
    .filter((child) => child.interests.length > 0)
    .map(
      (child) =>
        child.interests.filter(
          (interest) => (matchesByInterest.get(interest)?.length ?? 0) > 0,
        ).length / child.interests.length,
    );
  const contextInterests = interests.filter(
    (interest) =>
      !request.children.some((child) => child.interests.includes(interest)),
  );
  if (contextInterests.length > 0) {
    explicitChildCoverages.push(
      contextInterests.filter(
        (interest) => (matchesByInterest.get(interest)?.length ?? 0) > 0,
      ).length / contextInterests.length,
    );
  }

  if (explicitChildCoverages.length > 0) {
    const minimumCoverage = Math.min(...explicitChildCoverages);
    const averageCoverage =
      explicitChildCoverages.reduce((sum, value) => sum + value, 0) /
      explicitChildCoverages.length;
    const familyCoverage = minimumCoverage * 0.65 + averageCoverage * 0.35;
    const youngestAge = Math.min(
      ...request.children.map((child) => child.ageYears),
    );
    const interestWeight = youngestAge <= 2 ? 22 : youngestAge <= 5 ? 30 : 36;
    score += interestWeight * familyCoverage;
    if (matchedInterests.length > 0) reasonCodes.push("interest_match");
    else cautionCodes.push("no_interest_match");
  } else {
    reasonCodes.push("general_match");
  }

  if (destination.modeledConvenienceScore !== null) {
    score += destination.modeledConvenienceScore / 20;
  }

  const youngestAge = Math.min(...request.children.map((child) => child.ageYears));
  const strollerNeeded = request.children.some(
    (child) => child.strollerRequired,
  );
  if (destination.elevationM !== null) {
    if (destination.elevationM >= 3000) {
      score -= youngestAge <= 2 ? 24 : youngestAge <= 5 ? 18 : 8;
      cautionCodes.push("high_altitude");
    } else if (destination.elevationM >= 2000) {
      score -= youngestAge <= 2 ? 12 : youngestAge <= 5 ? 8 : 3;
      cautionCodes.push("moderate_altitude");
    } else if (youngestAge <= 5) {
      score += 3;
      reasonCodes.push("low_altitude");
    }
  }
  if (
    strollerNeeded &&
    !["city", "island"].includes(destination.destinationType)
  ) {
    score -= 8;
    cautionCodes.push("stroller_unverified");
  }

  const climate = parsedContext.travelMonth
    ? destination.climate[String(parsedContext.travelMonth)]
    : null;
  if (
    climate?.temperatureMeanC !== null &&
    climate?.temperatureMeanC !== undefined &&
    parsedContext.detectedPreferences.includes("avoid_extreme_heat")
  ) {
    if (climate.temperatureMeanC <= 24) {
      score += youngestAge <= 5 ? 10 : 6;
      reasonCodes.push("climate_fit");
    } else if (climate.temperatureMeanC >= 28) {
      score -= youngestAge <= 5 ? 14 : 8;
      cautionCodes.push("hot_month");
    }
  }

  if (parsedContext.detectedPreferences.includes("quiet")) {
    if (destination.crowdingPressureLevel === "low") {
      score += youngestAge <= 5 ? 9 : 5;
      reasonCodes.push("low_crowding");
    } else if (destination.crowdingPressureLevel === "high") {
      score -= youngestAge <= 5 ? 9 : 5;
      cautionCodes.push("high_crowding");
    }
  }

  if (tripCostEstimate?.status === "within_budget") {
    score += 8;
    reasonCodes.push("trip_budget_fit");
  } else if (tripCostEstimate?.status === "borderline") {
    score -= 4;
    cautionCodes.push("trip_budget_tight");
  } else if (tripCostEstimate?.status === "over_budget") {
    score -= 35;
    cautionCodes.push("trip_over_budget");
  } else if (
    parsedContext.totalBudgetCny !== null &&
    tripCostEstimate?.status === "unavailable"
  ) {
    score -= 20;
    cautionCodes.push("trip_cost_unavailable");
  }

  return {
    score: Math.max(0, Math.min(100, Math.round(score * 100) / 100)),
    reasonCodes,
    cautionCodes,
    matchedInterests,
    matchingAttractions: matchingAttractions.slice(0, 5),
  };
}

export function recommend(
  request: RecommendationRequest,
): RecommendationResponse {
  const startedAt = performance.now();
  const parsedContext = parseContext(request.conversationContext);
  const interestSet = new Set<InterestValue>();
  request.children.forEach((child) =>
    child.interests.forEach((interest) => interestSet.add(interest)),
  );
  parsedContext.detectedPreferences.forEach((preference) => {
    if (preference in INTEREST_TO_TAGS) {
      interestSet.add(preference as InterestValue);
    }
  });
  const interests = [...interestSet].sort();
  const origin = parsedContext.originCityZh
    ? catalog.destinations.find(
        (destination) => destination.nameZh === parsedContext.originCityZh,
      )
    : null;

  const recommendations = catalog.destinations
    .filter((destination) => destination.destinationId !== origin?.destinationId)
    .map((destination) => {
      const distanceKm =
        origin?.latitude !== null &&
        origin?.latitude !== undefined &&
        origin.longitude !== null &&
        destination.latitude !== null &&
        destination.longitude !== null
          ? haversineKm(
              origin.latitude,
              origin.longitude,
              destination.latitude,
              destination.longitude,
            )
          : null;
      const transportOptions =
        distanceKm === null
          ? []
          : estimateTravelTimes(distanceKm, destination.destinationType);
      const tripCostEstimate = estimateTripCost(
        request,
        parsedContext,
        distanceKm,
        transportOptions,
        destination,
      );
      const scored = scoreDestination(
        destination,
        request,
        parsedContext,
        interests,
        tripCostEstimate,
      );
      const climate = parsedContext.travelMonth
        ? destination.climate[String(parsedContext.travelMonth)]
        : null;
      if (distanceKm !== null && distanceKm < 500) {
        scored.score += 3;
        scored.reasonCodes.push("shorter_access");
      }
      return {
        destinationId: destination.destinationId,
        nameZh: destination.nameZh,
        nameEn: destination.nameEn ?? destination.nameRomanized,
        provinceNameZh: destination.provinceNameZh,
        provinceNameEn: destination.provinceNameEn,
        ...scored,
        peakSeasonPeriods: destination.peakSeasonPeriods,
        peakSeasonOverlap: peakSeasonOverlaps(
          destination.peakSeasonPeriods,
          parsedContext.travelMonth,
        ),
        crowdingPressureLevel: destination.crowdingPressureLevel,
        climateContext:
          climate && parsedContext.travelMonth
            ? {
                month: parsedContext.travelMonth,
                temperatureMinC: climate.temperatureMinC,
                temperatureMeanC: climate.temperatureMeanC,
                temperatureMaxC: climate.temperatureMaxC,
                precipitationMm: climate.precipitationMm,
                status: "historical_monthly_normal" as const,
                referencePeriod: "1970-2000" as const,
              }
            : null,
        distanceKm: distanceKm === null ? null : Math.round(distanceKm * 10) / 10,
        transportOptions,
        tripCostEstimate,
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.distanceKm ?? Number.POSITIVE_INFINITY) -
          (b.distanceKm ?? Number.POSITIVE_INFINITY) ||
        a.nameZh.localeCompare(b.nameZh, "zh-CN"),
    )
  const resultLimit = Math.min(request.resultLimit ?? 5, 5);
  const budgetConstrained =
    parsedContext.totalBudgetCny !== null &&
    parsedContext.durationDays !== null &&
    origin !== null;
  const eligibleRecommendations = budgetConstrained
    ? recommendations.filter(
        (destination) =>
          destination.tripCostEstimate?.status === "within_budget" ||
          destination.tripCostEstimate?.status === "borderline",
      )
    : recommendations;
  const selectedRecommendations = eligibleRecommendations
    .slice(0, resultLimit)
    .map((destination, index) => {
      const { score, ...publicDestination } = destination;
      void score;
      return {
        ...publicDestination,
        rank: index + 1,
      };
    });

  return {
    requestId: crypto.randomUUID(),
    generatedAt: new Date().toISOString(),
    latencyMs: Math.round((performance.now() - startedAt) * 100) / 100,
    mode: "stable_reference_fallback",
    liveRetrievalStatus: "not_configured",
    catalogSchemaVersion: catalog.schemaVersion,
    parsedContext,
    recommendations: selectedRecommendations,
    limitations: [
      "The MVP uses deterministic parsing instead of an LLM.",
      "Transport durations show the fastest modeled time and do not verify routes or schedules.",
      "Trip-cost ranges are conservative model outputs, not live quotes or bookable prices.",
      "Historical climate normals are not a weather forecast.",
      "Attraction descriptions are limited to source-backed catalog fields.",
    ],
  };
}
