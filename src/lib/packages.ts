import { cnbReleasesUrl, releaseSources, type ProductId } from "./site";

export const platforms = {
  windows: "Windows x64",
  linux: "Linux x64",
  server: "Linux Server",
  android: "Android",
};

export const androidAbis = ["arm64-v8a", "armeabi-v7a", "x86_64"] as const;
export const releaseChannels = ["stable", "nightly"] as const;

export type Platform = keyof typeof platforms;
export type ChannelKey = (typeof releaseChannels)[number];

export interface Asset {
  name: string;
  url: string;
  mirror?: string;
  abi?: (typeof androidAbis)[number];
}

export interface Release {
  tag: string;
  version: string;
  published: string;
  channel: "Nightly" | "Preview" | "Stable";
  url: string;
  mirror?: string;
  notes: string[];
  packages: Partial<Record<Platform, Asset[]>>;
  checksums?: Asset;
}

export interface ReleaseData {
  verified: string;
  releases: Release[];
  offline?: boolean;
}

export interface FeedEntry extends Release {
  product: ProductId;
  label: string;
  anchor: string;
  channelKey: ChannelKey;
}

export interface ProductFeed {
  id: ProductId;
  label: string;
  url: string;
  cnbUrl?: string;
  snapshotDate: string;
  mirrorPending?: boolean;
  releases: FeedEntry[];
  latest: Partial<Record<ChannelKey, FeedEntry>>;
}

export interface ReleaseBundle {
  verified: string;
  checkedAt: number;
  defaultChannel: ChannelKey;
  availableChannels: Record<ChannelKey, boolean>;
  feeds: ProductFeed[];
}

export interface PlatformInstallers {
  platform: Platform;
  label: string;
  product: ProductId;
  productLabel: string;
  files: Asset[];
}

export const installers = {
  windows: [/^IceCode-win-Setup\.exe$/i],
  linux: [
    /^IceCode\.AppImage$/i,
    /^ice-code_.*_amd64\.deb$/,
    /^ice-code-.*\.x86_64\.rpm$/,
    /^ice-code-.*-x86_64\.pkg\.tar\.zst$/,
  ],
  server: [
    /^ice-server-x86_64-unknown-linux-gnu\.tar\.gz$/,
    /^ice-code-server-x86_64-unknown-linux-gnu\.tar\.xz$/,
  ],
};

export function channelKeyOf(release: Pick<Release, "channel">): ChannelKey {
  return release.channel === "Stable" ? "stable" : "nightly";
}

export function packagesFor(release: Release) {
  return (Object.keys(platforms) as Platform[]).flatMap((platform) => {
    const files = release.packages[platform];
    return files?.length ? [{ platform, label: platforms[platform], files }] : [];
  });
}

function isMirrorPending(entry: FeedEntry | undefined, checkedAt: number) {
  if (!entry) return false;
  const ageMs = checkedAt - Date.parse(entry.published);
  // Expect CNB sync within a 60-minute window after GitHub Release publication.
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > 60 * 60 * 1000) return false;
  const packageAssets = packagesFor(entry).flatMap((group) => group.files);
  if (!packageAssets.length) return false;
  return packageAssets.some((asset) => !asset.mirror);
}

export function buildReleaseBundle(
  inputs: { id: ProductId; data: ReleaseData; cnbRepo?: string }[],
  checkedAt = Date.now(),
): ReleaseBundle {
  const byId = new Map(inputs.map((item) => [item.id, item]));
  let verified = "";

  const feeds: ProductFeed[] = releaseSources.map((source) => {
    const input = byId.get(source.id);
    const data: ReleaseData = input?.data ?? { verified: "", releases: [], offline: true };
    if (data.verified && data.verified > verified) verified = data.verified;

    const cnbUrl = cnbReleasesUrl(input?.cnbRepo ?? source.cnbRepo) || undefined;
    const releases: FeedEntry[] = [...data.releases]
      .sort((a, b) => Date.parse(b.published) - Date.parse(a.published))
      .map((release) => ({
        ...release,
        product: source.id,
        label: source.label,
        // Keep existing desktop permalinks even if both repositories use the same tag.
        anchor: source.id === "desktop" ? release.tag : source.id + "-" + release.tag,
        channelKey: channelKeyOf(release),
      }));

    const latest: Partial<Record<ChannelKey, FeedEntry>> = {};
    const stable = releases.find((item) => item.channelKey === "stable");
    const nightly = releases.find((item) => item.channelKey === "nightly");
    if (stable) latest.stable = stable;
    if (nightly) latest.nightly = nightly;

    const mirrorPending =
      Boolean(cnbUrl) && (isMirrorPending(stable, checkedAt) || isMirrorPending(nightly, checkedAt));

    return {
      id: source.id,
      label: source.label,
      url: `https://github.com/${source.repo}/releases`,
      cnbUrl,
      snapshotDate: data.offline && data.verified ? data.verified.slice(0, 10) : "",
      mirrorPending,
      releases,
      latest,
    };
  });

  const availableChannels: Record<ChannelKey, boolean> = {
    stable: feeds.some((feed) => Boolean(feed.latest.stable)),
    nightly: feeds.some((feed) => Boolean(feed.latest.nightly)),
  };
  const defaultChannel: ChannelKey = availableChannels.stable
    ? "stable"
    : availableChannels.nightly
      ? "nightly"
      : "stable";

  return {
    verified: verified || new Date(checkedAt).toISOString(),
    checkedAt,
    defaultChannel,
    availableChannels,
    feeds,
  };
}

export function slimReleaseBundle(bundle: ReleaseBundle): ReleaseBundle {
  return {
    ...bundle,
    feeds: bundle.feeds.map((feed) => ({
      ...feed,
      releases: [],
    })),
  };
}

export function releasesForChannel(bundle: ReleaseBundle, channel: ChannelKey): FeedEntry[] {
  return bundle.feeds.flatMap((feed) => (feed.latest[channel] ? [feed.latest[channel]!] : []));
}

export function installersForChannel(bundle: ReleaseBundle, channel: ChannelKey): PlatformInstallers[] {
  return releasesForChannel(bundle, channel).flatMap((release) =>
    packagesFor(release).map((group) => ({
      ...group,
      product: release.product,
      productLabel: release.label,
    })),
  );
}

export function allReleases(bundle: ReleaseBundle): FeedEntry[] {
  return bundle.feeds
    .flatMap((feed) => feed.releases)
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
}

export function serializeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}
