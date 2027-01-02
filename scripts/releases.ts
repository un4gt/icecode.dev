import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { channelKeyOf, type ReleaseData } from "../src/lib/packages";
import { refreshSource } from "../src/lib/release-sync";
import { releaseSources, type ReleaseSource } from "../src/lib/site";

function readSnapshot(path: string): ReleaseData | undefined {
  try {
    const data = JSON.parse(readFileSync(path, "utf8"));
    if (data.verified && data.releases?.length) return data;
  } catch {
    // A fresh checkout may not have a local cache.
  }
}

async function updateFeed(feed: ReleaseSource) {
  const snapshot = "src/data/" + feed.file;
  const cache = ".cache/" + feed.file;
  let data: ReleaseData;
  try {
    data = await refreshSource(feed, process.env);
  } catch (error) {
    const previous = [readSnapshot(cache), readSnapshot(snapshot)]
      .filter((entry): entry is ReleaseData => !!entry)
      .sort((a, b) => b.verified.localeCompare(a.verified))[0];
    console.warn(`Cannot refresh ${feed.label}.`, error, previous?.verified ?? "No verified snapshot");
    data = { verified: previous?.verified ?? "", releases: previous?.releases ?? [], offline: true };
  }
  const output = JSON.stringify(data, null, 2) + "\n";
  writeFileSync(cache, output);
  if (!data.offline && process.argv.includes("--snapshot")) writeFileSync(snapshot, output);

  const stable = data.releases.find((item) => channelKeyOf(item) === "stable")?.tag ?? "none";
  const nightly = data.releases.find((item) => channelKeyOf(item) === "nightly")?.tag ?? "none";
  console.log(`${feed.label}: ${data.releases.length} releases · stable=${stable} · nightly=${nightly}`);
}

mkdirSync(".cache", { recursive: true });
if (process.argv.includes("--snapshot")) mkdirSync("src/data", { recursive: true });
await Promise.all(releaseSources.map(updateFeed));
