import { readFileSync } from "node:fs";
import { packagesFor, type ReleaseData } from "./packages";
import { releaseSources } from "./site";

export const feeds = releaseSources.map(({ id, label, repo, file }) => {
  const data: ReleaseData = JSON.parse(readFileSync(".cache/" + file, "utf8"));
  const releases = data.releases.map((release) => ({
    ...release,
    product: id,
    label,
    // Keep existing desktop permalinks even if both repositories use the same tag.
    anchor: id === "desktop" ? release.tag : id + "-" + release.tag,
  }));
  return {
    id,
    label,
    url: `https://github.com/${repo}/releases`,
    snapshotDate: data.offline ? data.verified.slice(0, 10) : "",
    releases,
  };
});

export const latestReleases = feeds.flatMap((feed) => feed.releases.slice(0, 1));
export const latestInstallers = latestReleases.flatMap(packagesFor);
export const releases = feeds
  .flatMap((feed) => feed.releases)
  .sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
