export function desktopPlatform() {
  if (
    matchMedia("(max-width: 760px)").matches ||
    /Android|Mobile|iPad|CrOS|ARM|aarch64|i[3-6]86|WOW32/i.test(navigator.userAgent)
  ) {
    return;
  }
  if (/Windows/.test(navigator.userAgent)) return "windows";
  if (/Linux/.test(navigator.userAgent)) return "linux";
}
