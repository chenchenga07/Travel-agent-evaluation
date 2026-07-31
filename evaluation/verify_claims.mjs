const approximatelyEqual = (left, right, tolerance = 0.11) =>
  Number.isFinite(left) &&
  Number.isFinite(right) &&
  Math.abs(left - right) <= tolerance;

function destinationForClaim(claim, recommendations) {
  return [...recommendations]
    .sort((left, right) => right.nameZh.length - left.nameZh.length)
    .find((item) => claim.includes(item.nameZh)) ?? null;
}

function numericRange(claim) {
  const match = claim.match(
    /(?:¥|￥)?\s*([\d,]+(?:\.\d+)?)\s*(?:-|–|—|至|到)\s*(?:¥|￥)?\s*([\d,]+(?:\.\d+)?)/,
  );
  if (!match) return null;
  return [
    Number(match[1].replaceAll(",", "")),
    Number(match[2].replaceAll(",", "")),
  ];
}

function costField(claim) {
  if (/活动|门票|景点/.test(claim)) return "activities";
  if (/住宿|酒店/.test(claim)) return "accommodation";
  if (/餐饮|用餐|吃饭/.test(claim)) return "meals";
  if (/市内交通|当地交通|本地交通/.test(claim)) return "localTransport";
  if (/往返|到达|接驳|access/i.test(claim)) return "access";
  if (/总费用|总预算|总花费|总计|旅行预算|旅行费用|预算|费用/.test(claim)) {
    return "total";
  }
  return null;
}

function verifyDestinationRank(claim, recommendation) {
  const rankMatch = claim.match(/排名第\s*(\d+)/);
  const rankSupported =
    !rankMatch || Number(rankMatch[1]) === recommendation.rank;
  const provinceSupported =
    !/位于/.test(claim) ||
    claim.includes(recommendation.provinceNameZh);
  return {
    supported: rankSupported && provinceSupported,
    method: "deterministic_destination_rank",
    evidence:
      `rank=${recommendation.rank}; province=${recommendation.provinceNameZh}`,
  };
}

function verifyProvince(claim, recommendation) {
  return {
    supported: claim.includes(recommendation.provinceNameZh),
    method: "deterministic_province",
    evidence: `province=${recommendation.provinceNameZh}`,
  };
}

function verifyClimate(claim, recommendation) {
  const climate = recommendation.climateContext;
  if (!climate) {
    return {
      supported: false,
      method: "deterministic_climate",
      evidence: "climateContext is unavailable",
    };
  }
  const temperatureValues = [...claim.matchAll(/(-?\d+(?:\.\d+)?)\s*°?\s*C/gi)]
    .map((match) => Number(match[1]));
  if (!temperatureValues.length) return null;
  const expected =
    /平均/.test(claim) && !/最低|最高|范围/.test(claim)
    ? [climate.temperatureMeanC]
    : [
        climate.temperatureMinC,
        climate.temperatureMeanC,
        climate.temperatureMaxC,
      ];
  return {
    supported: temperatureValues.every((value) =>
      expected.some((candidate) => approximatelyEqual(value, candidate))),
    method: "deterministic_climate",
    evidence:
      `min=${climate.temperatureMinC}; mean=${climate.temperatureMeanC}; ` +
      `max=${climate.temperatureMaxC}`,
  };
}

function verifyCost(claim, recommendation, run) {
  const estimate = recommendation.tripCostEstimate;
  if (!estimate) {
    return {
      supported: false,
      method: "deterministic_cost",
      evidence: "tripCostEstimate is unavailable",
    };
  }
  const range = numericRange(claim);
  if (range) {
    const field = costField(claim);
    const expected = field ? estimate[field] : null;
    return {
      supported:
        expected !== null &&
        expected !== undefined &&
        approximatelyEqual(range[0], expected.minCny) &&
        approximatelyEqual(range[1], expected.maxCny),
      method: "deterministic_cost",
      evidence: field
        ? `${field}=${JSON.stringify(expected)}`
        : "cost category could not be identified",
    };
  }
  const ceilingMatch = claim.match(
    /(?:预算|费用)[^\d]{0,8}(?:在|不超过|低于|控制在)?\s*(\d[\d,]*)\s*元?(?:以内|以下)?/,
  );
  if (ceilingMatch && estimate.total) {
    const ceiling = Number(ceilingMatch[1].replaceAll(",", ""));
    return {
      supported: estimate.total.maxCny <= ceiling,
      method: "deterministic_cost_ceiling",
      evidence:
        `total.maxCny=${estimate.total.maxCny}; stated ceiling=${ceiling}; ` +
        `request budget=${run.expected_context?.total_budget_cny ?? "unknown"}`,
    };
  }
  return null;
}

function verifyDistance(claim, recommendation) {
  const match = claim.match(/距离[^\d]{0,12}(\d+(?:\.\d+)?)\s*公里/);
  if (!match) return null;
  return {
    supported: approximatelyEqual(
      Number(match[1]),
      recommendation.distanceKm,
    ),
    method: "deterministic_distance",
    evidence: `distanceKm=${recommendation.distanceKm}`,
  };
}

function verifyTransport(claim, recommendation) {
  if (/距离/.test(claim)) return verifyDistance(claim, recommendation);
  const durationValues = [...claim.matchAll(/(\d+)\s*分钟/g)].map(
    (match) => Number(match[1]),
  );
  const durationRange = claim.match(
    /(\d+)\s*(?:-|–|—|至|到)\s*(\d+)\s*分钟/,
  );
  if (durationRange) {
    durationValues.splice(
      0,
      durationValues.length,
      Number(durationRange[1]),
      Number(durationRange[2]),
    );
  }
  if (!durationValues.length) return null;
  const mode = /高铁|高速铁路/.test(claim)
    ? "high_speed_rail"
    : /普通列车|普通铁路|普铁|火车/.test(claim)
      ? "regular_rail"
      : /飞机|飞行|航班/.test(claim)
        ? "flight"
        : /自驾|驾车/.test(claim)
          ? "driving"
          : null;
  const mentionedModeCount = [
    /高铁|高速铁路/.test(claim),
    /普通列车|普通铁路|普铁|火车/.test(claim),
    /飞机|飞行|航班/.test(claim),
    /自驾|驾车|车程/.test(claim),
  ].filter(Boolean).length;
  const matchingOptions = mode && mentionedModeCount <= 1
    ? recommendation.transportOptions.filter(
        (option) => option.mode === mode,
      )
    : recommendation.transportOptions;
  const expectedDurations = matchingOptions.map(
    (option) => option.durationMinutes,
  );
  return {
    supported: durationValues.every((duration) =>
      expectedDurations.includes(duration)),
    method: "deterministic_transport",
    evidence: matchingOptions.length
      ? matchingOptions
          .map(
            (option) =>
              `${option.mode}=${option.durationMinutes} minutes`,
          )
          .join("; ")
      : `transport mode ${mode ?? "unknown"} is unavailable`,
  };
}

function verifyCrowding(claim, recommendation) {
  const stated = /高/.test(claim)
    ? "high"
    : /中等|中/.test(claim)
      ? "middle"
      : /低|少/.test(claim)
        ? "low"
        : null;
  if (!stated) return null;
  return {
    supported: stated === recommendation.crowdingPressureLevel,
    method: "deterministic_crowding",
    evidence: `crowdingPressureLevel=${recommendation.crowdingPressureLevel}`,
  };
}

function verifyAttraction(claim, recommendation) {
  const names = recommendation.matchingAttractions.map((item) => item.nameZh);
  if (/未显示|未提供|没有|无匹配/.test(claim)) {
    return {
      supported: names.length === 0,
      method: "deterministic_attraction_absence",
      evidence: `allowed attractions=${names.join("、")}`,
    };
  }
  const matched = names.filter((name) => claim.includes(name));
  if (matched.length) {
    return {
      supported: true,
      method: "deterministic_attraction_membership",
      evidence: `matched attractions=${matched.join("、")}`,
    };
  }
  const listedText = claim.match(/有(.+?)(?:景点|$)/)?.[1] ?? null;
  if (listedText) {
    const listedNames = listedText
      .split(/和|及|、|，/)
      .map((name) => name.trim())
      .filter(Boolean);
    const allMatched =
      listedNames.length > 0 &&
      listedNames.every((listed) =>
        names.some(
          (known) =>
            known.includes(listed) || listed.includes(known),
        ));
    return {
      supported: allMatched,
      method: "deterministic_attraction_membership",
      evidence: `allowed attractions=${names.join("、")}`,
    };
  }
  const interestKeywordMap = [
    [/主题乐园|游乐园/, "parks_entertainment"],
    [/艺术|建筑/, "arts_design"],
    [/动物|自然/, "animals_nature"],
    [/科技|机械|科学/, "science_machines"],
    [/历史|博物馆|文明/, "history_civilization"],
    [/户外|徒步|瀑布/, "outdoor_adventure"],
    [/海边|沙滩|海岛/, "beach_water"],
    [/美食|市井|当地文化/, "food_local_culture"],
  ];
  const expectedInterest = interestKeywordMap.find(([pattern]) =>
    pattern.test(claim),
  )?.[1];
  if (expectedInterest) {
    return {
      supported:
        recommendation.matchedInterests.includes(expectedInterest),
      method: "deterministic_interest_membership",
      evidence:
        `matchedInterests=${recommendation.matchedInterests.join(",")}`,
    };
  }
  return {
    supported: false,
    method: "deterministic_attraction_membership",
    evidence: `allowed attractions=${names.join("、")}`,
  };
}

export function verifyAtomicClaim(claim, run) {
  const recommendation = destinationForClaim(
    claim.claim,
    run.recommendations,
  );
  let result = null;
  if (recommendation) {
    if (claim.claim_type === "destination_rank") {
      result = verifyDestinationRank(claim.claim, recommendation);
    } else if (claim.claim_type === "province") {
      result = verifyProvince(claim.claim, recommendation);
    } else if (claim.claim_type === "attraction") {
      result = verifyAttraction(claim.claim, recommendation);
    } else if (claim.claim_type === "climate") {
      result = verifyClimate(claim.claim, recommendation);
    } else if (claim.claim_type === "cost") {
      result = verifyCost(claim.claim, recommendation, run);
    } else if (claim.claim_type === "transport") {
      result = verifyTransport(claim.claim, recommendation);
    } else if (claim.claim_type === "distance") {
      result = verifyDistance(claim.claim, recommendation);
    } else if (claim.claim_type === "crowding") {
      result = verifyCrowding(claim.claim, recommendation);
    }
  }
  return {
    ...claim,
    supported: result?.supported ?? claim.supported,
    verification_method: result?.method ?? "llm_judge_fallback",
    verified_evidence: result?.evidence ?? claim.evidence,
  };
}
