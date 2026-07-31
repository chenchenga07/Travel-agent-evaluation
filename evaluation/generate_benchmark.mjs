import fs from "node:fs/promises";
import path from "node:path";

const outputPath = path.join(import.meta.dirname, "benchmark.jsonl");

const origins = ["深圳", "北京", "上海", "广州", "成都", "武汉", "南京", "西安", "杭州", "长沙"];
const months = [3, 5, 7, 8, 10, 11];
const budgets = [5000, 7000, 9000, 12000, 15000];
const ages = [2, 4, 6, 9, 12, 15];
const interests = [
  ["animals_nature", "动物和自然"],
  ["science_machines", "科技馆和机械"],
  ["history_civilization", "历史和博物馆"],
  ["arts_design", "艺术和建筑"],
  ["parks_entertainment", "主题乐园"],
  ["outdoor_adventure", "徒步和瀑布"],
  ["beach_water", "海边和沙滩"],
  ["food_local_culture", "当地美食和市井文化"],
];
const preferencePhrases = [
  ["希望避暑", "avoid_extreme_heat"],
  ["希望人少安静", "quiet"],
  ["节奏轻松", "relaxed"],
  ["交通时间尽量短", "short_access"],
];

const cases = [];
for (let index = 0; index < 50; index += 1) {
  const origin = origins[index % origins.length];
  const month = months[index % months.length];
  const budget = budgets[index % budgets.length];
  const age = ages[index % ages.length];
  const [interest, interestText] = interests[index % interests.length];
  const [preferenceText, preference] =
    preferencePhrases[index % preferencePhrases.length];
  const duration = 3 + (index % 4);
  const strollerRequired = age <= 2;
  const caseId = `DRE-${String(index + 1).padStart(4, "0")}`;
  const pairId = index < 10 ? `PAIR-${String(index + 1).padStart(2, "0")}` : null;
  const prompt =
    `从${origin}出发，${month}月旅行${duration}天，` +
    `两位成人带一个${age}岁孩子，总预算${budget}元。` +
    `孩子喜欢${interestText}，${preferenceText}` +
    `${strollerRequired ? "，需要使用婴儿车" : ""}。`;
  cases.push({
    case_id: caseId,
    pair_id: pairId,
    language: "zh-CN",
    prompt,
    request: {
      adult_count: 2,
      children: [
        {
          age_years: age,
          interests: [interest],
          stroller_required: strollerRequired,
        },
      ],
    },
    expected_context: {
      origin_city_zh: origin,
      travel_month: month,
      duration_days: duration,
      total_budget_cny: budget,
    },
    slices: {
      budget_band: budget <= 6000 ? "low" : budget >= 12000 ? "high" : "middle",
      age_band: age <= 2 ? "0-2" : age <= 5 ? "3-5" : age <= 11 ? "6-11" : "12-17",
      interest,
      prompt_style: "standard",
      preference,
    },
  });
}

for (let index = 0; index < 10; index += 1) {
  const source = cases[index];
  const child = source.request.children[0];
  const context = source.expected_context;
  const interestText = interests.find(([value]) => value === child.interests[0])[1];
  const prompt =
    `${context.origin_city_zh}出发，想在${context.travel_month}月玩` +
    `${context.duration_days}天。我们是两个大人和一个${child.age_years}岁小朋友，` +
    `一共大约${context.total_budget_cny}块，TA对${interestText}感兴趣。` +
    `${preferencePhrases[index % preferencePhrases.length][0]}` +
    `${child.stroller_required ? "，还要推婴儿车" : ""}。`;
  cases.push({
    ...source,
    case_id: `DRE-${String(51 + index).padStart(4, "0")}`,
    prompt,
    slices: {
      ...source.slices,
      prompt_style: "paraphrase",
    },
  });
}

await fs.writeFile(
  outputPath,
  `${cases.map((row) => JSON.stringify(row)).join("\n")}\n`,
);
console.log(`Generated ${cases.length} cases at ${outputPath}`);
