import { defineEventHandler } from "h3";
import { toIssues } from "../../../shared/issues";
import { parseBody, previewBodySchema, reply } from "../../utils/adminBodies";
import { MarkdownError, markdownIssue, renderMarkdown } from "../../utils/markdown";

// The publish renderer, so what the editor previews is what a publish stores.
export default defineEventHandler(async (event) => {
  const body = await parseBody(event, previewBodySchema);
  if (!body.ok) return body.response;
  try {
    return await renderMarkdown(body.data.bodyMd);
  } catch (error) {
    if (!(error instanceof MarkdownError)) throw error;
    return reply(event, 422, { issues: toIssues([markdownIssue(error)]) });
  }
});
