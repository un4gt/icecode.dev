export const repository = "https://github.com/un4gt/ice-code";
export const githubReleases = repository + "/releases";
export const cnbReleases = "https://cnb.cool/code-with-magic/ice-code-releases/-/releases";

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
