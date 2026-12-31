const menu = document.querySelector<HTMLButtonElement>(".index-button")!;
const directory = document.querySelector(".directory")!;
const searchButton = document.querySelector<HTMLButtonElement>(".search-button")!;
const dialog = document.querySelector<HTMLDialogElement>("#doc-search")!;
const input = dialog.querySelector("input")!;
const results = Array.from(dialog.querySelectorAll<HTMLAnchorElement>("a"));
const empty = dialog.querySelector("p")!;

if (/Mac|iPhone|iPad/.test(navigator.platform)) searchButton.querySelector("kbd")!.textContent = "⌘ K";
menu.addEventListener("click", () => {
  menu.setAttribute("aria-expanded", String(menu.getAttribute("aria-expanded") !== "true"));
});
document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (!dialog.open) searchButton.click();
    input.select();
  }
  if (event.key === "Escape" && !dialog.open && menu.getAttribute("aria-expanded") === "true") {
    menu.setAttribute("aria-expanded", "false");
    menu.focus();
  }
});
document.addEventListener("click", (event) => {
  if (!directory.contains(event.target as Node)) menu.setAttribute("aria-expanded", "false");
});

input.addEventListener("input", () => {
  const words = input.value.trim().toLowerCase().split(/\s+/);
  for (const result of results) {
    result.hidden = !words.every((word) => result.dataset.body!.includes(word));
  }
  empty.hidden = results.some((result) => !result.hidden);
});
dialog.addEventListener("keydown", (event) => {
  if (event.isComposing) return;
  const visible = results.filter((result) => !result.hidden);
  const index = visible.indexOf(document.activeElement as HTMLAnchorElement);
  if (event.key === "Enter" && event.target === input) {
    visible[0]?.click();
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const next = index + (event.key === "ArrowDown" ? 1 : -1);
    (visible[next] ?? input).focus();
  }
});
for (const result of results) {
  result.addEventListener("click", () => dialog.close());
}

const template = document.querySelector<HTMLTemplateElement>("#example-controls")!;
const copyStatus = document.querySelector<HTMLElement>("#copy-result")!;
let restore: ReturnType<typeof setTimeout>;
for (const example of document.querySelectorAll(".steps blockquote")) {
  const controls = template.content.cloneNode(true) as DocumentFragment;
  const button = controls.querySelector("button")!;
  example.prepend(controls.querySelector("svg")!);
  example.append(button);
  button.addEventListener("click", async () => {
    const text = example.querySelector("p")!;
    clearTimeout(restore);
    document.querySelector(".copied")?.classList.remove("copied");
    try {
      await navigator.clipboard.writeText(text.textContent!.trim());
      button.classList.add("copied");
      copyStatus.textContent = copyStatus.dataset.success!;
    } catch {
      window.getSelection()?.selectAllChildren(text);
      copyStatus.textContent = copyStatus.dataset.failure!;
    }
    restore = setTimeout(() => {
      button.classList.remove("copied");
      copyStatus.textContent = "";
    }, 1900);
  });
}

const sections = Array.from(document.querySelectorAll(".steps h2"));
const links = document.querySelectorAll(".toc nav a");
function highlightSection() {
  const active = sections.filter((section) => section.getBoundingClientRect().top <= 90).length - 1;
  const bottom =
    window.scrollY > 0 && window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const target = sections.findIndex((section) => section.matches(":target"));
  let index = Math.max(0, active);
  if (document.documentElement.scrollHeight <= innerHeight && target >= 0) {
    // A short article fits without scrolling, so its hash identifies the selected section.
    index = target;
  } else if (bottom) {
    index = target >= 0 && target >= active ? target : sections.length - 1;
  }
  links.forEach((link, i) => {
    if (i === index) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}
window.addEventListener("scroll", highlightSection, { passive: true });
window.addEventListener("resize", highlightSection);
window.addEventListener("hashchange", highlightSection);
highlightSection();
