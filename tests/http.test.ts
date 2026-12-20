import { describe, expect, it } from "vitest";
import { UpstreamHttpError, fetchJson } from "@/lib/http";

describe("fetchJson resilience", () => {
  it("retries 429 and 503 responses and succeeds on subsequent attempt", async () => {
    let calls = 0;
    const mockFetch: typeof fetch = async () => {
      calls += 1;
      if (calls === 1) return new Response("rate limited", { status: 429 });
      if (calls === 2) return new Response("unavailable", { status: 503 });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const data = await fetchJson<{ ok: boolean }>("https://api.example/test", {
      retries: 2,
      fetchFn: mockFetch,
      sleepFn: async () => {},
    });

    expect(data).toEqual({ ok: true });
    expect(calls).toBe(3);
  });

  it("does not retry non-retryable 404 responses", async () => {
    let calls = 0;
    const mockFetch: typeof fetch = async () => {
      calls += 1;
      return new Response("not found", { status: 404 });
    };

    await expect(
      fetchJson("https://api.example/missing", {
        retries: 2,
        fetchFn: mockFetch,
        sleepFn: async () => {},
      })
    ).rejects.toBeInstanceOf(UpstreamHttpError);

    expect(calls).toBe(1);
  });
});
