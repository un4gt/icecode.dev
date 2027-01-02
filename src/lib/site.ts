const desktopRepo = "un4gt/ice-code";
export const releaseSources = [
  {
    id: "desktop",
    label: "Desktop / Server",
    repo: desktopRepo,
    cnbRepo: "code-with-magic/ice-code-releases",
    checksumName: "SHA256SUMS",
    file: "releases.json",
  },
  {
    id: "android",
    label: "Android",
    repo: "un4gt/ice-code-mobile",
    // Reserved slot for the Android CNB release repository (can also be configured via ANDROID_CNB_REPO / MOBILE_CNB_REPO).
    cnbRepo: "",
    checksumName: "SHA256SUMS.txt",
    file: "mobile-releases.json",
  },
] as const;

export type ReleaseSource = (typeof releaseSources)[number];
export type ProductId = ReleaseSource["id"];

export const repository = "https://github.com/" + desktopRepo;

export function normalizeCnbRepo(cnbRepo = "") {
  return cnbRepo
    .trim()
    .replace(/^https?:\/\/(?:api\.)?cnb\.cool\//, "")
    .replace(/\/-\/releases\/?$/, "")
    .replace(/^\/+|\/+$/g, "");
}

export function cnbReleasesUrl(cnbRepo = "") {
  const slug = normalizeCnbRepo(cnbRepo);
  return slug ? `https://cnb.cool/${slug}/-/releases` : "";
}

export const cnbReleases = cnbReleasesUrl(releaseSources[0].cnbRepo);

export const navigation = {
  features: ["功能", "Features"],
  download: ["下载", "Download"],
  docs: ["文档", "Docs"],
  changelog: ["更新日志", "Changelog"],
} as const;

export type Page = "home" | keyof typeof navigation;
export type Language = "zh" | "en";

export function locales() {
  return [
    { params: { lang: undefined }, props: { lang: "zh" as const } },
    { params: { lang: "en" }, props: { lang: "en" as const } },
  ];
}

export function translate(lang: Language) {
  return (zh: string, en: string) => (lang === "zh" ? zh : en);
}

export function link(lang: Language, path = "") {
  return (lang === "en" ? "/en/" : "/") + (path ? path + "/" : "");
}
