import type { ImageMetadata } from "astro";
import type { Language } from "./site";

const descriptions = {
  desktop: ["桌面端的会话与代码审阅", "Desktop conversation and code review"],
  web: ["浏览器中的工作空间", "Workspace in a browser"],
  mobile: ["手机端的任务会话", "Task conversation on mobile"],
  agents: ["选择编程助手", "Choosing a coding agent"],
  review: ["文件的 Git 差异", "Git diff for a changed file"],
  terminal: ["项目终端与 Git 状态", "Project terminal and Git status"],
  environments: ["选择工作环境", "Choosing a development environment"],
  mcp: ["Playwright MCP 工具调用与结果", "Playwright MCP tool calls and results"],
  "cross-device": ["跨端查看同一项任务", "Following the same task across devices"],
} as const;

export type CaptureKey = keyof typeof descriptions;
export const themes = ["dark", "light"] as const;
const images = import.meta.glob<ImageMetadata>("/src/assets/captures/*.png", {
  eager: true,
  import: "default",
});
// Use the existing Orbit session when it already illustrates the feature.
const fallback: Partial<Record<CaptureKey, CaptureKey>> = {
  review: "web",
  "cross-device": "desktop",
};

export function capture(key: CaptureKey, theme: (typeof themes)[number], lang: Language) {
  const name = `${key}-${theme}.png`;
  const dedicated = images["/src/assets/captures/" + name];
  const image = dedicated ?? (fallback[key] && images[`/src/assets/captures/${fallback[key]}-${theme}.png`]);
  const mobile = key === "mobile";
  const feature = !mobile && key !== "desktop" && key !== "web";
  return {
    image,
    name,
    width: image?.width ?? (mobile ? 1080 : 1920),
    height: image?.height ?? (mobile ? 2340 : feature ? 960 : 1080),
    alt: "ICE Code · " + descriptions[key][lang === "zh" ? 0 : 1],
    visible: Boolean(image) || import.meta.env.DEV,
    pairWithMobile:
      key === "cross-device" && !dedicated && !!image && !!images[`/src/assets/captures/mobile-${theme}.png`],
  };
}
