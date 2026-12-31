import type { MarkdownInstance } from "astro";
import { Bot, CodeXml, Download, Globe, Layers, Monitor, SquarePlus, Terminal, Zap } from "@lucide/astro";
import { link, translate, type Language } from "./site";

const entries = import.meta.glob<MarkdownInstance<{ title: string; description: string }>>("../docs/*/*.md", {
  eager: true,
});

export const pages = [
  { slug: "start", icon: Zap, group: 0 },
  { slug: "install", icon: Download, group: 0 },
  { slug: "web", icon: Globe, group: 0 },
  { slug: "sessions", icon: SquarePlus, group: 0 },
  { slug: "agents", icon: Bot, group: 1 },
  { slug: "review", icon: CodeXml, group: 1 },
  { slug: "terminal", icon: Terminal, group: 1 },
  { slug: "environments", icon: Monitor, group: 2 },
  { slug: "mcp", icon: Layers, group: 2 },
];

export function documents(lang: Language) {
  const t = translate(lang);
  const groups = [t("入门", "Getting started"), t("工作空间", "Workspace"), t("进阶", "Advanced")];
  return pages.map(({ slug, icon, group }) => {
    const file = entries[`../docs/${lang}/${slug}.md`];
    return {
      slug,
      icon,
      group: groups[group],
      title: file.frontmatter.title,
      description: file.frontmatter.description,
      href: link(lang, slug === "start" ? "docs" : "docs/" + slug),
      file,
    };
  });
}
