import { expect, test } from "@playwright/test";

test.describe("unconfigured deployment", () => {
  test.skip(Boolean(process.env.E2E_SUPABASE), "covered by the configured suite");

  test("routes every app page to the setup checklist", async ({ page }) => {
    for (const path of ["/", "/studio", "/settings", "/library"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/setup$/);
    }
    await expect(page.getByRole("heading", { name: "Finish configuring this deployment" })).toBeVisible();
    await expect(page.getByText("AI_GATEWAY_API_KEY")).toBeVisible();
  });

  test("APIs refuse with a clear status instead of failing open", async ({ request }) => {
    const res = await request.post("/api/sessions", { data: { input: "hello" } });
    expect(res.status()).toBe(503);
    expect((await res.json()).error).toBe("not_configured");
  });
});

test.describe("PWA and security", () => {
  test("manifest is installable", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBe(true);
    const m = await res.json();
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/studio");
    const sizes = m.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
    for (const icon of m.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  });

  test("service worker is never cached and never caches API or auth responses", async ({ request }) => {
    const res = await request.get("/sw.js");
    expect(res.headers()["cache-control"]).toContain("no-store");
    const body = await res.text();
    expect(body).toContain('url.pathname.startsWith("/api/")');
    expect(body).toContain('caches.match("/offline")');
  });

  test("offline page is available", async ({ page }) => {
    await page.goto("/offline");
    await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  });

  test("security headers are set", async ({ request }) => {
    const res = await request.get("/offline");
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"]).not.toContain("unsafe-eval");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("design specimen is not served in production", async ({ request }) => {
    const res = await request.get("/dev/specimen/complete", { maxRedirects: 0 });
    expect([302, 307, 404]).toContain(res.status());
  });
});
