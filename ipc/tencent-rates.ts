// PoE2 assistant M08: Tencent exchange rates from poecurrency.top.
//
// The Tencent trade site has no currency exchange (M02), so the rates come
// from the third-party https://poecurrency.top (hourly prices of the Tencent
// PoE2 market, used by Chinese community tools). The main process fetches
// them (TencentRates.ts), keeps them in apt-data/tencent-rates.json and sends
// them to the overlay; PoB's Trader reads the same file. These are the pure
// rules: reading the summary, matching the season, freshness.

import type { TencentAutoRates } from "./types";

export const SOURCE = "poecurrency.top";
export const SEASON_LIST_URL =
  "https://poecurrency.top/api/season_list?version=poe2";
export const SUMMARY_URL = "https://poecurrency.top/api/summary?version=2";
// The summary is ~300 KB and slow (67 s in one test).
export const SEASON_LIST_TIMEOUT_MS = 30_000;
export const SUMMARY_TIMEOUT_MS = 120_000;
export const RETRY_MS = 60_000;
// At most one fetch per hour; after a league change sooner, but not in a loop.
export const REFRESH_MS = 60 * 60_000;
export const LEAGUE_CHANGE_MS = 10 * 60_000;
// Older data falls back to the rates typed in the settings.
export const MAX_AGE_MS = 24 * 60 * 60_000;

// Our Tencent league id -> poecurrency.top season.
const KNOWN_SEASONS: Record<string, string> = {
  奥杜尔秘符: "RunesofAldur",
};

export interface SeasonChoice {
  // undefined: the current season (summary without a season parameter).
  param: string | undefined;
  // The season the rates are for, as poecurrency.top names it.
  season: string | null;
  matched: boolean;
}

// The site lists the current season first.
export function pickSeason(
  list: unknown,
  league: string | null | undefined,
): SeasonChoice {
  const seasons = Array.isArray(list)
    ? list.filter((s): s is string => typeof s === "string" && s !== "")
    : [];
  const current = seasons[0] ?? null;
  let wanted: string | undefined;
  if (league) {
    if (league.startsWith("永久") && !league.endsWith("（专家）")) {
      wanted = "standard";
    } else {
      wanted = KNOWN_SEASONS[league] ?? league;
    }
  }
  if (wanted && seasons.includes(wanted)) {
    return {
      param: wanted === current ? undefined : wanted,
      season: wanted,
      matched: true,
    };
  }
  return { param: undefined, season: current, matched: false };
}

export function summaryUrl(choice: SeasonChoice): string {
  return choice.param
    ? `${SUMMARY_URL}&season=${encodeURIComponent(choice.param)}`
    : SUMMARY_URL;
}

interface SummaryItem {
  engname?: unknown;
  buy_avg?: unknown;
  latest_buy1?: unknown;
  currency_unit?: unknown;
  latest_datetime?: unknown;
  error?: unknown;
}

const positive = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined;

// "2026-11-21 10:00:00" in Beijing time -> Unix seconds.
export function beijingTime(text: unknown): number | undefined {
  if (typeof text !== "string") return undefined;
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?$/.exec(
    text.trim(),
  );
  if (!m) return undefined;
  const [y, mo, d, h, mi, s] = m.slice(1).map((v) => Number(v ?? 0));
  return Date.UTC(y, mo - 1, d, h - 8, mi, s) / 1000;
}

export interface Currency {
  id: string;
  en: string;
}

export interface ParsedSummary {
  // Trade id -> value of 1 unit in Divine Orbs.
  divines: Record<string, number>;
  // Data time of the Divine Orb's price (Unix seconds).
  updated: number;
}

// The summary is a list of categories ({ category_label, items }); prices are
// in Exalted Orbs ("e") or Divine Orbs ("d"). Null when the Divine Orb's
// price in Exalted Orbs is missing: nothing can be converted then.
export function parseSummary(
  summary: unknown,
  currencies: Currency[],
): ParsedSummary | null {
  const byName = new Map<string, SummaryItem>();
  for (const category of Array.isArray(summary) ? summary : []) {
    const items = (category as { items?: unknown })?.items;
    for (const item of Array.isArray(items) ? (items as SummaryItem[]) : []) {
      if (typeof item?.engname === "string" && !byName.has(item.engname)) {
        byName.set(item.engname, item);
      }
    }
  }
  const price = (item: SummaryItem | undefined) =>
    item && item.error !== true
      ? (positive(item.buy_avg) ?? positive(item.latest_buy1))
      : undefined;
  const divineItem = byName.get("Divine Orb");
  const divineInExalted =
    divineItem?.currency_unit === "e" ? price(divineItem) : undefined;
  if (!divineInExalted) return null;

  const divines: Record<string, number> = { divine: 1 };
  for (const { id, en } of currencies) {
    if (id === "divine") continue;
    if (id === "exalted") {
      divines[id] = 1 / divineInExalted;
      continue;
    }
    const item = byName.get(en);
    const value = price(item);
    if (!value) continue;
    if (item!.currency_unit === "d") divines[id] = value;
    else if (item!.currency_unit === "e") divines[id] = value / divineInExalted;
  }
  return {
    divines,
    updated:
      beijingTime(divineItem!.latest_datetime) ?? Math.floor(Date.now() / 1000),
  };
}

// The rates to use now, or null (missing, stale or for another league).
export function freshRates(
  rates: TencentAutoRates | null | undefined,
  nowMs: number,
): TencentAutoRates | null {
  if (!rates || typeof rates.updated !== "number") return null;
  if (!rates.divines || typeof rates.divines !== "object") return null;
  return nowMs - rates.updated * 1000 <= MAX_AGE_MS ? rates : null;
}

export interface FetchDeps {
  getJson: (url: string, timeoutMs: number) => Promise<unknown>;
  sleep: (ms: number) => Promise<void>;
  currencies: Currency[];
  nowMs: () => number;
}

export const PROTOCOL = "tencent-rates/1";

// One refresh: the season list, then the summary; one retry after a failure.
// On failure the previous rates stay, with the error and the attempt time.
export async function refreshRates(
  previous: TencentAutoRates | null,
  league: string | null,
  deps: FetchDeps,
): Promise<TencentAutoRates> {
  const attempted = Math.floor(deps.nowMs() / 1000);
  let error = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await deps.sleep(RETRY_MS);
    try {
      const seasons = await deps.getJson(
        SEASON_LIST_URL,
        SEASON_LIST_TIMEOUT_MS,
      );
      const choice = pickSeason(seasons, league);
      const summary = await deps.getJson(
        summaryUrl(choice),
        SUMMARY_TIMEOUT_MS,
      );
      let parsed = parseSummary(summary, deps.currencies);
      let { season, matched } = choice;
      // poecurrency.top keeps old seasons (RunesofAldur stopped on
      // 2026-09-12 while 奥杜尔秘符 is still listed on the Tencent site):
      // without recent prices for the league, take the current season's.
      if (
        choice.param &&
        (!parsed || deps.nowMs() - parsed.updated * 1000 > MAX_AGE_MS)
      ) {
        const current = parseSummary(
          await deps.getJson(SUMMARY_URL, SUMMARY_TIMEOUT_MS),
          deps.currencies,
        );
        if (current) {
          parsed = current;
          season = pickSeason(seasons, null).season;
          matched = false;
        }
      }
      if (!parsed) throw new Error(`${SOURCE}: no Divine Orb price`);
      return {
        protocol: PROTOCOL,
        source: SOURCE,
        league,
        season,
        seasonMatched: matched,
        ...parsed,
        attempted,
      };
    } catch (err) {
      error = (err as Error).message || String(err);
    }
  }
  return {
    ...(previous ?? {
      protocol: PROTOCOL,
      source: SOURCE,
      league,
      season: null,
      seasonMatched: false,
      divines: {},
      updated: 0,
    }),
    attempted,
    error,
  };
}

// Whether to fetch now.
export function fetchDue(
  rates: TencentAutoRates | null,
  league: string | null,
  nowMs: number,
): boolean {
  const last = rates?.attempted ?? 0;
  const since = nowMs - last * 1000;
  if (!rates || rates.league !== league) return since >= LEAGUE_CHANGE_MS;
  return since >= REFRESH_MS;
}
