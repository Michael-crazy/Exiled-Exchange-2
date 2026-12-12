import { describe, expect, it } from "vitest";
import type { EvalResult } from "@/web/assistant/eval-result";
import type { Entry } from "@/web/assistant/price-value";
import { replaceOutcome, replaceParams } from "@/web/assistant/replace-in-pob";

function entry(build: EvalResult["build"]): Entry {
  const slot = (name: string, label: string) =>
    ({ slot: name, label }) as EvalResult["slots"][number];
  return {
    key: "物品类别: 戒指\n稀有度: 稀有\n…",
    realm: "pc-tencent",
    result: {
      build,
      slots: [slot("Ring 1", "戒指 1"), slot("Ring 2", "戒指 2")],
    } as EvalResult,
    slot: "Ring 1",
    fromNote: false,
    amountText: "",
    currency: "divine",
  };
}

describe("replaceParams", () => {
  it("sends the copied text, the slot shown and its label", () => {
    const params = replaceParams(
      entry({ name: "BD", path: "C:/Builds/BD.xml" }),
      "Ring 2",
      "cmn-Hans",
    );
    expect(params).toEqual({
      item_text: "物品类别: 戒指\n稀有度: 稀有\n…",
      game: { realm: "pc-tencent", language: "cmn-Hans" },
      slot: "Ring 2",
      slot_label: "戒指 2",
      build_path: "C:/Builds/BD.xml",
    });
  });

  it("sends a new build as null and leaves out a path not known", () => {
    expect(
      replaceParams(entry({ name: "新 BD", path: null }), "Ring 1", null)
        ?.build_path,
    ).toBeNull();
    expect(
      replaceParams(entry({ name: "BD" }), "Ring 1", null),
    ).not.toHaveProperty("build_path");
    expect(replaceParams(entry(null), "Ring 1", null)).not.toHaveProperty(
      "build_path",
    );
  });

  it("refuses a slot the evaluation did not have", () => {
    expect(replaceParams(entry(null), "Ring 3", null)).toBeNull();
  });
});

describe("replaceOutcome", () => {
  it("shows the backend's message", () => {
    expect(
      replaceOutcome("Ring 1", { result: { message: "已替换戒指 1：X" } }),
    ).toEqual({ slot: "Ring 1", tone: "ok", message: "已替换戒指 1：X" });
    expect(
      replaceOutcome("Ring 1", {
        error: { code: "pob-not-running", message: "PoB 未运行，无法替换" },
      }),
    ).toEqual({
      slot: "Ring 1",
      tone: "error",
      message: "PoB 未运行，无法替换",
    });
  });
});
