import { describe, it, expect } from "vitest";
import {
  FORK_TAG,
  normalizeCommitHash,
  normalizeUpdatedAt,
  resolveForkBuildEnv,
  formatForkVersionTag,
  formatForkVersionTooltip,
} from "@/shared/utils/forkVersion.js";
import { computeTooltipPosition } from "@/shared/utils/tooltipPosition.js";
import { APP_CONFIG } from "@/shared/constants/config.js";
import nextConfig from "../../next.config.mjs";

describe("fork version metadata helpers", () => {
  it("normalizes empty, whitespace, and unknown commit hashes to empty string", () => {
    expect(normalizeCommitHash("")).toBe("");
    expect(normalizeCommitHash("   ")).toBe("");
    expect(normalizeCommitHash("unknown")).toBe("");
    expect(normalizeCommitHash("UNKNOWN")).toBe("");
    expect(normalizeCommitHash(" 800e18eb ")).toBe("800e18eb");
  });

  it("normalizes updatedAt values and rejects placeholder unknown", () => {
    expect(normalizeUpdatedAt("")).toBe("");
    expect(normalizeUpdatedAt("unknown")).toBe("");
    expect(normalizeUpdatedAt(" 2026-11-06 ")).toBe("2026-11-06");
  });

  it("formats fork version tag with and without commit hash", () => {
    expect(FORK_TAG).toBe("vfh");
    expect(
      formatForkVersionTag({ version: "0.5.112", forkTag: "vfh", commit: "800e18eb" })
    ).toBe("v0.5.112-vfh · 800e18eb");
    expect(
      formatForkVersionTag({ version: "v0.5.112", forkTag: "vfh", commit: "" })
    ).toBe("v0.5.112-vfh");
    expect(
      formatForkVersionTag({ version: "0.5.112", forkTag: "vfh", commit: "unknown" })
    ).toBe("v0.5.112-vfh");
  });

  it("formats tooltip details cleanly without dangling separators", () => {
    expect(
      formatForkVersionTooltip({
        name: "9Router-vfh",
        version: "0.5.112",
        forkTag: "vfh",
        commit: "800e18eb",
        updatedAt: "2026-11-06",
      })
    ).toBe("9Router-vfh v0.5.112-vfh · Commit 800e18eb · Updated 2026-11-06");

    expect(
      formatForkVersionTooltip({
        name: "9Router-vfh",
        version: "0.5.112",
        forkTag: "vfh",
        commit: "",
        updatedAt: "",
      })
    ).toBe("9Router-vfh v0.5.112-vfh");
  });

  it("prefers explicit FORK_* env vars over git lookup and fails open when git is unavailable", () => {
    const fromEnv = resolveForkBuildEnv({
      env: { FORK_COMMIT: "abc12345", FORK_UPDATED_AT: "2026-11-12" },
      readGitInfo: () => ({ commit: "800e18eb", updatedAt: "2026-11-06" }),
    });
    expect(fromEnv).toEqual({
      NEXT_PUBLIC_FORK_COMMIT: "abc12345",
      NEXT_PUBLIC_FORK_UPDATED_AT: "2026-11-12",
    });

    const fromGit = resolveForkBuildEnv({
      env: { FORK_COMMIT: "unknown", FORK_UPDATED_AT: "" },
      readGitInfo: () => ({ commit: "800e18eb", updatedAt: "2026-11-06" }),
    });
    expect(fromGit).toEqual({
      NEXT_PUBLIC_FORK_COMMIT: "800e18eb",
      NEXT_PUBLIC_FORK_UPDATED_AT: "2026-11-06",
    });

    const fallback = resolveForkBuildEnv({
      env: {},
      readGitInfo: () => {
        throw new Error("no git directory");
      },
      fallbackDate: "2026-11-12",
    });
    expect(fallback).toEqual({
      NEXT_PUBLIC_FORK_COMMIT: "",
      NEXT_PUBLIC_FORK_UPDATED_AT: "2026-11-12",
    });
  });

  it("populates build-time fork metadata in next.config.mjs env", () => {
    // A checkout has .git; a tarball or a Docker context does not. Both are
    // valid: the commit is either the git short hash or empty (fail-open).
    expect(nextConfig.env.NEXT_PUBLIC_FORK_COMMIT).toMatch(/^([0-9a-f]{7,12})?$/);
    expect(nextConfig.env.NEXT_PUBLIC_FORK_UPDATED_AT).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("exposes fork metadata on APP_CONFIG without overriding the base version", () => {
    expect(APP_CONFIG.name).toBe("9Router-vfh");
    expect(APP_CONFIG.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(APP_CONFIG.forkTag).toBe("vfh");
    expect(APP_CONFIG.forkVersionLabel).toMatch(new RegExp(`^v${APP_CONFIG.version.replace(/\./g, "\\.")}-vfh`));
    expect(APP_CONFIG.forkVersionTooltip).toContain(`9Router-vfh v${APP_CONFIG.version}-vfh`);
  });
});

describe("tooltip viewport-safe positioning", () => {
  it("aligns bottom-end tooltips cleanly inside the right edge", () => {
    const pos = computeTooltipPosition({
      rect: { top: 12, bottom: 38, left: 1160, right: 1264, width: 104, height: 26 },
      viewport: { width: 1280, height: 720 },
      position: "bottom-end",
    });
    expect(pos.top).toBe(44);
    expect(pos.right).toBe(16);
    expect(pos.left).toBeUndefined();
    expect(pos.maxWidth).toBeLessThanOrEqual(224);
  });

  it("clamps bottom-end right offset to viewport margin when trigger overflows right edge", () => {
    const pos = computeTooltipPosition({
      rect: { top: 12, bottom: 38, left: 1270, right: 1290, width: 20, height: 26 },
      viewport: { width: 1280, height: 720 },
      position: "bottom-end",
    });
    expect(pos.right).toBe(8);
  });

  it("keeps standard top/bottom/left/right positions intact within viewport", () => {
    const rect = { top: 200, bottom: 230, left: 500, right: 580, width: 80, height: 30 };
    const viewport = { width: 1280, height: 720 };

    expect(computeTooltipPosition({ rect, viewport, position: "top" })).toMatchObject({
      bottom: 526,
      left: 540,
      transform: "translateX(-50%)",
    });
    expect(computeTooltipPosition({ rect, viewport, position: "bottom" })).toMatchObject({
      top: 236,
      left: 540,
      transform: "translateX(-50%)",
    });
    expect(computeTooltipPosition({ rect, viewport, position: "left" })).toMatchObject({
      right: 786,
      top: 215,
      transform: "translateY(-50%)",
    });
    expect(computeTooltipPosition({ rect, viewport, position: "right" })).toMatchObject({
      left: 586,
      top: 215,
      transform: "translateY(-50%)",
    });
  });
});