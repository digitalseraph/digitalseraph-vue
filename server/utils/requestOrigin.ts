import { getRequestURL, type H3Event } from "h3";

/**
 * The origin the browser used. Nitro's Cloudflare preset does not mark the event as encrypted, so h3 alone says
 * `http` unless an x-forwarded-proto header is present; the Worker's own request URL is always right.
 */
export function requestOrigin(event: H3Event): string {
  const url = event.context.cloudflare?.request?.url;
  return url ? new URL(url).origin : getRequestURL(event).origin;
}
