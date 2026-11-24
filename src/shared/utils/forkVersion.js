export const FORK_TAG = "vfh";

function normalizeMetadataValue(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === "unknown") return "";
  return trimmed;
}

/**
 * Normalize a commit hash string, dropping empty or placeholder values.
 * @param {string} value
 * @returns {string}
 */
export function normalizeCommitHash(value) {
  return normalizeMetadataValue(value);
}

/**
 * Normalize a build/commit date string, dropping empty or placeholder values.
 * @param {string} value
 * @returns {string}
 */
export function normalizeUpdatedAt(value) {
  return normalizeMetadataValue(value);
}

/**
 * Resolve build-time fork commit and update date from env first, then git, failing open.
 * @param {{ env?: Record<string, string|undefined>, readGitInfo?: () => { commit?: string, updatedAt?: string }|null, fallbackDate?: string }} [options]
 * @returns {{ NEXT_PUBLIC_FORK_COMMIT: string, NEXT_PUBLIC_FORK_UPDATED_AT: string }}
 */
export function resolveForkBuildEnv({ env = process.env, readGitInfo, fallbackDate = "" } = {}) {
  let commit = normalizeCommitHash(env.FORK_COMMIT || env.NEXT_PUBLIC_FORK_COMMIT || "");
  let updatedAt = normalizeUpdatedAt(env.FORK_UPDATED_AT || env.NEXT_PUBLIC_FORK_UPDATED_AT || "");

  if ((!commit || !updatedAt) && typeof readGitInfo === "function") {
    try {
      const gitInfo = readGitInfo();
      if (!commit) commit = normalizeCommitHash(gitInfo?.commit || "");
      if (!updatedAt) updatedAt = normalizeUpdatedAt(gitInfo?.updatedAt || "");
    } catch {
      // Fail open when .git is absent (e.g. Docker context without .git)
    }
  }

  if (!updatedAt) {
    updatedAt = normalizeUpdatedAt(fallbackDate);
  }

  return {
    NEXT_PUBLIC_FORK_COMMIT: commit,
    NEXT_PUBLIC_FORK_UPDATED_AT: updatedAt,
  };
}

/**
 * Format the compact fork version badge label shown in the dashboard header.
 * @param {{ version: string, forkTag?: string, commit?: string }} options
 * @returns {string}
 */
export function formatForkVersionTag({ version, forkTag = FORK_TAG, commit = "" } = {}) {
  const cleanVersion = String(version || "").trim().replace(/^v/i, "") || "0.0.0";
  const baseTag = forkTag ? `v${cleanVersion}-${forkTag}` : `v${cleanVersion}`;
  const cleanCommit = normalizeCommitHash(commit);
  return cleanCommit ? `${baseTag} · ${cleanCommit}` : baseTag;
}

/**
 * Format full fork build metadata for the header version tooltip.
 * @param {{ name?: string, version: string, forkTag?: string, commit?: string, updatedAt?: string }} options
 * @returns {string}
 */
export function formatForkVersionTooltip({
  name = "9Router-vfh",
  version,
  forkTag = FORK_TAG,
  commit = "",
  updatedAt = "",
} = {}) {
  const parts = [`${name} ${formatForkVersionTag({ version, forkTag })}`];
  const cleanCommit = normalizeCommitHash(commit);
  const cleanUpdatedAt = normalizeUpdatedAt(updatedAt);

  if (cleanCommit) parts.push(`Commit ${cleanCommit}`);
  if (cleanUpdatedAt) parts.push(`Updated ${cleanUpdatedAt}`);

  return parts.join(" · ");
}
