export const platforms = {
  windows: "Windows x64",
  linux: "Linux x64",
  server: "Linux Server",
  android: "Android",
};

export const androidAbis = ["arm64-v8a", "armeabi-v7a", "x86_64"] as const;
export type Platform = keyof typeof platforms;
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

export function packagesFor(release: Release) {
  return (Object.keys(platforms) as Platform[]).flatMap((platform) => {
    const files = release.packages[platform];
    return files?.length ? [{ platform, label: platforms[platform], files }] : [];
  });
}
