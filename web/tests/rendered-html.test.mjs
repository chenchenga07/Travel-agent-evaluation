import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";

test("static build contains the family travel agent", async () => {
  const html = await fs.readFile(
    new URL("../out/index.html", import.meta.url),
    "utf8",
  );

  assert.match(
    html,
    /<title>Little Explorers — Family Destination Discovery<\/title>/i,
  );
  assert.match(html, /宝贝出发/i);
  assert.match(html, /同行人/i);
  assert.match(html, /旅行对话/i);
  assert.match(html, /推荐目的地/i);
});
