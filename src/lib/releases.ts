import { existsSync, readFileSync } from "node:fs";
import {
  allReleases,
  buildReleaseBundle,
  installersForChannel,
  releasesForChannel,
  slimReleaseBundle,
  type ReleaseData,
} from "./packages";
import { resolveCnbRepo } from "./release-sync";
import { releaseSources } from "./site";

function loadFeedData(file: string): ReleaseData {
  const cachePath = ".cache/" + file;
  const snapshotPath = "src/data/" + file;
  const target = existsSync(cachePath) ? cachePath : snapshotPath;
  return JSON.parse(readFileSync(target, "utf8"));
}

export const releaseBundle = buildReleaseBundle(
  releaseSources.map((source) => ({
    id: source.id,
    data: loadFeedData(source.file),
    cnbRepo: resolveCnbRepo(source, process.env),
  })),
);

export const slimBundle = slimReleaseBundle(releaseBundle);
export const feeds = releaseBundle.feeds;
export const defaultChannel = releaseBundle.defaultChannel;
export const latestReleases = releasesForChannel(releaseBundle, defaultChannel);
export const latestInstallers = installersForChannel(releaseBundle, defaultChannel);
export const releases = allReleases(releaseBundle);
