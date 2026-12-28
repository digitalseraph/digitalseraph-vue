// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import previewRoute from "../../server/api/admin/preview.post";
import { adminEvent } from "./adminEvent";

afterEach(() => vi.restoreAllMocks());

async function callPreview(body: unknown) {
  const { event, res } = adminEvent("/api/admin/preview", { method: "POST" });
  event._requestBody = JSON.stringify(body);
  const out = await previewRoute(event);
  return { out, status: res.statusCode };
}

describe("POST /api/admin/preview", () => {
  it("renders the body as minimark", async () => {
    const { out, status } = await callPreview({ bodyMd: "Hi **there**" });
    expect(status).toBe(200);
    expect(out).toMatchObject({ type: "minimark" });
  });

  it("renders a body that starts with a rule", async () => {
    const { out } = await callPreview({ bodyMd: "---\n**Update:** moved\n\n---\n\nBody" });
    expect(JSON.stringify(out)).toContain("Update:");
  });

  it("422 on bodyMd, in the issues shape, for a body that fails to render", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { out, status } = await callPreview({ bodyMd: "::note\n---\na: *nope\n---\n::" });
    expect(status).toBe(422);
    expect(out).toMatchObject({ issues: [{ path: ["bodyMd"], message: expect.stringContaining("could not be rendered") }] });
    expect(JSON.stringify(out)).not.toMatch(/nope|Alias|stack/);
  });

  it("400 with issues for a bad body", async () => {
    const { out, status } = await callPreview({ bodyMd: 1 });
    expect(status).toBe(400);
    expect(out).toHaveProperty("issues");
  });
});
