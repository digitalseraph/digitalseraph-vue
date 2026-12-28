import { defineEventHandler } from "h3";
import { parseBody, previewBodySchema } from "../../utils/adminBodies";
import { renderMarkdown } from "../../utils/markdown";

// The publish renderer, so what the editor previews is what a publish stores.
export default defineEventHandler(async (event) => {
  const body = await parseBody(event, previewBodySchema);
  return body.ok ? renderMarkdown(body.data.bodyMd) : body.response;
});
