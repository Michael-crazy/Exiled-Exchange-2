// M12: "replace in PoB" puts the evaluated item into one slot of the build
// open in PoB (sources/assistant-shell.md, replace-in-pob).

import type { Entry, ReplaceState } from "./price-value";

export interface ReplaceParams {
  item_text: string;
  game: { realm: string; language: string | null };
  slot: string;
  slot_label: string;
  // The evaluated build's file (null: a new build never saved). The backend
  // refuses when PoB has another build open; left out when not known.
  build_path?: string | null;
}

// Request params for the slot shown, or null when the item has no such slot.
export function replaceParams(
  entry: Entry,
  slotName: string,
  language: string | null,
): ReplaceParams | null {
  const slot = entry.result.slots.find((s) => s.slot === slotName);
  if (!slot) return null;
  const build = entry.result.build;
  return {
    item_text: entry.key,
    game: { realm: entry.realm, language },
    slot: slot.slot,
    slot_label: slot.label,
    ...(build && "path" in build ? { build_path: build.path ?? null } : {}),
  };
}

// What the overlay shows for the backend's answer.
export function replaceOutcome(
  slot: string,
  reply: { result?: unknown; error?: { code: string; message: string } },
): ReplaceState {
  if (reply.error) {
    return {
      slot,
      tone: "error",
      message: reply.error.message || "PoB 没能替换这件装备",
    };
  }
  const result = reply.result as { message?: string } | undefined;
  return { slot, tone: "ok", message: result?.message ?? "已替换" };
}
