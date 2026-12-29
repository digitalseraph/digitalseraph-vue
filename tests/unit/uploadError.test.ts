import { describe, expect, it } from "vitest";
import { photoErrorMessage, uploadErrorMessage } from "~/utils/admin/uploadError";
import { CONTENT_TYPES, MAX_UPLOAD_BYTES } from "../../server/utils/media";

const answered = (statusCode: number) => Object.assign(new Error("[POST] /api/admin/media"), { statusCode, options: { headers: { "x-csrf-token": "secret" } } });

describe("uploadErrorMessage", () => {
  it("names the limit for a file that is too large", () => {
    expect(uploadErrorMessage("a.png", answered(413))).toBe('"a.png" is too large. An image can be up to 10 MB.');
  });

  it("names the supported types", () => {
    expect(uploadErrorMessage("a.svg", answered(415))).toBe('"a.svg" is not a supported image. Use PNG, JPEG, GIF, WebP or AVIF.');
  });

  it("agrees with what the server accepts", () => {
    expect(uploadErrorMessage("a", answered(413))).toContain(`${MAX_UPLOAD_BYTES / 1024 / 1024} MB`);
    const types = uploadErrorMessage("a", answered(415)).toLowerCase().replace("jpeg", "jpg");
    for (const type of Object.keys(CONTENT_TYPES)) expect(types).toContain(type);
  });

  it("says when there was no answer", () => {
    expect(uploadErrorMessage("a.png", new TypeError("fetch failed"))).toBe(
      '"a.png" was not uploaded because the server did not answer. Check the connection and add it again.',
    );
    expect(uploadErrorMessage("a.png", undefined)).toContain("did not answer");
  });

  it.each([400, 401, 403, 500])("stays general for a %i", (status) => {
    expect(uploadErrorMessage("a.png", answered(status))).toBe('"a.png" was not uploaded. Add it again.');
  });

  it("never carries text of the error, which can hold the CSRF token", () => {
    for (const status of [403, 413, 415, 500]) expect(uploadErrorMessage("a.png", answered(status))).not.toMatch(/secret|POST/);
  });
});

it("photoErrorMessage says why the photo stays here and what to do", () => {
  expect(photoErrorMessage("a.jpg")).toBe(
    '"a.jpg" was not uploaded because its hidden data, such as the place it was taken, could not be removed. Open it in an image editor, save it as a new JPEG and add that.',
  );
});
