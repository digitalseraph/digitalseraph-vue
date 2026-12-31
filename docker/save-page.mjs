// usage: save-page.mjs URL FILE - waits up to two minutes for the server, then saves the page.
import { writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const [url, file] = process.argv.slice(2);
for (let tries = 0; tries < 60; tries++) {
  const response = await fetch(url).catch(() => null);
  if (response?.ok) {
    await writeFile(file, await response.text());
    process.exit(0);
  }
  await sleep(2000);
}
console.error(`${url} did not answer`);
process.exit(1);
