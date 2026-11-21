import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  LEAGUE_CHANGE_MS,
  REFRESH_MS,
  RETRY_MS,
  SUMMARY_URL,
  beijingTime,
  fetchDue,
  freshRates,
  parseSummary,
  pickSeason,
  refreshRates,
  summaryUrl,
} from "@ipc/tencent-rates";
import type { TencentAutoRates } from "@ipc/types";
import {
  TRADE_CURRENCIES,
  priceInBase,
  tencentRateNote,
  tencentRates,
} from "@/web/assistant/price-value";
import { webPreviewParams } from "@/web/assistant/web-preview";

// Part of a real answer of poecurrency.top/api/summary?version=2
// (2026-11-21): 8 currencies and 1 rune; Vaal Orb marked as an error.
const SUMMARY = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "fixtures/poecurrency-summary.json"),
    "utf8",
  ),
);
const SEASONS = ["0.5.5", "RunesofAldur", "standard"];
// 2026-11-21 09:00 Beijing time, the Divine Orb's data time.
const UPDATED = Date.UTC(2026, 10, 21, 1) / 1000;
const HOUR = 3600_000;

const MANUAL = {
  tencentExaltedPerDivine: 400,
  tencentChaosPerDivine: 0,
  tencentDivinePerMirror: 1500,
};

function rates(extra: Partial<TencentAutoRates> = {}): TencentAutoRates {
  return {
    protocol: "tencent-rates/1",
    source: "poecurrency.top",
    league: "奥杜尔秘符",
    season: "RunesofAldur",
    seasonMatched: true,
    ...parseSummary(SUMMARY, TRADE_CURRENCIES)!,
    attempted: UPDATED,
    ...extra,
  };
}

describe("poecurrency.top summary (M08)", () => {
  it("converts e and d prices to Divine Orbs", () => {
    const parsed = parseSummary(SUMMARY, TRADE_CURRENCIES)!;
    expect(parsed.updated).toBe(UPDATED);
    const d = parsed.divines;
    expect(d.divine).toBe(1);
    expect(1 / d.exalted).toBe(2099); // Divine Orb: buy_avg 2099 e
    expect(1 / d.chaos).toBeCloseTo(2099 / 290); // Chaos Orb: 290 e
    expect(d.mirror).toBeCloseTo(1774.67, 2); // Mirror: d
    expect(d.annul).toBeCloseTo(0.5167, 4); // Orb of Annulment: d
    expect(d.transmute).toBeCloseTo(1.75 / 2099); // e
    // Prices flagged as errors and items outside the trade list are left out.
    expect(d.vaal).toBeUndefined();
    expect(Object.keys(d)).toHaveLength(7);
  });

  it("needs the Divine Orb's price in Exalted Orbs", () => {
    const noDivine = SUMMARY.map((c: { items: { engname: string }[] }) => ({
      ...c,
      items: c.items.filter((i) => i.engname !== "Divine Orb"),
    }));
    expect(parseSummary(noDivine, TRADE_CURRENCIES)).toBeNull();
    expect(parseSummary({ error: "x" }, TRADE_CURRENCIES)).toBeNull();
  });

  it("reads Beijing data times", () => {
    expect(beijingTime("2026-11-21 09:00:00")).toBe(UPDATED);
    expect(beijingTime("")).toBeUndefined();
  });
});

describe("season (M08)", () => {
  it("matches our Tencent leagues", () => {
    expect(pickSeason(SEASONS, "奥杜尔秘符")).toEqual({
      param: "RunesofAldur",
      season: "RunesofAldur",
      matched: true,
    });
    expect(pickSeason(SEASONS, "永久")).toMatchObject({
      param: "standard",
      matched: true,
    });
    // The current season needs no parameter.
    expect(pickSeason(SEASONS, "0.5.5")).toEqual({
      param: undefined,
      season: "0.5.5",
      matched: true,
    });
  });

  it("falls back to the current season", () => {
    for (const league of ["周年庆巅峰挑战", "奥杜尔秘符（专家）", null]) {
      expect(pickSeason(SEASONS, league)).toEqual({
        param: undefined,
        season: "0.5.5",
        matched: false,
      });
    }
    expect(pickSeason({ error: 1 }, "奥杜尔秘符")).toEqual({
      param: undefined,
      season: null,
      matched: false,
    });
    expect(summaryUrl(pickSeason(SEASONS, "永久"))).toBe(
      `${SUMMARY_URL}&season=standard`,
    );
    expect(summaryUrl(pickSeason(SEASONS, "x"))).toBe(SUMMARY_URL);
  });
});

describe("fetching and the cache (M08)", () => {
  function deps(answers: (unknown | Error)[]) {
    const calls: { url: string; timeoutMs: number }[] = [];
    const sleeps: number[] = [];
    return {
      calls,
      sleeps,
      deps: {
        getJson: async (url: string, timeoutMs: number) => {
          calls.push({ url, timeoutMs });
          const answer = answers.shift();
          if (answer instanceof Error) throw answer;
          return answer;
        },
        sleep: async (ms: number) => {
          sleeps.push(ms);
        },
        currencies: TRADE_CURRENCIES,
        nowMs: () => UPDATED * 1000 + 30 * 60_000,
      },
    };
  }

  it("fetches the league's season with a long timeout", async () => {
    const { calls, deps: d } = deps([SEASONS, SUMMARY]);
    const r = await refreshRates(null, "奥杜尔秘符", d);
    expect(calls.map((c) => c.url)).toEqual([
      "https://poecurrency.top/api/season_list?version=poe2",
      `${SUMMARY_URL}&season=RunesofAldur`,
    ]);
    expect(calls[1].timeoutMs).toBeGreaterThanOrEqual(60_000);
    expect(r).toMatchObject({
      season: "RunesofAldur",
      seasonMatched: true,
      updated: UPDATED,
      attempted: UPDATED + 1800,
    });
    expect(r.error).toBeUndefined();
  });

  it("takes the current season when the league's has no recent prices", async () => {
    // Live answer on 2026-11-21: RunesofAldur's prices ended on 2026-09-12.
    const old = JSON.parse(
      JSON.stringify(SUMMARY).replaceAll("2026-11-21", "2026-09-12"),
    );
    const { calls, deps: d } = deps([SEASONS, old, SUMMARY]);
    const r = await refreshRates(null, "奥杜尔秘符", d);
    expect(calls.map((c) => c.url)).toEqual([
      "https://poecurrency.top/api/season_list?version=poe2",
      `${SUMMARY_URL}&season=RunesofAldur`,
      SUMMARY_URL,
    ]);
    expect(r).toMatchObject({
      season: "0.5.5",
      seasonMatched: false,
      updated: UPDATED,
    });
  });

  it("retries once, then keeps the previous rates", async () => {
    const retried = deps([new Error("timeout"), SEASONS, SUMMARY]);
    const ok = await refreshRates(null, "奥杜尔秘符", retried.deps);
    expect(retried.sleeps).toEqual([RETRY_MS]);
    expect(ok.error).toBeUndefined();

    const previous = rates();
    const failed = deps([new Error("timeout"), new Error("HTTP 502")]);
    const kept = await refreshRates(previous, "奥杜尔秘符", failed.deps);
    expect(failed.calls).toHaveLength(2);
    expect(kept).toEqual({
      ...previous,
      attempted: UPDATED + 1800,
      error: "HTTP 502",
    });

    const none = deps([new Error("a"), new Error("b")]);
    const empty = await refreshRates(null, "奥杜尔秘符", none.deps);
    expect(empty).toMatchObject({ divines: {}, updated: 0, error: "b" });
    expect(freshRates(empty, UPDATED * 1000)).toBeNull();
  });

  it("fetches at most once an hour, sooner after a league change", () => {
    const now = UPDATED * 1000;
    expect(fetchDue(null, "奥杜尔秘符", now)).toBe(true);
    const r = rates({ attempted: UPDATED });
    expect(fetchDue(r, "奥杜尔秘符", now + REFRESH_MS - 1)).toBe(false);
    expect(fetchDue(r, "奥杜尔秘符", now + REFRESH_MS)).toBe(true);
    expect(fetchDue(r, "永久", now + LEAGUE_CHANGE_MS - 1)).toBe(false);
    expect(fetchDue(r, "永久", now + LEAGUE_CHANGE_MS)).toBe(true);
    // A failed fetch counts too.
    const failed = rates({ attempted: UPDATED + 3600, error: "x" });
    expect(fetchDue(failed, "奥杜尔秘符", now + REFRESH_MS + 1)).toBe(false);
  });

  it("uses rates for a day after their data time", () => {
    const r = rates();
    expect(freshRates(r, UPDATED * 1000 + 24 * HOUR)).toBe(r);
    expect(freshRates(r, UPDATED * 1000 + 24 * HOUR + 1)).toBeNull();
    expect(freshRates(null, 0)).toBeNull();
  });
});

describe("one set of Tencent rates everywhere (M08)", () => {
  const now = UPDATED * 1000 + HOUR;

  it("prefers the fetched rates, typed ones fill in", () => {
    const r = tencentRates(MANUAL, rates(), now);
    expect(r("exalted")).toBe(1 / 2099); // not the typed 400
    expect(r("annul")).toBeCloseTo(0.5167, 4); // only known from poecurrency.top
    const partial = rates({ divines: { divine: 1, chaos: 0.1 } });
    expect(tencentRates(MANUAL, partial, now)("mirror")).toBe(1500);
    expect(
      priceInBase(
        { amount: 2099, currency: "exalted" },
        "divine",
        tencentRates(MANUAL, rates(), now),
      ),
    ).toEqual({ ok: true, value: 1 });
  });

  it("falls back to the typed rates when stale or missing", () => {
    const late = UPDATED * 1000 + 25 * HOUR;
    for (const auto of [rates(), null]) {
      const r = tencentRates(MANUAL, auto, late);
      expect(r("exalted")).toBe(1 / 400);
      expect(r("chaos")).toBeUndefined();
      expect(r("annul")).toBeUndefined();
    }
    expect(tencentRateNote(rates(), late)).toBe("");
  });

  it("names the source and data time", () => {
    expect(tencentRateNote(rates(), now)).toBe("poecurrency.top 11-21 09:00");
  });

  it("sends the same rates to the trade window", () => {
    const params = webPreviewParams(
      { webPreview: true, webPreviewPort: 37428, valueCurrency: "divine" },
      null,
      tencentRates(MANUAL, rates(), now),
    );
    expect(params.tencent_currencies.exalted.divines).toBe(1 / 2099);
    expect(params.tencent_currencies.annul.divines).toBeCloseTo(0.5167, 4);
  });
});
