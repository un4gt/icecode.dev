import {
  androidAbis,
  buildReleaseBundle,
  installers,
  type Asset,
  type Release,
  type ReleaseBundle,
  type ReleaseData,
} from "./packages";
import {
  cnbReleasesUrl,
  normalizeCnbRepo,
  releaseSources,
  type ProductId,
  type ReleaseSource,
} from "./site";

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
  tag_ref?: string;
  tag_name?: string;
  is_draft?: boolean;
  draft?: boolean;
  assets?: {
    name: string;
    path?: string;
    browser_download_url?: string;
    size_in_byte?: number;
    size?: number;
    hash_algo?: string;
    hash_value?: string;
  }[];
}

export interface ReleaseSyncEnv {
  GITHUB_TOKEN?: string;
  CNB_TOKEN?: string;
  DESKTOP_CNB_REPO?: string;
  ANDROID_CNB_REPO?: string;
  MOBILE_CNB_REPO?: string;
}

export function resolveCnbRepo(source: ReleaseSource, env?: ReleaseSyncEnv): string {
  if (source.id === "desktop") {
    return normalizeCnbRepo(env?.DESKTOP_CNB_REPO || source.cnbRepo);
  }
  return normalizeCnbRepo(env?.ANDROID_CNB_REPO || env?.MOBILE_CNB_REPO || source.cnbRepo);
}

async function request(url: string, headers?: Record<string, string>, timeoutMs = 10000) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "icecode-dev-release-sync",
      ...headers,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
}

function indexMirrorList(
  releases: MirrorRelease[],
  cnbPageUrl: string,
  verifyHtmlLinks?: string,
) {
  const mirrors = new Map<string, { release: MirrorRelease; url: string }>();
  const basePath = new URL(cnbPageUrl).pathname;
  for (const release of releases) {
    if (release.is_draft || release.draft || !Array.isArray(release.assets)) continue;
    const rawTag = release.tag_name ?? release.tag_ref ?? "";
    const tag = rawTag.replace(/^refs\/tags\//, "");
    if (!tag) continue;
    const path = basePath + "/tag/" + encodeURIComponent(tag);
    if (!verifyHtmlLinks || verifyHtmlLinks.includes(`href="${path}"`)) {
      mirrors.set(tag, { release, url: new URL(path, cnbPageUrl).href });
    }
  }
  return mirrors;
}

// Supports both authenticated CNB OpenAPI (when CNB_TOKEN is configured) and
// public CNB release list fallback. Never persists raw HTML, session data, or signed URLs.
async function readMirrors(cnbRepo: string, cnbToken?: string) {
  const slug = normalizeCnbRepo(cnbRepo);
  const cnbPageUrl = cnbReleasesUrl(slug);
  if (!slug || !cnbPageUrl) return new Map<string, { release: MirrorRelease; url: string }>();

  if (cnbToken) {
    try {
      const apiUrl = `https://api.cnb.cool/${slug}/-/releases?page=1&page_size=50`;
      const payload = (await (
        await request(apiUrl, {
          Accept: "application/json",
          Authorization: `Bearer ${cnbToken}`,
        })
      ).json()) as MirrorRelease[] | { releases?: MirrorRelease[] };
      const list = Array.isArray(payload) ? payload : payload.releases;
      if (Array.isArray(list) && list.length) {
        return indexMirrorList(list, cnbPageUrl);
      }
    } catch (error) {
      console.warn(`CNB API unavailable for ${slug}, falling back to public release page.`, error);
    }
  }

  try {
    const html = await (await request(cnbPageUrl)).text();
    const payload = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s)?.[1];
    if (!payload) throw new Error("Missing CNB release metadata");
    const repo = JSON.parse(payload).props.pageProps.initialState.slug.repo;
    const releases: MirrorRelease[] = repo.releases.list.data.releases;
    return indexMirrorList(releases, cnbPageUrl, html);
  } catch (error) {
    console.warn(`CNB unavailable for ${slug}, using GitHub only.`, error);
    return new Map<string, { release: MirrorRelease; url: string }>();
  }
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

function collectPackages(source: ReleaseSource, tag: string, assets: Asset[]) {
  const packages: Release["packages"] = {};
  if (source.id === "android") {
    const apks = androidAbis.flatMap((abi) => {
      const file = assets.find((asset) => asset.name === `ICE-Code-Mobile-${tag}-${abi}.apk`);
      return file ? [{ ...file, abi }] : [];
    });
    if (apks.length) packages.android = apks;
  } else {
    for (const platform of Object.keys(installers) as (keyof typeof installers)[]) {
      const files = installers[platform].flatMap((pattern) =>
        assets.filter((file) => pattern.test(file.name)),
      );
      if (files.length) packages[platform] = files;
    }
  }
  return packages;
}

export async function refreshSource(
  feed: ReleaseSource,
  env?: ReleaseSyncEnv,
): Promise<ReleaseData> {
  const githubReleases = `https://github.com/${feed.repo}/releases`;
  const cnbRepo = resolveCnbRepo(feed, env);
  const cnbPageUrl = cnbReleasesUrl(cnbRepo);
  const cnbBasePath = cnbPageUrl ? new URL(cnbPageUrl).pathname : "";

  const githubHeaders: Record<string, string> = {
    Accept: "application/vnd.github+json",
  };
  if (env?.GITHUB_TOKEN) {
    githubHeaders.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }

  const [response, mirrors] = await Promise.all([
    request(`https://api.github.com/repos/${feed.repo}/releases?per_page=100`, githubHeaders),
    cnbRepo ? readMirrors(cnbRepo, env?.CNB_TOKEN) : undefined,
  ]);
  const source: GitHubRelease[] = await response.json();
  const releases: Release[] = [];

  for (const item of source) {
    const tag = item.tag_name;
    if (item.draft || !item.published_at || !item.html_url.startsWith(githubReleases + "/tag/")) {
      continue;
    }
    const mirror = mirrors?.get(tag);
    const assets: Asset[] = [];

    for (const file of item.assets) {
      const url = file.browser_download_url;
      if (file.state !== "uploaded" || file.size <= 0 || !url.startsWith(githubReleases + "/download/")) {
        continue;
      }
      const asset: Asset = { name: file.name, url };
      const copy = mirror?.release.assets?.find((entry) => entry.name === file.name);
      const expectedPath =
        cnbBasePath + "/download/" + encodeURIComponent(tag) + "/" + encodeURIComponent(file.name);
      const copySize = copy?.size_in_byte ?? copy?.size;
      const copyPath = copy?.path ?? (copy?.browser_download_url ? new URL(copy.browser_download_url, cnbPageUrl).pathname : "");
      if (
        cnbPageUrl &&
        copy &&
        copySize === file.size &&
        copy.hash_algo?.toLowerCase() === "sha256" &&
        file.digest === "sha256:" + copy.hash_value &&
        copyPath === expectedPath
      ) {
        asset.mirror = new URL(expectedPath, cnbPageUrl).href;
      }
      assets.push(asset);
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
      packages: collectPackages(feed, tag, assets),
      checksums: assets.find((file) => file.name === feed.checksumName),
    });
  }

  if (!releases.length) throw new Error(`No published releases for ${feed.repo}`);
  releases.sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
  return { verified: new Date().toISOString(), releases };
}

export function resolveTargetProduct(hint?: {
  product?: string;
  repo?: string;
}): ProductId | undefined {
  if (!hint) return undefined;
  if (hint.product === "desktop" || hint.product === "android") return hint.product;
  if (hint.repo) {
    const clean = hint.repo.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\/+$/, "").toLowerCase();
    const matched = releaseSources.find(
      (source) => source.repo.toLowerCase() === clean || source.id === clean,
    );
    if (matched) return matched.id;
    // Match CNB mirror repository names as well (e.g. code-with-magic/ice-code-releases).
    if (clean.includes("mobile") || clean.includes("android")) return "android";
    if (clean.includes("ice-code")) return "desktop";
  }
  return undefined;
}

export async function refreshReleaseBundle(options?: {
  env?: ReleaseSyncEnv;
  previous?: ReleaseBundle;
  onlyProduct?: ProductId;
}): Promise<ReleaseBundle> {
  const env = options?.env;
  const previous = options?.previous;
  const onlyProduct = options?.onlyProduct;
  const now = Date.now();

  const inputs = await Promise.all(
    releaseSources.map(async (source) => {
      const cnbRepo = resolveCnbRepo(source, env);
      const prevFeed = previous?.feeds.find((item) => item.id === source.id);

      if (onlyProduct && source.id !== onlyProduct && prevFeed?.releases.length) {
        return {
          id: source.id,
          cnbRepo,
          data: {
            verified: previous!.verified,
            releases: prevFeed.releases,
            offline: Boolean(prevFeed.snapshotDate),
          } satisfies ReleaseData,
        };
      }

      try {
        const data = await refreshSource(source, env);
        return { id: source.id, cnbRepo, data };
      } catch (error) {
        console.warn(`Live refresh failed for ${source.label}.`, error);
        if (prevFeed?.releases.length) {
          return {
            id: source.id,
            cnbRepo,
            data: {
              verified: previous!.verified,
              releases: prevFeed.releases,
              offline: true,
            } satisfies ReleaseData,
          };
        }
        throw error;
      }
    }),
  );

  return buildReleaseBundle(inputs, now);
}
