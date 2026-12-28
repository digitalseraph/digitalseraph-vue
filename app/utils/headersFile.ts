/**
 * Reads one rule's headers from the text of a Cloudflare `_headers` file.
 * A rule is an unindented path pattern followed by indented `Name: value` lines;
 * `#` comments and `! Name` detach lines are skipped. Throws when the rule is missing.
 */
export function readHeaderRule(text: string, pattern: string): Record<string, string> {
  const lines = text.split("\n");
  const start = lines.indexOf(pattern);
  if (start === -1) throw new Error(`_headers: no rule for ${pattern}`);

  const headers: Record<string, string> = {};
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("#")) continue;
    if (!/^\s/.test(line) || !line.trim()) break;
    const header = line.trim().match(/^([\w-]+):\s*(.*)$/);
    if (header?.[1] && header[2] !== undefined) headers[header[1]] = header[2];
  }
  return headers;
}
