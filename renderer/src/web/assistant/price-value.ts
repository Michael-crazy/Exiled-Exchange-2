// PoE2 assistant M08b: value for money of an evaluated item.
//
// The price comes from the market copy's note (international server) or is
// typed in the overlay's header (Tencent server: its market copy has no
// price). It is converted to the base currency (default Divine Orb), and the
// DPS % and effective life gain of the selected slot are divided by it.
//
// Exchange rates are values in Divine Orbs per unit: poe.ninja on the
// international server; on Tencent poecurrency.top (M08), and the rates typed
// in the settings while those are missing or older than a day.

import { TRADE_CURRENCIES, type TradeCurrency } from "./trade-currency";
import type { TencentAutoRates } from "@ipc/types";
import { freshRates } from "@ipc/tencent-rates";
import type { EvalResult, EvalSlot } from "./eval-result";
import {
  type Gains,
  MIN_PRICE_DIVINES,
  compact,
  gainText,
  gains,
  hasGain,
  isCheap,
  perPrice,
} from "@ipc/value-rules";

export { TRADE_CURRENCIES, type TradeCurrency };
export { MIN_PRICE_DIVINES, compact, gainText, hasGain };

// Header buttons; the rest of the list is in the "more" menu.
export const COMMON_CURRENCIES = ["exalted", "divine", "chaos"];
// Currencies the value can be counted in (setting valueCurrency).
export const BASE_CURRENCIES = ["divine", "exalted", "chaos"];
export const DEFAULT_BASE = "divine";

const BY_ID = new Map(TRADE_CURRENCIES.map((c) => [c.id, c]));

export function currencyById(id: string): TradeCurrency | undefined {
  return id === "sep" ? undefined : BY_ID.get(id);
}

// Simplified Chinese name for buttons and the value line.
export function currencyName(id: string): string {
  return currencyById(id)?.zh || id;
}

export function currencyIcon(
  id: string,
  realm: string | undefined,
): string | null {
  const image = currencyById(id)?.image;
  if (!image) return null;
  const host =
    realm === "pc-tencent"
      ? "https://poecdn.game.qq.com"
      : "https://web.poecdn.com";
  return host + image;
}

export interface Price {
  amount: number;
  currency: string;
}

// Value of one unit in Divine Orbs, undefined when unknown.
export type DivineRates = (currency: string) => number | undefined;

// Rates typed in the settings for the Tencent server ("1 神圣石 = N 崇高石"
// and so on); 0 means not filled in. They back up poecurrency.top's rates.
export interface TencentRateSettings {
  tencentExaltedPerDivine: number;
  tencentChaosPerDivine: number;
  tencentDivinePerMirror: number;
}

export function tencentRates(
  s: TencentRateSettings,
  auto: TencentAutoRates | null = null,
  nowMs = Date.now(),
): DivineRates {
  const fetched = freshRates(auto, nowMs)?.divines;
  return (currency) => {
    const value = fetched?.[currency];
    if (typeof value === "number" && value > 0) return value;
    switch (currency) {
      case "divine":
        return 1;
      case "exalted":
        return s.tencentExaltedPerDivine > 0
          ? 1 / s.tencentExaltedPerDivine
          : undefined;
      case "chaos":
        return s.tencentChaosPerDivine > 0
          ? 1 / s.tencentChaosPerDivine
          : undefined;
      case "mirror":
        return s.tencentDivinePerMirror > 0
          ? s.tencentDivinePerMirror
          : undefined;
    }
    return undefined;
  };
}

// "poecurrency.top 11-21 10:00" while its rates are used, otherwise "".
export function tencentRateNote(
  auto: TencentAutoRates | null,
  nowMs = Date.now(),
): string {
  const fresh = freshRates(auto, nowMs);
  if (!fresh) return "";
  // Data time in Beijing time.
  const t = new Date((fresh.updated + 8 * 3600) * 1000).toISOString();
  return `${fresh.source} ${t.slice(5, 10)} ${t.slice(11, 16)}`;
}

export type PriceInBase =
  | { ok: true; value: number }
  // No rate for this currency (the price's or the base's).
  | { ok: false; missing: string };

export function priceInBase(
  price: Price,
  base: string,
  rates: DivineRates,
): PriceInBase {
  if (price.currency === base) return { ok: true, value: price.amount };
  const unit = rates(price.currency);
  if (!(unit && unit > 0)) return { ok: false, missing: price.currency };
  const baseUnit = rates(base);
  if (!(baseUnit && baseUnit > 0)) return { ok: false, missing: base };
  return { ok: true, value: (price.amount * unit) / baseUnit };
}

// The rules (no gain, very low price, number format) are shared with the
// trade window: @ipc/value-rules.
export type SlotGains = Gains;

export function slotGains(slot: EvalSlot): SlotGains {
  return gains(slot.dps.percent, slot.delta.TotalEHP ?? 0);
}

export interface SlotValue extends SlotGains {
  // Price below MIN_PRICE_DIVINES: the gains as they are, not per currency.
  cheap: boolean;
}

// Gains per 1 base currency (priceBase: the price in it), or as they are
// when the price is very low.
export function slotValue(
  slot: EvalSlot,
  priceBase: number,
  cheap = false,
): SlotValue | null {
  if (!(priceBase > 0)) return null;
  return { ...perPrice(slotGains(slot), priceBase, cheap), cheap };
}

// Amount typed in the header: "", "12", "0.5", "1/2"; null when not a price.
export function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const frac = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(t);
  const n = frac ? Number(frac[1]) / Number(frac[2]) : Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// One evaluated item in the overlay's comparison list.
export interface Entry {
  // The copied item text: the same item evaluated again reuses its entry.
  key: string;
  // Server the item was evaluated for: prices and rates differ.
  realm: string;
  result: EvalResult;
  // Selected slot tab.
  slot: string | null;
  // From the market copy's price note; otherwise typed in the header.
  fromNote: boolean;
  amountText: string;
  currency: string;
  // M12: the last "replace in PoB" for this item, shown under its slot.
  replace?: ReplaceState;
}

// M12: outcome of putting the item into a slot of the build open in PoB.
export interface ReplaceState {
  slot: string;
  tone: "pending" | "ok" | "error";
  message: string;
}

export function entrySlot(entry: Entry): EvalSlot | undefined {
  return (
    entry.result.slots.find((s) => s.slot === entry.slot) ??
    entry.result.slots[0]
  );
}

export function entryPrice(entry: Entry): Price | null {
  const amount = parseAmount(entry.amountText);
  return amount === null ? null : { amount, currency: entry.currency };
}

// International items need a price note (market copy) for a value; on
// Tencent the market copy has none, so the price is typed in (V10 #19).
export function takesTypedPrice(entry: Entry): boolean {
  return !entry.fromNote && entry.realm === "pc-tencent";
}

export function showsValue(entry: Entry): boolean {
  return entry.fromNote || takesTypedPrice(entry);
}

export interface EntryValue {
  price: Price | null;
  inBase: PriceInBase | null;
  value: SlotValue | null;
  // Neither DPS nor effective life goes up: shown as "无提升", listed last.
  noGain: boolean;
}

export function entryValue(
  entry: Entry,
  base: string,
  rates: DivineRates,
): EntryValue {
  const price = entryPrice(entry);
  const inBase = price && priceInBase(price, base, rates);
  const slot = entrySlot(entry);
  const divines = price && priceInBase(price, "divine", rates);
  const cheap = isCheap(divines && divines.ok ? divines.value : null);
  const value =
    inBase && inBase.ok && slot ? slotValue(slot, inBase.value, cheap) : null;
  return { price, inBase, value, noGain: !slot || !hasGain(slotGains(slot)) };
}

// Comparison list order: values per currency (best first), then very cheap
// items with their plain gains, then items without a price, then no gain.
export function valueOrder(a: EntryValue, b: EntryValue): number {
  const group = (v: EntryValue) =>
    v.noGain ? 3 : !v.value ? 2 : v.value.cheap ? 1 : 0;
  // Larger first; no gain (null) after any gain.
  const desc = (k: "dpsPercent" | "ehp") => {
    const x = a.value?.[k] ?? null;
    const y = b.value?.[k] ?? null;
    return x === y ? 0 : y === null ? -1 : x === null ? 1 : y - x;
  };
  return group(a) - group(b) || desc("dpsPercent") || desc("ehp");
}

export function amountText(amount: number): string {
  return String(Math.round(amount * 100) / 100);
}
