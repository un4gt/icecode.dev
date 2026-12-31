import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cnbReleases, githubReleases } from "../src/lib/site";
import { installers, type Asset, type Platform, type Release, type ReleaseData } from "../src/lib/packages";

interface GitHubRelease {
  tag_name: string;
  html_url: string;
  published_at: string;
  body: string | null;
  prerelease: boolean;
  draft: boolean;
  assets: {
    name: string;
    browser_download_url: string;
    state: string;
    size: number;
    digest?: string;
  }[];
}

interface MirrorRelease {
  tag_ref: string;
  is_draft: boolean;
  assets: {
    name: string;
    path: string;
    size_in_byte: number;
    hash_algo: string;
    hash_value: string;
  }[];
}

const snapshot = "src/data/releases.json";
const cache = ".cache/releases.json";

function readSnapshot(path: string): ReleaseData | undefined {
  try {
    const data = JSON.parse(readFileSync(path, "utf8"));
    if (data.verified && data.releases?.length) return data;
  } catch {
    // A fresh checkout may not have a local cache.
  }
}

async function request(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
}

// CNB's JSON API requires a login. Read only public release data from the
// rendered list. Never persist the page, session data, or signed URLs.
async function readMirrors() {
  const mirrors = new Map<string, { release: MirrorRelease; url: string }>();
  try {
    const html = await (await request(cnbReleases)).text();
    const payload = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s)?.[1];
    if (!payload) throw new Error("Missing CNB release metadata");
    const repo = JSON.parse(payload).props.pageProps.initialState.slug.repo;
    const releases: MirrorRelease[] = repo.releases.list.data.releases;
    for (const release of releases) {
      if (release.is_draft || !Array.isArray(release.assets)) continue;
      const tag = release.tag_ref.replace(/^refs\/tags\//, "");
      const path = new URL(cnbReleases).pathname + "/tag/" + encodeURIComponent(tag);
      if (html.includes(`href="${path}"`)) {
        mirrors.set(tag, { release, url: new URL(path, cnbReleases).href });
      }
    }
  } catch (error) {
    console.warn("CNB unavailable, using GitHub only.", error);
  }
  return mirrors;
}

function releaseNotes(body: string) {
  const changes = body.split(/^##\s+(?:New Contributors|Contributors)/im)[0];
  return changes
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^[-*+]\s+/, "")
        .replace(/ by @\S+ in https:\/\/github\.com\/.*$/, ""),
    )
    .filter((line) => line && !/^(?:#|https?:|<!--|\**Full Changelog)/i.test(line))
    .slice(0, 4);
}

async function refresh(): Promise<ReleaseData> {
  const [response, mirrors] = await Promise.all([
    request("https://api.github.com/repos/un4gt/ice-code/releases?per_page=100"),
    readMirrors(),
  ]);
  const source: GitHubRelease[] = await response.json();
  const releases: Release[] = [];
  for (const item of source) {
    const tag = item.tag_name;
    if (item.draft || !item.published_at || !item.html_url.startsWith(githubReleases + "/tag/")) continue;
    const mirror = mirrors.get(tag);
    const assets: Asset[] = [];
    for (const file of item.assets) {
      const url = file.browser_download_url;
      if (file.state !== "uploaded" || file.size <= 0 || !url.startsWith(githubReleases + "/download/"))
        continue;
      const asset: Asset = { name: file.name, url };
      const copy = mirror?.release.assets.find((entry) => entry.name === file.name);
      if (
        copy &&
        copy.size_in_byte === file.size &&
        copy.hash_algo === "sha256" &&
        file.digest === "sha256:" + copy.hash_value &&
        copy.path ===
          new URL(cnbReleases).pathname +
            "/download/" +
            encodeURIComponent(tag) +
            "/" +
            encodeURIComponent(file.name)
      ) {
        asset.mirror = new URL(copy.path, cnbReleases).href;
      }
      assets.push(asset);
    }
    const packages: Release["packages"] = {};
    for (const platform of Object.keys(installers) as Platform[]) {
      const files = installers[platform].flatMap((pattern) =>
        assets.filter((file) => pattern.test(file.name)),
      );
      if (files.length) packages[platform] = files;
    }
    const nightly = /(?:^|-)nightly(?:\.|$)/i.test(tag);
    releases.push({
      tag,
      version: nightly ? tag.split(/-nightly/i)[0] : tag,
      published: item.published_at,
      channel: nightly ? "Nightly" : item.prerelease ? "Preview" : "Stable",
      url: item.html_url,
      mirror: assets.some((file) => file.mirror) ? mirror?.url : undefined,
      notes: releaseNotes(item.body ?? ""),
      packages,
      checksums: assets.find((file) => file.name === "SHA256SUMS"),
    });
  }
  if (!releases.length) throw new Error("No published releases");
  releases.sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
  return { verified: new Date().toISOString(), releases };
}

mkdirSync(".cache", { recursive: true });
try {
  const data = await refresh();
  const output = JSON.stringify(data, null, 2) + "\n";
  writeFileSync(cache, output);
  if (process.argv.includes("--snapshot")) {
    mkdirSync("src/data", { recursive: true });
    writeFileSync(snapshot, output);
  }
  console.log(`${data.releases.length} releases · ${data.releases[0].tag}`);
} catch (error) {
  const previous = [readSnapshot(cache), readSnapshot(snapshot)]
    .filter((data): data is ReleaseData => !!data)
    .sort((a, b) => b.verified.localeCompare(a.verified))[0];
  console.warn("Cannot refresh releases.", error, previous?.verified ?? "No verified snapshot");
  const fallback = previous ?? { verified: "", releases: [] };
  writeFileSync(cache, JSON.stringify({ ...fallback, offline: true }));
}
