import { downloadPlatform } from "../lib/device";
import {
  allReleases,
  installersForChannel,
  packagesFor,
  releaseChannels,
  releasesForChannel,
  type Asset,
  type ChannelKey,
  type FeedEntry,
  type Platform,
  type ReleaseBundle,
} from "../lib/packages";

const KNOWN_APK_NOTE_ZH =
  "多数安卓手机和平板请选择 arm64-v8a，32 位 ARM 设备请选择 armeabi-v7a，x86_64 模拟器请选择 x86_64。";
const KNOWN_APK_NOTE_EN =
  "Use arm64-v8a for most phones and tablets, armeabi-v7a for 32-bit ARM devices, or x86_64 for x86_64 emulators.";

export function readReleaseBundle(): ReleaseBundle | undefined {
  const el = document.getElementById("ice-release-payload");
  if (!el?.textContent) return undefined;
  try {
    const parsed = JSON.parse(el.textContent) as ReleaseBundle;
    if (Array.isArray(parsed.feeds) && parsed.availableChannels) return parsed;
  } catch (error) {
    console.warn("Invalid release payload", error);
  }
  return undefined;
}

export function resolveActiveChannel(bundle: ReleaseBundle): ChannelKey {
  const param = new URLSearchParams(location.search).get("channel")?.toLowerCase();
  if (param === "stable" && bundle.availableChannels.stable) return "stable";
  if (param === "nightly" && bundle.availableChannels.nightly) return "nightly";
  return bundle.defaultChannel;
}

export function buildChannelHref(
  basePath: string,
  channel: ChannelKey,
  defaultChannel: ChannelKey,
  hash = "",
): string {
  const query = channel !== defaultChannel ? `?channel=${channel}` : "";
  return `${basePath}${query}${hash}`;
}

function updateUrlChannelParam(channel: ChannelKey, defaultChannel: ChannelKey) {
  const url = new URL(location.href);
  if (channel === defaultChannel) {
    url.searchParams.delete("channel");
  } else {
    url.searchParams.set("channel", channel);
  }
  const next = url.pathname + url.search + url.hash;
  if (next !== location.pathname + location.search + location.hash) {
    history.replaceState(null, "", next);
  }
}

function cloneIcon(id: string): Node {
  const tpl = document.getElementById(id) as HTMLTemplateElement | null;
  return tpl ? tpl.content.firstElementChild!.cloneNode(true) : document.createTextNode("");
}

export function syncReleaseStatus(bundle: ReleaseBundle) {
  const container = document.querySelector<HTMLElement>("[data-release-status]");
  if (!container) return;
  const snapshotLabel = container.dataset.snapshotLabel || "Release snapshot";
  const unavailableLabel = container.dataset.unavailableLabel || "Release data is unavailable";
  const unavailable = bundle.feeds.filter(
    (feed) => (!feed.latest.stable && !feed.latest.nightly && !feed.releases.length) || feed.snapshotDate,
  );
  container.replaceChildren(
    ...unavailable.map((feed) => {
      const p = document.createElement("p");
      const status = feed.snapshotDate
        ? `${snapshotLabel} · ${feed.snapshotDate} UTC`
        : unavailableLabel;
      p.append(`${feed.label} · ${status} · `);
      const a = document.createElement("a");
      a.href = feed.url;
      a.textContent = "GitHub Releases ↗";
      p.append(a);
      return p;
    }),
  );
  container.hidden = !unavailable.length;
}

export function bindChannelSwitches(
  bundle: ReleaseBundle,
  getActive: () => ChannelKey,
  onSelect: (channel: ChannelKey, fromUser: boolean) => void,
) {
  const switches = document.querySelectorAll<HTMLElement>("[data-channel-switch]");
  function renderButtons() {
    const active = getActive();
    for (const group of switches) {
      for (const btn of group.querySelectorAll<HTMLButtonElement>("[data-channel-option]")) {
        const key = btn.dataset.channelOption as ChannelKey;
        const enabled = Boolean(bundle.availableChannels[key]);
        const selected = enabled && key === active;
        btn.disabled = !enabled;
        btn.setAttribute("aria-pressed", String(selected));
        if (!enabled && btn.dataset.emptyHint) {
          btn.title = btn.dataset.emptyHint;
        } else {
          btn.removeAttribute("title");
        }
      }
    }
  }

  for (const group of switches) {
    group.addEventListener("click", (event) => {
      const btn = (event.target as Element | null)?.closest<HTMLButtonElement>(
        "[data-channel-option]:not(:disabled)",
      );
      if (!btn) return;
      const next = btn.dataset.channelOption as ChannelKey;
      if (next !== getActive()) onSelect(next, true);
    });
    group.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const enabled = releaseChannels.filter((key) => bundle.availableChannels[key]);
      if (enabled.length < 2) return;
      event.preventDefault();
      const currentIdx = enabled.indexOf(getActive());
      const nextIdx =
        event.key === "ArrowRight"
          ? (currentIdx + 1) % enabled.length
          : (currentIdx - 1 + enabled.length) % enabled.length;
      const next = enabled[nextIdx];
      onSelect(next, true);
      group.querySelector<HTMLButtonElement>(`[data-channel-option="${next}"]`)?.focus();
    });
  }

  renderButtons();
  return renderButtons;
}

export function initHomePage() {
  const root = document.querySelector<HTMLElement>("[data-home-releases]");
  if (!root) return;
  const bundle = readReleaseBundle();
  if (!bundle) return;

  const lang = root.dataset.lang === "en" ? "en" : "zh";
  const downloadPath = root.dataset.downloadPath || "/download/";
  const changelogPath = root.dataset.changelogPath || "/changelog/";
  const allDownloadsLabel = root.dataset.allDownloadsLabel || "All downloads";
  const apkLabel = root.dataset.apkLabel || "Get APK";
  const nightlyApkLabel = root.dataset.nightlyApkLabel || "Get Nightly APK";

  const versionsEl = root.querySelector<HTMLElement>("[data-home-versions]");
  const centerBtn = document.getElementById("center") as HTMLAnchorElement | null;
  const androidBtn = document.getElementById("android-download") as HTMLAnchorElement | null;
  const downloads = document.querySelectorAll<HTMLElement>("[data-download]");
  const phone = matchMedia("(max-width: 760px)");

  let activeChannel = resolveActiveChannel(bundle);

  function suggestPackage() {
    if (!centerBtn) return;
    const os = downloadPlatform();
    centerBtn.hidden = false;
    for (const item of downloads) {
      const available = item.dataset.available !== "false";
      item.hidden = !available || item.dataset.download !== os;
      if (!item.hidden) centerBtn.hidden = true;
    }
  }

  function renderHome(fromUser = false) {
    if (fromUser) updateUrlChannelParam(activeChannel, bundle!.defaultChannel);
    syncReleaseStatus(bundle!);
    updateButtons();

    const activeReleases = releasesForChannel(bundle!, activeChannel);
    const activeInstallers = installersForChannel(bundle!, activeChannel);
    const androidFeed = bundle!.feeds.find((feed) => feed.id === "android");
    const androidFallbackNightly =
      activeChannel !== "nightly" ? androidFeed?.latest.nightly : undefined;

    const releaseHero = root!.querySelector<HTMLElement>(".release-hero");
    if (releaseHero) {
      releaseHero.hidden = !bundle!.availableChannels.stable && !bundle!.availableChannels.nightly;
    }

    if (versionsEl) {
      versionsEl.replaceChildren(
        ...activeReleases.map((entry) => {
          const a = document.createElement("a");
          a.className = "version";
          a.href = `${changelogPath}#${entry.anchor}`;
          a.title = entry.tag;
          const span = document.createElement("span");
          if (entry.product === "desktop") {
            span.append("Desktop");
            const serverSpan = document.createElement("span");
            serverSpan.className = "server-label";
            serverSpan.textContent = " / Server";
            span.append(serverSpan, ` ${entry.version}`);
          } else {
            span.textContent = `${entry.label} ${entry.version}`;
          }
          a.append(span, cloneIcon("tpl-icon-arrow"));
          return a;
        }),
      );
      versionsEl.hidden = !activeReleases.length;
    }

    const dlHref = buildChannelHref(downloadPath, activeChannel, bundle!.defaultChannel);
    if (centerBtn) centerBtn.href = dlHref;

    const androidInstaller = activeInstallers.find((item) => item.platform === "android");
    if (androidBtn) {
      const labelNode = androidBtn.querySelector<HTMLElement>("[data-apk-text]");
      if (androidInstaller) {
        androidBtn.dataset.available = "true";
        androidBtn.href = buildChannelHref(
          downloadPath,
          activeChannel,
          bundle!.defaultChannel,
          "#android",
        );
        if (labelNode) labelNode.textContent = apkLabel;
      } else if (androidFallbackNightly) {
        androidBtn.dataset.available = "true";
        androidBtn.href = buildChannelHref(
          downloadPath,
          "nightly",
          bundle!.defaultChannel,
          "#android",
        );
        if (labelNode) labelNode.textContent = nightlyApkLabel;
      } else {
        androidBtn.dataset.available = "false";
      }
    }

    for (const os of ["windows", "linux"] as const) {
      const split = document.querySelector<HTMLElement>(`.split[data-download="${os}"]`);
      if (!split) continue;
      const installer = activeInstallers.find((item) => item.platform === os);
      if (!installer) {
        split.dataset.available = "false";
        continue;
      }
      split.dataset.available = "true";
      const primaryLink = split.querySelector<HTMLAnchorElement>("[data-split-primary]");
      if (primaryLink) primaryLink.href = installer.files[0].url;

      const optionsEl = split.querySelector<HTMLElement>(".options");
      if (optionsEl) {
        const optionNodes: HTMLElement[] = activeInstallers.map((item) => {
          const a = document.createElement("a");
          a.href =
            item.platform === "android"
              ? buildChannelHref(downloadPath, activeChannel, bundle!.defaultChannel, "#android")
              : item.files[0].url;
          a.append(cloneIcon(`tpl-platform-${item.platform}`), item.label);
          return a;
        });

        if (!androidInstaller && androidFallbackNightly) {
          const a = document.createElement("a");
          a.href = buildChannelHref(downloadPath, "nightly", bundle!.defaultChannel, "#android");
          a.append(
            cloneIcon("tpl-platform-android"),
            lang === "zh" ? "Android (Nightly)" : "Android (Nightly)",
          );
          optionNodes.push(a);
        }

        const allLink = document.createElement("a");
        allLink.href = dlHref;
        allLink.append(cloneIcon("tpl-icon-download-sm"), allDownloadsLabel);
        optionNodes.push(allLink);

        optionsEl.replaceChildren(...optionNodes);
      }
    }

    suggestPackage();
  }

  const updateButtons = bindChannelSwitches(
    bundle,
    () => activeChannel,
    (next, fromUser) => {
      activeChannel = next;
      renderHome(fromUser);
    },
  );

  renderHome(false);
  phone.addEventListener("change", suggestPackage);
}

function attachFilenameDropdown(menu: HTMLDetailsElement) {
  const filename = menu.querySelector("summary code");
  const options = menu.querySelector<HTMLElement>(".options");
  const platformRow = menu.closest(".platform");
  if (!filename || !options || !platformRow) return;

  const buttons = options.querySelectorAll("button");
  const sources = platformRow.querySelectorAll<HTMLElement>(".sources > div");
  buttons.forEach((button, index) => {
    button.addEventListener("click", () => {
      filename.textContent = button.value;
      buttons.forEach((item, i) => {
        item.setAttribute("aria-pressed", String(i === index));
        if (sources[i]) sources[i].hidden = i !== index;
      });
    });
  });

  menu.addEventListener("toggle", () => {
    if (!menu.open) return;
    const { top, bottom } = menu.getBoundingClientRect();
    const below = window.innerHeight - bottom;
    menu.classList.toggle("opens-above", below < options.offsetHeight + 12 && top > below);
  });
}

export function initDownloadPage() {
  const root = document.querySelector<HTMLElement>("[data-download-page]");
  if (!root) return;
  const bundle = readReleaseBundle();
  if (!bundle) return;

  const lang = root.dataset.lang === "en" ? "en" : "zh";
  const changelogPath = root.dataset.changelogPath || "/changelog/";
  const changelogLabel = root.dataset.changelogLabel || "Changelog";
  const installerWord = root.dataset.installerLabel || "installer";
  const mirrorLabel = root.dataset.mirrorLabel || "CNB mirror";
  const androidHelpHref = root.dataset.androidHelpHref || "/docs/install/#android";
  const androidHelpLabel = root.dataset.androidHelpLabel || "Choosing and installing an APK";
  const noMatchLabel = root.dataset.noMatchLabel || "No matching installers. View release";

  const androidHints: Record<string, string> = {
    "arm64-v8a": root.dataset.hintArm64 || "Most phones and tablets",
    "armeabi-v7a": root.dataset.hintArm32 || "32-bit ARM devices",
    x86_64: root.dataset.hintX86 || "x86_64 emulators",
  };

  const releaseLineEl = root.querySelector<HTMLElement>("[data-release-line]");
  const platformsRowsEl = root.querySelector<HTMLElement>("[data-platform-rows]");
  const emptyPackagesEl = root.querySelector<HTMLElement>("[data-empty-packages]");
  const checksumLinksEl = root.querySelector<HTMLElement>("[data-checksum-links]");
  const previewNoticeEl = root.querySelector<HTMLElement>("[data-preview-notice]");

  let activeChannel = resolveActiveChannel(bundle);

  function recommend() {
    const os = downloadPlatform();
    for (const banner of root!.querySelectorAll<HTMLElement>(".recommendation")) {
      const available = banner.dataset.available !== "false";
      banner.hidden = !available || banner.dataset.platform !== os;
    }
  }

  function buildPlatformRow(item: {
    platform: Platform;
    label: string;
    files: Asset[];
  }): HTMLElement {
    const section = document.createElement("section");
    section.className = "row platform";
    section.id = item.platform;

    const h3 = document.createElement("h3");
    h3.append(cloneIcon(`tpl-dl-platform-${item.platform}`), item.label);
    section.append(h3);

    const filenameDiv = document.createElement("div");
    filenameDiv.className = "filename";
    if (item.files.length > 1) {
      const details = document.createElement("details");
      details.className = "dropdown";
      details.setAttribute("aria-label", `${item.label} ${installerWord}`);

      const summary = document.createElement("summary");
      const summaryCode = document.createElement("code");
      summaryCode.textContent = item.files[0].name;
      summary.append(summaryCode, cloneIcon("tpl-dl-chevron"));

      const options = document.createElement("div");
      options.className = "options";
      item.files.forEach((file, index) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.value = file.name;
        btn.setAttribute("aria-pressed", String(index === 0));
        if (file.abi) {
          const wrap = document.createElement("span");
          const code = document.createElement("code");
          code.textContent = file.abi;
          const small = document.createElement("small");
          small.textContent = androidHints[file.abi] ?? file.abi;
          wrap.append(code, small);
          btn.append(wrap);
        } else {
          const code = document.createElement("code");
          code.textContent = file.name;
          btn.append(code);
        }
        btn.append(cloneIcon("tpl-dl-check"));
        options.append(btn);
      });

      details.append(summary, options);
      filenameDiv.append(details);
    } else {
      const code = document.createElement("code");
      code.textContent = item.files[0].name;
      filenameDiv.append(code);
    }
    section.append(filenameDiv);

    const sourcesDiv = document.createElement("div");
    sourcesDiv.className = "sources";
    item.files.forEach((file, index) => {
      const group = document.createElement("div");
      group.hidden = index !== 0;

      const ghLink = document.createElement("a");
      ghLink.href = file.url;
      ghLink.title = file.name;
      ghLink.append("GitHub ", cloneIcon("tpl-dl-download"));
      group.append(ghLink);

      if (file.mirror) {
        const cnbLink = document.createElement("a");
        cnbLink.href = file.mirror;
        cnbLink.title = file.name;
        cnbLink.append(`${mirrorLabel} `, cloneIcon("tpl-dl-download"));
        group.append(cnbLink);
      }
      sourcesDiv.append(group);
    });
    section.append(sourcesDiv);

    if (item.platform === "android") {
      const help = document.createElement("a");
      help.className = "android-help";
      help.href = androidHelpHref;
      help.append(androidHelpLabel, cloneIcon("tpl-dl-arrow-sm"));
      section.append(help);
    }

    const menu = section.querySelector<HTMLDetailsElement>(".filename .dropdown");
    if (menu) attachFilenameDropdown(menu);
    return section;
  }

  function buildUnavailableProductRow(
    productId: "desktop" | "android",
    label: string,
    altChannel: ChannelKey,
    altRelease: FeedEntry,
  ): HTMLElement {
    const section = document.createElement("section");
    section.className = "row platform unavailable-platform";
    section.id = productId === "android" ? "android" : "desktop";

    const h3 = document.createElement("h3");
    const iconPlatform: Platform = productId === "android" ? "android" : "windows";
    h3.append(cloneIcon(`tpl-dl-platform-${iconPlatform}`), label);

    const filenameDiv = document.createElement("div");
    filenameDiv.className = "filename";
    const note = document.createElement("span");
    note.className = "unavailable-note";
    note.textContent =
      activeChannel === "stable"
        ? lang === "zh"
          ? "暂无正式版"
          : "No stable release yet"
        : lang === "zh"
          ? "暂无预览版"
          : "No nightly release yet";
    filenameDiv.append(note);

    const sourcesDiv = document.createElement("div");
    sourcesDiv.className = "sources";
    const inner = document.createElement("div");
    const switchBtn = document.createElement("button");
    switchBtn.type = "button";
    switchBtn.className = "switch-channel-link";
    const altName = altChannel === "stable" ? "Stable" : "Nightly";
    switchBtn.append(
      lang === "zh"
        ? `切换到 ${altName} (${altRelease.version})`
        : `Switch to ${altName} (${altRelease.version})`,
      cloneIcon("tpl-dl-arrow-sm"),
    );
    switchBtn.addEventListener("click", () => {
      activeChannel = altChannel;
      renderDownloads(true);
    });
    inner.append(switchBtn);
    sourcesDiv.append(inner);

    section.append(h3, filenameDiv, sourcesDiv);
    return section;
  }

  function renderDownloads(fromUser = false) {
    if (fromUser) updateUrlChannelParam(activeChannel, bundle!.defaultChannel);
    syncReleaseStatus(bundle!);
    updateButtons();

    const activeReleases = releasesForChannel(bundle!, activeChannel);
    const activeInstallers = installersForChannel(bundle!, activeChannel);

    if (releaseLineEl) {
      releaseLineEl.replaceChildren(
        ...activeReleases.map((release) => {
          const a = document.createElement("a");
          a.href = `${changelogPath}#${release.anchor}`;
          a.title = `${changelogLabel} · ${release.tag}`;
          const dot = document.createElement("span");
          dot.className = "dot";
          const tag = document.createElement("span");
          tag.className = "tag";
          tag.textContent = release.tag;
          const shortTag = document.createElement("span");
          shortTag.className = "short-tag";
          shortTag.textContent = `${release.version} · ${release.channel}`;
          a.append(dot, release.label, tag, shortTag, cloneIcon("tpl-dl-arrow"));
          return a;
        }),
      );
    }

    for (const os of ["windows", "linux"] as const) {
      const banner = root!.querySelector<HTMLElement>(`.recommendation[data-platform="${os}"]`);
      if (!banner) continue;
      const match = activeInstallers.find((item) => item.platform === os);
      if (!match) {
        banner.dataset.available = "false";
        continue;
      }
      banner.dataset.available = "true";
      const code = banner.querySelector("code");
      const link = banner.querySelector<HTMLAnchorElement>("a.primary");
      if (code) code.textContent = match.files[0].name;
      if (link) link.href = match.files[0].url;
    }
    recommend();

    if (platformsRowsEl) {
      const rows: HTMLElement[] = activeInstallers.map(buildPlatformRow);
      const altChannel: ChannelKey = activeChannel === "stable" ? "nightly" : "stable";
      for (const feed of bundle!.feeds) {
        if (!feed.latest[activeChannel] && feed.latest[altChannel]) {
          rows.push(buildUnavailableProductRow(feed.id, feed.label, altChannel, feed.latest[altChannel]!));
        }
      }
      platformsRowsEl.replaceChildren(...rows);
      if (downloadPlatform() === "android") {
        const androidRow = platformsRowsEl.querySelector("#android");
        if (androidRow) platformsRowsEl.prepend(androidRow);
      }
    }

    if (emptyPackagesEl) {
      const missing = activeReleases.filter((release) => !Object.keys(release.packages).length);
      emptyPackagesEl.replaceChildren(
        ...missing.map((release) => {
          const p = document.createElement("p");
          const a = document.createElement("a");
          a.href = release.url;
          a.textContent = `${release.label} · ${noMatchLabel} ↗`;
          p.append(a);
          return p;
        }),
      );
      emptyPackagesEl.hidden = !missing.length;
    }

    if (checksumLinksEl) {
      const withSums = activeReleases.filter((release) => Boolean(release.checksums));
      checksumLinksEl.replaceChildren(
        ...withSums.map((release) => {
          const a = document.createElement("a");
          a.href = release.checksums!.url;
          a.append(
            cloneIcon("tpl-dl-shield"),
            ` ${release.label} · ${release.checksums!.name} `,
            cloneIcon("tpl-dl-download"),
          );
          return a;
        }),
      );
    }

    if (previewNoticeEl) {
      previewNoticeEl.hidden = !activeReleases.some((release) => release.channel !== "Stable");
    }
  }

  const updateButtons = bindChannelSwitches(
    bundle,
    () => activeChannel,
    (next, fromUser) => {
      activeChannel = next;
      renderDownloads(fromUser);
    },
  );

  renderDownloads(false);
  matchMedia("(max-width: 760px)").addEventListener("change", recommend);
}

function signatureForReleases(entries: FeedEntry[]): string {
  return entries
    .map((entry) => {
      const mirrors = packagesFor(entry)
        .flatMap((group) => group.files)
        .map((file) => (file.mirror ? "1" : "0"))
        .join("");
      return `${entry.anchor}:${entry.mirror ? "1" : "0"}:${mirrors}`;
    })
    .join("|");
}

export function initChangelogPage() {
  const root = document.querySelector<HTMLElement>("[data-changelog-page]");
  if (!root) return;
  const bundle = readReleaseBundle();
  if (!bundle) return;

  syncReleaseStatus(bundle);

  const lang = root.dataset.lang === "en" ? "en" : "zh";
  const releaseNotesLabel = root.dataset.notesLabel || "Release notes";
  const mirrorLabel = root.dataset.mirrorLabel || "CNB mirror";
  const mobileDownloadLabel = root.dataset.mobileDownloadLabel || "Download this release";

  const timelineEl = root.querySelector<HTMLElement>(".timeline");
  const searchInput = root.querySelector<HTMLInputElement>(".log-header input");
  const emptyEl = root.querySelector<HTMLElement>(".no-results");
  const productButtons = root.querySelectorAll<HTMLButtonElement>("[data-product-filter]");
  const channelButtons = root.querySelectorAll<HTMLButtonElement>("[data-channel-filter]");

  const entries = allReleases(bundle);
  const liveSig = signatureForReleases(entries);

  if (timelineEl && entries.length && timelineEl.dataset.signature !== liveSig) {
    timelineEl.dataset.signature = liveSig;
    timelineEl.replaceChildren(
      ...entries.map((release, index) => buildChangelogArticle(release, index === 0)),
    );
  }

  function buildChangelogArticle(release: FeedEntry, openDefault: boolean): HTMLElement {
    const date = release.published.slice(0, 10);
    const dottedDate = date.replaceAll("-", ".");
    const files = packagesFor(release).flatMap(({ platform, label, files: list }) =>
      (platform === "android" ? list : list.slice(0, 1)).map((file) => ({
        platform,
        label: file.abi ?? label,
        file,
      })),
    );
    const keywords =
      release.product === "android" ? "android mobile 安卓 apk" : "windows linux 桌面 服务端";

    const article = document.createElement("article");
    article.id = release.anchor;
    article.dataset.product = release.product;
    article.dataset.channel = release.channelKey;
    article.dataset.search = [
      release.tag,
      release.channel,
      date,
      dottedDate,
      release.label,
      keywords,
    ]
      .join(" ")
      .toLowerCase();

    const meta = document.createElement("div");
    meta.className = "log-meta";
    const time = document.createElement("time");
    time.dateTime = release.published;
    time.textContent = dottedDate;
    const prodLabel = document.createElement("span");
    prodLabel.textContent = release.label;
    meta.append(time, prodLabel);

    const details = document.createElement("details");
    details.open = openDefault;

    const summary = document.createElement("summary");
    const verSpan = document.createElement("span");
    verSpan.className = "log-version";
    verSpan.append(release.version);
    const badge = document.createElement("span");
    badge.dataset.badgeChannel = release.channelKey;
    badge.textContent = release.channel;
    verSpan.append(badge);

    const tagCode = document.createElement("code");
    tagCode.textContent = release.tag;
    summary.append(verSpan, tagCode, cloneIcon("tpl-log-chevron"));

    const content = document.createElement("div");
    content.className = "log-content";

    if (release.notes.length) {
      const ul = document.createElement("ul");
      for (const note of release.notes) {
        const li = document.createElement("li");
        li.textContent =
          note === KNOWN_APK_NOTE_ZH && lang === "en" ? KNOWN_APK_NOTE_EN : note;
        ul.append(li);
      }
      content.append(ul);
    }

    const downloads = document.createElement("div");
    downloads.className = "log-downloads";
    for (const { label, platform, file } of files) {
      const a = document.createElement("a");
      a.href = file.url;
      a.title = file.name;
      a.append(cloneIcon(`tpl-log-platform-${platform}`), `${label} `, cloneIcon("tpl-log-download"));
      downloads.append(a);
    }
    content.append(downloads);

    const links = document.createElement("div");
    links.className = "log-links";
    const notesLink = document.createElement("a");
    notesLink.href = release.url;
    notesLink.append(releaseNotesLabel, cloneIcon("tpl-log-arrow"));
    links.append(notesLink);

    if (release.mirror) {
      const cnbLink = document.createElement("a");
      cnbLink.href = release.mirror;
      cnbLink.append(mirrorLabel, cloneIcon("tpl-log-arrow"));
      links.append(cnbLink);
    }
    content.append(links);

    if (files.length) {
      const mobileFiles = document.createElement("details");
      mobileFiles.className = "mobile-files";
      const mSummary = document.createElement("summary");
      mSummary.append(
        cloneIcon("tpl-log-download"),
        `${mobileDownloadLabel} `,
        cloneIcon("tpl-log-chevron-sm"),
      );
      mobileFiles.append(mSummary);
      for (const { label, file } of files) {
        const a = document.createElement("a");
        a.href = file.url;
        a.append(`${label} `, cloneIcon("tpl-log-download-lg"));
        mobileFiles.append(a);
      }
      content.append(mobileFiles);
    }

    details.append(summary, content);
    article.append(meta, details);
    return article;
  }

  let product = "";
  const urlChannel = new URLSearchParams(location.search).get("channel")?.toLowerCase();
  let channel =
    urlChannel === "stable" || urlChannel === "nightly" ? urlChannel : "";

  function getArticleNodes() {
    return Array.from(root!.querySelectorAll<HTMLElement>("[data-search]"));
  }

  function filterEntries() {
    const terms = searchInput?.value.toLowerCase().trim().split(/\s+/).filter(Boolean) ?? [];
    const articleNodes = getArticleNodes();
    for (const entry of articleNodes) {
      const matchesProduct = product === "" || entry.dataset.product === product;
      const matchesChannel = channel === "" || entry.dataset.channel === channel;
      const matchesSearch = terms.every((term) => entry.dataset.search!.includes(term));
      entry.hidden = !(matchesProduct && matchesChannel && matchesSearch);
    }
    if (emptyEl) emptyEl.hidden = articleNodes.some((entry) => !entry.hidden);
    for (const button of productButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.productFilter === product));
    }
    for (const button of channelButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.channelFilter === channel));
    }
  }

  searchInput?.addEventListener("input", filterEntries);
  for (const button of productButtons) {
    button.addEventListener("click", () => {
      product = button.dataset.productFilter!;
      filterEntries();
    });
  }
  for (const button of channelButtons) {
    button.addEventListener("click", () => {
      channel = button.dataset.channelFilter!;
      updateUrlChannelParam(
        (channel || bundle.defaultChannel) as ChannelKey,
        channel ? ("" as ChannelKey) : bundle.defaultChannel,
      );
      if (!channel) {
        const clean = new URL(location.href);
        clean.searchParams.delete("channel");
        history.replaceState(null, "", clean.pathname + clean.search + clean.hash);
      }
      filterEntries();
    });
  }

  function openTag() {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    const entry = getArticleNodes().find((item) => item.id === id);
    if (entry) {
      if (entry.hidden) {
        product = "";
        channel = "";
        if (searchInput) searchInput.value = "";
        filterEntries();
      }
      const details = entry.querySelector("details");
      if (details) details.open = true;
      entry.scrollIntoView();
    }
  }

  filterEntries();
  window.addEventListener("hashchange", openTag);
  if (location.hash) openTag();
}
