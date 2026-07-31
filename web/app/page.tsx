"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  INTEREST_OPTIONS,
  type AttractionReference,
  type ChildInput,
  type InterestValue,
  type Locale,
  type Recommendation,
  type RecommendationResponse,
  type TripCostEstimate,
  type TransportOption,
} from "../lib/contracts";

const DEFAULT_CHILD: ChildInput = {
  ageYears: 3,
  interests: ["animals_nature"],
  strollerRequired: false,
};

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text?: string;
  response?: RecommendationResponse;
};

const COPY = {
  "zh-CN": {
    brand: "宝贝出发",
    productLine: "亲子目的地推荐",
    stableStatus: "稳定参考层 · 114个目的地",
    profileEyebrow: "家庭画像",
    profileTitle: "同行人",
    adults: "成人",
    children: "儿童",
    child: "孩子",
    age: "年龄",
    underOne: "1岁以下",
    yearsOld: "岁",
    interests: "兴趣",
    selected: "项已选择",
    stroller: "需要使用推车",
    conversationEyebrow: "补充需求",
    conversationTitle: "旅行对话",
    conversationHelp: "告诉我出发地、月份、天数、预算和偏好；收到推荐后可以继续补充或修改要求。",
    conversationPlaceholder: "例如：从深圳出发，8月旅行5天，希望避暑、节奏轻松，也不要太拥挤。",
    chatWelcome: "你好，我会结合家庭成员、预算和兴趣筛选目的地。先告诉我这次旅行的基本要求吧。",
    submit: "发送",
    loading: "正在筛选…",
    topFiveEyebrow: "稳定层推荐",
    topFiveTitle: "推荐目的地",
    emptyTitle: "先告诉我这次旅行的需求",
    emptyBody: "结构化家庭信息会与对话中的出发地、日期和偏好一起用于筛选。",
    parser: "已识别",
    origin: "出发地",
    month: "月份",
    duration: "天数",
    budget: "预算",
    notDetected: "未识别",
    days: "天",
    historicalTemperature: "历史气温范围",
    temperatureUnavailable: "未选择月份",
    climateNote: "历史月度常态，不是天气预报",
    crowding: "高峰拥挤度",
    peakSeason: "旺季",
    tripOverlapsPeak: "行程与旺季重合",
    yes: "是",
    no: "否",
    unknown: "未知",
    low: "低",
    middle: "中",
    high: "高",
    transport: "预计交通时间",
    transportUnavailable: "需要实时查询后确认",
    modeled: "最快模型估算，未核实实际线路",
    driving: "自驾",
    highSpeedRail: "高铁",
    regularRail: "普通列车",
    flight: "飞机",
    interestMatches: "孩子可能感兴趣",
    close: "关闭",
    poiProfile: "景点参考资料",
    whyRelevant: "为什么可能适合",
    knownDetails: "数据库中的已知信息",
    type: "类型",
    interestThemes: "兴趣主题",
    rating: "历史评分",
    address: "地址",
    source: "来源",
    sourceDate: "数据快照",
    openSource: "打开来源页面",
    noVerifiedDescription: "稳定参考层暂未收录经过验证的景点介绍。以下内容仅根据景点类型、兴趣标签和来源记录概括。",
    sourceLimitation: "名称、评分和标签来自历史景点目录，出行前需要核实开放状态和运营信息。",
    requestFailed: "推荐请求暂时无法完成。",
    generalSummary: "该目的地在当前稳定参考层中呈现出较均衡的亲子旅行条件。",
    interestSummary: "景点目录与孩子对{interests}的兴趣匹配较好，{pois}是其中较相关的候选。",
    climateFitSummary: "历史气候与避开酷热的要求较吻合。",
    lowCrowdingSummary: "相对高峰拥挤压力较低。",
    shortAccessSummary: "从识别到的出发地前往，距离相对较近。",
    budgetAccessSummary: "按当前出行人数估算，往返交通对总预算的压力相对较小。",
    lowAltitudeSummary: "低海拔对低龄儿童更容易安排。",
    poiSummary: "{poi}属于{type}类兴趣点，与{themes}主题相关。",
    noInterest: "未设置兴趣",
    noMatchingPoi: "暂无经过兴趣证据校验的景点。",
    estimatedCost: "预计总费用",
    modeledCost: "模型估算，不是实时报价",
    costWithin: "预算内",
    costTight: "预算偏紧",
    costUnavailable: "费用信息不足",
    assistantIntro: "根据你们的家庭情况和旅行要求，我建议优先考虑：",
    assistantReason: "{poi}与孩子的{interest}兴趣较相关",
    assistantGeneralReason: "家庭旅行条件和当前要求相对匹配",
    assistantCostBreakdown: "首选目的地费用拆解：往返交通{access}，住宿{stay}，餐饮{meals}，市内交通{local}，门票与活动{activities}；总计{total}。",
    costDisclaimer: "以上是保守的距离与日均消费模型区间，不代表实时票价、酒店报价或可预订价格。",
    poiInlineReason: "{type}，与{interest}兴趣相关。",
    liveStatus: "实时路线、天气和开放信息尚未接入",
  },
  en: {
    brand: "Little Explorers",
    productLine: "Family destination discovery",
    stableStatus: "Stable reference · 114 destinations",
    profileEyebrow: "Family profile",
    profileTitle: "Travel party",
    adults: "Adults",
    children: "Children",
    child: "Child",
    age: "Age",
    underOne: "Under 1",
    yearsOld: "years",
    interests: "Interests",
    selected: "selected",
    stroller: "Stroller required",
    conversationEyebrow: "Travel context",
    conversationTitle: "Trip conversation",
    conversationHelp: "Share origin, month, duration, budget, and preferences. You can refine the request after every shortlist.",
    conversationPlaceholder: "For example: Depart from Shenzhen in August for 5 days. We prefer cool weather, a relaxed pace, and less crowded places.",
    chatWelcome: "Hello. I will combine your family profile, budget, and interests to shortlist destinations. Tell me the basics of this trip.",
    submit: "Send",
    loading: "Shortlisting…",
    topFiveEyebrow: "Stable-layer recommendation",
    topFiveTitle: "Recommended destinations",
    emptyTitle: "Start with your real travel needs",
    emptyBody: "The family profile will be combined with the origin, dates, and preferences in your travel note.",
    parser: "Understood",
    origin: "Origin",
    month: "Month",
    duration: "Duration",
    budget: "Budget",
    notDetected: "Not detected",
    days: "days",
    historicalTemperature: "Expected temperature",
    temperatureUnavailable: "Select a month",
    climateNote: "Historical monthly normal, not a forecast",
    crowding: "Peak crowding",
    peakSeason: "Peak season",
    tripOverlapsPeak: "Trip overlaps peak",
    yes: "Yes",
    no: "No",
    unknown: "Unknown",
    low: "Low",
    middle: "Middle",
    high: "High",
    transport: "Estimated travel time",
    transportUnavailable: "Live verification required",
    modeled: "Fastest modeled estimate; route not verified",
    driving: "Driving",
    highSpeedRail: "High-speed rail",
    regularRail: "Regular rail",
    flight: "Flight",
    interestMatches: "What may interest the children",
    close: "Close",
    poiProfile: "Attraction reference",
    whyRelevant: "Why it may fit",
    knownDetails: "Known reference fields",
    type: "Type",
    interestThemes: "Interest themes",
    rating: "Historical rating",
    address: "Address",
    source: "Source",
    sourceDate: "Data snapshot",
    openSource: "Open source page",
    noVerifiedDescription: "The stable layer does not contain a verified editorial description. The profile below uses only catalog type, interest tags, and source metadata.",
    sourceLimitation: "Names, ratings, and tags come from a historical POI catalog. Verify opening and operating information before travel.",
    requestFailed: "The recommendation request could not be completed.",
    generalSummary: "This destination presents a balanced family-travel profile within the current stable reference layer.",
    interestSummary: "Its POI catalog aligns with the children's interest in {interests}, with {pois} among the closest matches.",
    climateFitSummary: "Historical climate aligns with the request to avoid extreme heat.",
    lowCrowdingSummary: "Its relative peak crowding pressure is lower.",
    shortAccessSummary: "It is comparatively close to the detected origin.",
    budgetAccessSummary: "Modeled return access cost places relatively low pressure on the stated family budget.",
    lowAltitudeSummary: "Lower elevation may be easier to plan with younger children.",
    poiSummary: "{poi} is cataloged as a {type} POI and is associated with {themes}.",
    noInterest: "No interests selected",
    noMatchingPoi: "No attraction has passed interest-evidence validation.",
    estimatedCost: "Estimated total",
    modeledCost: "Modeled range, not a live quote",
    costWithin: "Within budget",
    costTight: "Tight budget",
    costUnavailable: "Insufficient cost data",
    assistantIntro: "Based on your family profile and travel requirements, I would prioritize:",
    assistantReason: "{poi} is relevant to the children's interest in {interest}",
    assistantGeneralReason: "Its family-travel profile is relatively aligned with the current request",
    assistantCostBreakdown: "First-choice cost breakdown: return access {access}, accommodation {stay}, meals {meals}, local transport {local}, and admissions and activities {activities}; total {total}.",
    costDisclaimer: "These are conservative distance and daily-spend model ranges, not live fares, hotel quotes, or bookable prices.",
    poiInlineReason: "A {type} attraction associated with {interest}.",
    liveStatus: "Live routes, weather, and opening information are not connected",
  },
} as const;

const TYPE_LABELS: Record<string, { zh: string; en: string }> = {
  architecture: { zh: "建筑与地标", en: "architecture and landmark" },
  art: { zh: "艺术", en: "art" },
  museum: { zh: "博物馆", en: "museum" },
  nature_and_scenery: { zh: "自然风光", en: "nature and scenery" },
  religion: { zh: "宗教文化", en: "religious culture" },
  theme_park: { zh: "主题公园", en: "theme park" },
  urban_leisure: { zh: "城市休闲", en: "urban leisure" },
  wildlife: { zh: "动物与生态", en: "wildlife and ecology" },
};

const MONTHS = {
  "zh-CN": ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

function resizeChildren(children: ChildInput[], count: number) {
  if (count <= children.length) return children.slice(0, count);
  return [
    ...children,
    ...Array.from({ length: count - children.length }, () => ({
      ...DEFAULT_CHILD,
      interests: [],
    })),
  ];
}

function replaceTemplate(
  template: string,
  values: Record<string, string>,
) {
  return Object.entries(values).reduce(
    (result, [key, value]) => result.replace(`{${key}}`, value),
    template,
  );
}

function displayDestination(
  recommendation: Recommendation,
  locale: Locale,
) {
  return locale === "zh-CN" ? recommendation.nameZh : recommendation.nameEn;
}

function displayPoi(poi: AttractionReference, locale: Locale) {
  return locale === "zh-CN" ? poi.nameZh : poi.nameRomanized;
}

function interestLabel(interest: InterestValue, locale: Locale) {
  const option = INTEREST_OPTIONS.find((item) => item.value === interest);
  if (!option) return interest;
  return locale === "zh-CN" ? option.labelZh : option.labelEn;
}

function typeLabel(type: string | null, locale: Locale) {
  if (!type) return locale === "zh-CN" ? "未分类" : "Unclassified";
  const label = TYPE_LABELS[type];
  if (!label) {
    return locale === "zh-CN"
      ? "其他景点"
      : type.replaceAll("_", " ");
  }
  return locale === "zh-CN" ? label.zh : label.en;
}

function formatDuration(
  option: TransportOption,
  locale: Locale,
) {
  const format = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    if (locale === "zh-CN") {
      if (hours === 0) return `${remainder}分钟`;
      return remainder === 0
        ? `${hours}小时`
        : `${hours}小时${remainder}分钟`;
    }
    if (hours === 0) return `${remainder} min`;
    return remainder === 0 ? `${hours}h` : `${hours}h ${remainder}m`;
  };
  return format(option.durationMinutes);
}

function formatMoneyRange(
  range: { minCny: number; maxCny: number } | null,
  locale: Locale,
) {
  if (!range) return locale === "zh-CN" ? "待确认" : "unavailable";
  const format = (value: number) =>
    `¥${value.toLocaleString(locale === "zh-CN" ? "zh-CN" : "en-US")}`;
  return `${format(range.minCny)}–${format(range.maxCny)}`;
}

function costStatusLabel(
  estimate: TripCostEstimate | null,
  locale: Locale,
) {
  const t = COPY[locale];
  if (estimate?.status === "within_budget") return t.costWithin;
  if (estimate?.status === "borderline") return t.costTight;
  return t.costUnavailable;
}

function buildPoiReason(
  poi: AttractionReference,
  locale: Locale,
) {
  const t = COPY[locale];
  const interest = poi.matchedInterests[0];
  return replaceTemplate(t.poiInlineReason, {
    type: typeLabel(poi.attractionType, locale),
    interest: interest ? interestLabel(interest, locale) : t.noInterest,
  });
}

function buildAssistantReply(
  response: RecommendationResponse,
  locale: Locale,
) {
  if (response.agentAnswer) return response.agentAnswer;
  const t = COPY[locale];
  const lines = response.recommendations.map((recommendation) => {
    const poi = recommendation.matchingAttractions[0];
    const reason = poi
      ? replaceTemplate(t.assistantReason, {
          poi: displayPoi(poi, locale),
          interest: poi.matchedInterests[0]
            ? interestLabel(poi.matchedInterests[0], locale)
            : t.noInterest,
        })
      : t.assistantGeneralReason;
    const total = formatMoneyRange(
      recommendation.tripCostEstimate?.total ?? null,
      locale,
    );
    const costStatus = costStatusLabel(
      recommendation.tripCostEstimate,
      locale,
    );
    const statusNote =
      locale === "zh-CN" ? `（${costStatus}）` : ` (${costStatus})`;
    return `${recommendation.rank}. ${displayDestination(recommendation, locale)} — ${reason}; ${t.estimatedCost} ${total}${statusNote}.`;
  });
  const firstCost = response.recommendations[0]?.tripCostEstimate;
  const breakdown =
    firstCost?.total
      ? replaceTemplate(t.assistantCostBreakdown, {
          access: formatMoneyRange(firstCost.access, locale),
          stay: formatMoneyRange(firstCost.accommodation, locale),
          meals: formatMoneyRange(firstCost.meals, locale),
          local: formatMoneyRange(firstCost.localTransport, locale),
          activities: formatMoneyRange(firstCost.activities, locale),
          total: formatMoneyRange(firstCost.total, locale),
        })
      : "";
  const fallbackDisclosure =
    response.agentStatus === "deterministic_fallback"
      ? locale === "zh-CN"
        ? "AI 回复暂时不可用，以下为规则推荐结果："
        : "The AI response is temporarily unavailable. Showing the deterministic recommendation:"
      : "";
  return [
    fallbackDisclosure,
    t.assistantIntro,
    ...lines,
    breakdown,
    t.costDisclaimer,
  ]
    .filter(Boolean)
    .join("\n");
}

function transportLabel(
  mode: TransportOption["mode"],
  locale: Locale,
) {
  const t = COPY[locale];
  return {
    driving: t.driving,
    high_speed_rail: t.highSpeedRail,
    regular_rail: t.regularRail,
    flight: t.flight,
  }[mode];
}

function translatePeakPeriod(period: string, locale: Locale) {
  if (locale === "en") return period;
  const parts = period.split("-");
  return parts
    .map((part) => {
      const index = MONTHS.en.findIndex(
        (month) => month.toLowerCase() === part.toLowerCase(),
      );
      return index >= 0 ? MONTHS["zh-CN"][index] : part;
    })
    .join("至");
}

export default function Home() {
  const [locale, setLocale] = useState<Locale>("zh-CN");
  const [adultCount, setAdultCount] = useState(2);
  const [children, setChildren] = useState<ChildInput[]>([DEFAULT_CHILD]);
  const [activeChild, setActiveChild] = useState(0);
  const [draft, setDraft] = useState(
    COPY["zh-CN"].conversationPlaceholder.replace("例如：", ""),
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [response, setResponse] = useState<RecommendationResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = COPY[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title =
      locale === "zh-CN"
        ? "宝贝出发 — 亲子目的地推荐"
        : "Little Explorers — Family Destination Discovery";
  }, [locale]);

  const currentChild = children[activeChild] ?? children[0];
  const parsedContextItems = useMemo(() => {
    if (!response) return [];
    const parsed = response.parsedContext;
    return [
      {
        label: t.origin,
        value:
          locale === "zh-CN"
            ? parsed.originCityZh
            : parsed.originCityEn,
      },
      {
        label: t.month,
        value: parsed.travelMonth
          ? MONTHS[locale][parsed.travelMonth - 1]
          : null,
      },
      {
        label: t.duration,
        value: parsed.durationDays
          ? `${parsed.durationDays}${locale === "zh-CN" ? "" : " "}${t.days}`
          : null,
      },
      {
        label: t.budget,
        value: parsed.totalBudgetCny
          ? `¥${parsed.totalBudgetCny.toLocaleString()}`
          : null,
      },
    ];
  }, [response, locale, t]);

  function changeLocale(nextLocale: Locale) {
    if (nextLocale === locale) return;
    const currentDefault = COPY[locale].conversationPlaceholder.replace(
      locale === "zh-CN" ? "例如：" : "For example: ",
      "",
    );
    if (draft === currentDefault) {
      setDraft(
        COPY[nextLocale].conversationPlaceholder.replace(
          nextLocale === "zh-CN" ? "例如：" : "For example: ",
          "",
        ),
      );
    }
    setLocale(nextLocale);
  }

  function updateChild(index: number, next: ChildInput) {
    setChildren((current) =>
      current.map((child, childIndex) =>
        childIndex === index ? next : child,
      ),
    );
  }

  function toggleInterest(interest: InterestValue) {
    const interests = currentChild.interests.includes(interest)
      ? currentChild.interests.filter((value) => value !== interest)
      : [...currentChild.interests, interest];
    updateChild(activeChild, { ...currentChild, interests });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextUserMessage = draft.trim();
    if (!nextUserMessage) return;
    const userMessages = [
      ...messages
        .filter((message) => message.role === "user")
        .map((message) => message.text ?? ""),
      nextUserMessage,
    ];
    const conversationContext = userMessages.join("\n");
    setMessages((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        role: "user",
        text: nextUserMessage,
      },
    ]);
    setDraft("");
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adultCount,
          children,
          conversationContext,
          resultLimit: 5,
        }),
      });
      if (!result.ok) throw new Error(t.requestFailed);
      const nextResponse = (await result.json()) as RecommendationResponse;
      setResponse(nextResponse);
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          response: nextResponse,
        },
      ]);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : t.requestFailed,
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand-block">
          <span className="brand-mark">
            {locale === "zh-CN" ? "宝" : "B"}
          </span>
          <div>
            <strong>{t.brand}</strong>
          </div>
        </div>
        <div className="header-actions">
          <span className="stable-badge">
            <i />
            {t.stableStatus}
          </span>
          <div className="language-switch" aria-label="Language">
            <button
              type="button"
              className={locale === "zh-CN" ? "active" : ""}
              onClick={() => changeLocale("zh-CN")}
            >
              中文
            </button>
            <button
              type="button"
              className={locale === "en" ? "active" : ""}
              onClick={() => changeLocale("en")}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      <div className="workspace">
        <form className="planner-panel" onSubmit={submit}>
          <div className="panel-heading">
            <div>
              <h1>{t.profileTitle}</h1>
            </div>
          </div>

          <div className="count-row">
            <label>
              <span>{t.adults}</span>
              <select
                value={adultCount}
                onChange={(event) => setAdultCount(Number(event.target.value))}
              >
                {Array.from({ length: 8 }, (_, index) => index + 1).map(
                  (count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label>
              <span>{t.children}</span>
              <select
                value={children.length}
                onChange={(event) => {
                  const count = Number(event.target.value);
                  setChildren((current) => resizeChildren(current, count));
                  setActiveChild((current) => Math.min(current, count - 1));
                }}
              >
                {Array.from({ length: 5 }, (_, index) => index + 1).map(
                  (count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>

          <div className="child-tabs" role="tablist">
            {children.map((_, index) => (
              <button
                type="button"
                role="tab"
                aria-selected={activeChild === index}
                className={activeChild === index ? "active" : ""}
                key={index}
                onClick={() => setActiveChild(index)}
              >
                {t.child} {index + 1}
              </button>
            ))}
          </div>

          <div className="child-controls">
            <label className="compact-field">
              <span>{t.age}</span>
              <select
                value={currentChild.ageYears}
                onChange={(event) =>
                  updateChild(activeChild, {
                    ...currentChild,
                    ageYears: Number(event.target.value),
                  })
                }
              >
                {Array.from({ length: 18 }, (_, age) => (
                  <option key={age} value={age}>
                    {age === 0 ? t.underOne : `${age} ${t.yearsOld}`}
                  </option>
                ))}
              </select>
            </label>

            <div className="interest-control">
              <div className="interest-label">
                <span>{t.interests}</span>
                <strong>
                  {currentChild.interests.length} {t.selected}
                </strong>
              </div>
              <div className="interest-button-grid">
                {INTEREST_OPTIONS.map((interest) => {
                  const selected = currentChild.interests.includes(
                    interest.value,
                  );
                  return (
                    <button
                      type="button"
                      className={selected ? "selected" : ""}
                      aria-pressed={selected}
                      key={interest.value}
                      onClick={() => toggleInterest(interest.value)}
                    >
                      {locale === "zh-CN"
                        ? interest.labelZh
                        : interest.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="stroller-toggle">
              <input
                type="checkbox"
                checked={currentChild.strollerRequired}
                onChange={(event) =>
                  updateChild(activeChild, {
                    ...currentChild,
                    strollerRequired: event.target.checked,
                  })
                }
              />
              <span>{t.stroller}</span>
            </label>
          </div>

          <div className="conversation-heading">
            <div>
              <h2>{t.conversationTitle}</h2>
            </div>
          </div>
          <div className="chat-thread" aria-live="polite">
            <div className="chat-message assistant">
              {t.chatWelcome}
            </div>
            {messages.map((message) => (
              <div
                className={`chat-message ${message.role}`}
                key={message.id}
              >
                {message.role === "assistant" && message.response
                  ? buildAssistantReply(message.response, locale)
                  : message.text}
              </div>
            ))}
          </div>
          <div className="chat-composer">
            <textarea
              className="conversation-box"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t.conversationPlaceholder}
              maxLength={2000}
              required
            />
            <button type="submit" disabled={isLoading}>
              {isLoading ? t.loading : t.submit}
              <b aria-hidden="true">→</b>
            </button>
          </div>
          <div className="planner-footer">
            <span>{draft.length}/2000</span>
            <span>{t.modeledCost}</span>
          </div>
          {error && <p className="form-error">{error}</p>}
        </form>

        <section className="results-panel" aria-live="polite">
          <div className="results-header">
            <div className="panel-heading">
              <div>
                <h2>{t.topFiveTitle}</h2>
              </div>
            </div>
            {response && (
              <span className="response-state">
                {response.latencyMs.toFixed(1)} ms · {t.liveStatus}
              </span>
            )}
          </div>

          {response ? (
            <>
              <div className="parsed-strip">
                <strong>{t.parser}</strong>
                {parsedContextItems.map((item) => (
                  <span key={item.label}>
                    {item.label}: {item.value ?? t.notDetected}
                  </span>
                ))}
              </div>
              <div className="recommendation-list">
                {response.recommendations.map((recommendation) => (
                  <article
                    className="recommendation-row"
                    key={recommendation.destinationId}
                  >
                    <div className="recommendation-rank">
                      {recommendation.rank}
                    </div>
                    <div className="recommendation-main">
                      <div className="destination-line">
                        <div>
                          <h3>{displayDestination(recommendation, locale)}</h3>
                          <span>
                            {locale === "zh-CN"
                              ? recommendation.provinceNameZh
                              : recommendation.provinceNameEn}
                          </span>
                        </div>
                        <div className="destination-metadata">
                          <div className="fact-pills">
                            <span>
                              {t.crowding}:{" "}
                              {recommendation.crowdingPressureLevel
                                ? t[recommendation.crowdingPressureLevel]
                                : t.unknown}
                            </span>
                            {recommendation.climateContext ? (
                              <span>
                                {Math.round(
                                  recommendation.climateContext.temperatureMinC ??
                                    0,
                                )}
                                –
                                {Math.round(
                                  recommendation.climateContext.temperatureMaxC ??
                                    0,
                                )}
                                °C
                              </span>
                            ) : (
                              <span>{t.temperatureUnavailable}</span>
                            )}
                          </div>
                          <div className="cost-pill">
                            <strong>{t.estimatedCost}</strong>
                            <span>
                              {recommendation.tripCostEstimate?.total
                                ? formatMoneyRange(
                                    recommendation.tripCostEstimate.total,
                                    locale,
                                  )
                                : t.costUnavailable}
                            </span>
                            <small>
                              {costStatusLabel(
                                recommendation.tripCostEstimate,
                                locale,
                              )}
                            </small>
                          </div>
                        </div>
                      </div>
                      <div className="poi-reason-list">
                        {recommendation.matchingAttractions.length > 0 ? (
                          recommendation.matchingAttractions
                            .slice(0, 2)
                            .map((poi) => (
                              <div key={poi.attractionId}>
                                <strong>{displayPoi(poi, locale)}</strong>
                                <span>{buildPoiReason(poi, locale)}</span>
                              </div>
                            ))
                        ) : (
                          <span className="no-poi">{t.noMatchingPoi}</span>
                        )}
                      </div>
                      <div className="detail-line">
                        <div className="transport-options">
                          <strong>{t.transport}</strong>
                          {recommendation.transportOptions.length > 0 ? (
                            recommendation.transportOptions.map((option) => (
                              <span key={option.mode} title={t.modeled}>
                                {transportLabel(option.mode, locale)}{" "}
                                {formatDuration(option, locale)}
                              </span>
                            ))
                          ) : (
                            <span>{t.transportUnavailable}</span>
                          )}
                        </div>
                      </div>
                      <div className="season-line">
                        <span>
                          {t.peakSeason}:{" "}
                          {recommendation.peakSeasonPeriods.length
                            ? recommendation.peakSeasonPeriods
                                .map((period) =>
                                  translatePeakPeriod(period, locale),
                                )
                                .join(locale === "zh-CN" ? "、" : ", ")
                            : t.unknown}
                        </span>
                        <span>
                          {t.tripOverlapsPeak}:{" "}
                          {recommendation.peakSeasonOverlap === null
                            ? t.unknown
                            : recommendation.peakSeasonOverlap
                              ? t.yes
                              : t.no}
                        </span>
                        <span>{t.climateNote}</span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          ) : (
            <div className="empty-state">
              <div className="empty-compass">
                <span />
              </div>
              <h2>{t.emptyTitle}</h2>
              <p>{t.emptyBody}</p>
            </div>
          )}

        </section>
      </div>
    </main>
  );
}
