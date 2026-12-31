import { describe, it, expect, vi, beforeEach } from "vitest";

const calls = [];

vi.mock("@/lib/localDb", () => ({
  getProviderConnections: vi.fn(async (filter) => {
    await new Promise((r) => setTimeout(r, 30));
    calls.push({ provider: filter.provider, at: performance.now() });
    return [{
      id: `${filter.provider}-conn`,
      provider: filter.provider,
      name: `${filter.provider}-name`,
      isActive: true,
      authType: "apikey",
      apiKey: "k",
      priority: 1,
      providerSpecificData: {},
    }];
  }),
  getProviderConnectionById: vi.fn(),
  validateApiKey: vi.fn(),
  updateProviderConnection: vi.fn(),
  getSettings: vi.fn(async () => ({ providerStrategies: {}, fallbackStrategy: "fill-first" })),
  getProxyPools: vi.fn(async () => []),
}));

vi.mock("@/lib/network/connectionProxy", () => ({
  resolveConnectionProxyConfig: vi.fn(async () => ({
    connectionProxyEnabled: false, connectionProxyUrl: "", connectionNoProxy: "",
    proxyPoolId: null, vercelRelayUrl: "", strictProxy: false,
  })),
  pickProxyPoolId: vi.fn(),
}));

const { getProviderCredentials } = await import("@/sse/services/auth.js");

describe("per-provider selection mutex", () => {
  beforeEach(() => { calls.length = 0; });

  it("selects different providers without blocking each other", async () => {
    const t0 = performance.now();
    await Promise.all([
      getProviderCredentials("openai", new Set(), "gpt-4o"),
      getProviderCredentials("anthropic", new Set(), "claude-sonnet-4-5"),
    ]);
    const total = performance.now() - t0;
    expect(calls).toHaveLength(2);
    const gap = Math.abs(calls[0].at - calls[1].at);
    expect(gap).toBeLessThan(20);
    expect(total).toBeLessThan(55);
  });

  it("still serializes two selections for the same provider", async () => {
    const t0 = performance.now();
    await Promise.all([
      getProviderCredentials("openai", new Set(), "gpt-4o"),
      getProviderCredentials("openai", new Set(), "gpt-4o"),
    ]);
    const total = performance.now() - t0;
    expect(calls).toHaveLength(2);
    const gap = Math.abs(calls[0].at - calls[1].at);
    expect(gap).toBeGreaterThanOrEqual(25);
    expect(total).toBeGreaterThanOrEqual(55);
  });
});
