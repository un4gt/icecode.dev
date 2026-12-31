import { readFileSync } from "node:fs";
import type { ReleaseData } from "./packages";

const data: ReleaseData = JSON.parse(readFileSync(".cache/releases.json", "utf8"));
export const releases = data.releases;
export const latest = releases[0];
export const snapshotDate = data.offline ? data.verified.slice(0, 10) : "";
