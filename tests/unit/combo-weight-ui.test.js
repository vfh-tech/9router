import { describe, expect, it } from "vitest";
import { pruneStrategyEntry, setComboRoundRobin } from "@/shared/utils/comboStrategy";
import { MAX_WEIGHT, parseWeight, sharesFor } from "@/shared/utils/comboWeights";

describe("combo weight helpers", () => {
  it("coerces a weight field the way the gateway does", () => {
    expect(parseWeight("")).toBe(1);
    expect(parseWeight(null)).toBe(1);
    expect(parseWeight("abc")).toBe(1);
    expect(parseWeight("3.9")).toBe(3);
    expect(parseWeight("-2")).toBe(0);
    expect(parseWeight("1e3")).toBe(MAX_WEIGHT);
    expect(parseWeight("99999")).toBe(MAX_WEIGHT);
  });

  it("previews integral shares that add up to 100", () => {
    expect(sharesFor([8, 2])).toEqual([80, 20]);
    expect(sharesFor([1, 1, 1])).toEqual([34, 33, 33]);
    expect(sharesFor([5, 3, 2])).toEqual([50, 30, 20]);
    expect(sharesFor([1, 1, 1, 1, 1, 1, 1])).toEqual([15, 15, 14, 14, 14, 14, 14]);
    for (const weights of [[8, 2], [1, 1, 1], [5, 3, 2], [7, 7, 1], [1, 2, 3, 4]]) {
      expect(sharesFor(weights).reduce((sum, share) => sum + share, 0)).toBe(100);
    }
  });

  it("reports zero shares when no model would rotate", () => {
    expect(sharesFor([0, 0])).toEqual([0, 0]);
  });
});

describe("combo strategy entry", () => {
  it("keeps weights when a combo returns to the default strategy", () => {
    expect(pruneStrategyEntry({ fallbackStrategy: "fallback", weights: { "p/a": 8 } })).toEqual({
      weights: { "p/a": 8 },
    });
    expect(pruneStrategyEntry({ fallbackStrategy: "fallback" })).toBe(null);
    expect(pruneStrategyEntry({})).toBe(null);
  });

  it("toggling round-robin preserves the entry's other tuning", () => {
    const strategies = {
      "media-combo": { weights: { "p/a": 8, "p/b": 2 }, judgeModel: "p/judge", smartPolicy: "strict" },
    };
    const enabled = setComboRoundRobin(strategies, "media-combo", true);
    expect(enabled["media-combo"]).toEqual({
      fallbackStrategy: "round-robin",
      weights: { "p/a": 8, "p/b": 2 },
      judgeModel: "p/judge",
      smartPolicy: "strict",
    });

    const disabled = setComboRoundRobin(enabled, "media-combo", false);
    expect(disabled["media-combo"]).toEqual({
      weights: { "p/a": 8, "p/b": 2 },
      judgeModel: "p/judge",
      smartPolicy: "strict",
    });
  });

  it("drops the entry only when nothing but the strategy was stored", () => {
    const enabled = setComboRoundRobin({}, "plain", true);
    expect(enabled).toEqual({ plain: { fallbackStrategy: "round-robin" } });
    expect(setComboRoundRobin(enabled, "plain", false)).toEqual({});
  });

  it("leaves other combos untouched", () => {
    const strategies = { a: { weights: { "p/a": 3 } }, b: { fallbackStrategy: "smart" } };
    expect(setComboRoundRobin(strategies, "a", true)).toEqual({
      a: { weights: { "p/a": 3 }, fallbackStrategy: "round-robin" },
      b: { fallbackStrategy: "smart" },
    });
  });
});