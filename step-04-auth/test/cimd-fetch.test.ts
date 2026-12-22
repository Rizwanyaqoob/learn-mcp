import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchClientMetadataResource } from "../src/auth";

const CLIENT_METADATA_URL = "https://chatgpt.com/oauth/client.json";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Client ID Metadata Document fetch", () => {
  it("refuses non-HTTPS documents", async () => {
    await expect(fetchClientMetadataResource("http://example.test/client.json")).rejects.toThrow(
      /HTTPS/,
    );
  });

  it("refuses URLs with embedded credentials", async () => {
    await expect(
      fetchClientMetadataResource("https://user:pass@example.test/client.json"),
    ).rejects.toThrow(/credentials/);
  });

  it.each([301, 302, 303, 307, 308])(
    "refuses a %i redirect instead of following it",
    async (status) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(null, { status, headers: { location: "https://evil.test" } })),
      );

      await expect(fetchClientMetadataResource(CLIENT_METADATA_URL)).rejects.toThrow(/redirect/);
    },
  );

  it("passes 304 Not Modified through for conditional revalidation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 304 })),
    );

    const response = await fetchClientMetadataResource(CLIENT_METADATA_URL);
    expect(response.status).toBe(304);
  });

  it("asks fetch not to follow redirects", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await fetchClientMetadataResource(CLIENT_METADATA_URL);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchMock.mock.calls[0] as unknown as [unknown, RequestInit];
    expect(call[1].redirect).toBe("manual");
  });
});
