import {
  serializeJsonForScript,
  slimReleaseBundle,
  type ReleaseBundle,
} from "./packages";
import {
  refreshReleaseBundle,
  resolveTargetProduct,
  type ReleaseSyncEnv,
} from "./release-sync";
import type { ProductId } from "./site";

export interface EdgeKvNamespace {
  get(key: string, options?: { type?: "text"; cacheTtl?: number }): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface EdgeHtmlElement {
  setInnerContent(content: string, options?: { html?: boolean }): EdgeHtmlElement;
}

export interface EdgeHtmlRewriter {
  on(selector: string, handlers: { element?(element: EdgeHtmlElement): void }): EdgeHtmlRewriter;
  transform(response: Response): Response;
}

export interface EdgeEnv extends ReleaseSyncEnv {
  RELEASES_KV?: EdgeKvNamespace;
  RELEASE_WEBHOOK_SECRET?: string;
  ALLOW_TEST_BUNDLE?: string;
  ASSETS?: { fetch(request: Request): Promise<Response> };
}

export interface EdgeContext {
  request: Request;
  env: EdgeEnv;
  next: () => Promise<Response>;
  waitUntil: (promise: Promise<unknown>) => void;
}

const KV_BUNDLE_KEY = "v1:release-bundle";
const KV_LOCK_KEY = "v1:refresh-lock";
const MIRROR_RETRY_INTERVAL_MS = 30_000;
const STALE_REFRESH_INTERVAL_MS = 15 * 60_000;
const LOCK_WINDOW_MS = 25_000;

export async function readStoredBundle(env: EdgeEnv): Promise<ReleaseBundle | undefined> {
  if (!env.RELEASES_KV) return undefined;
  try {
    const raw = await env.RELEASES_KV.get(KV_BUNDLE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as ReleaseBundle;
    if (Array.isArray(parsed.feeds) && parsed.availableChannels) return parsed;
  } catch (error) {
    console.warn("Failed to parse stored release bundle from KV.", error);
  }
  return undefined;
}

export async function writeStoredBundle(env: EdgeEnv, bundle: ReleaseBundle): Promise<void> {
  if (!env.RELEASES_KV) return;
  await env.RELEASES_KV.put(KV_BUNDLE_KEY, JSON.stringify(bundle));
}

async function acquireLock(env: EdgeEnv): Promise<boolean> {
  if (!env.RELEASES_KV) return false;
  try {
    const current = await env.RELEASES_KV.get(KV_LOCK_KEY);
    if (current) {
      const started = Number(current);
      if (Number.isFinite(started) && Date.now() - started < LOCK_WINDOW_MS) {
        return false;
      }
    }
    await env.RELEASES_KV.put(KV_LOCK_KEY, String(Date.now()), { expirationTtl: 60 });
    return true;
  } catch {
    return true;
  }
}

export async function backgroundRefreshBundle(
  env: EdgeEnv,
  previous?: ReleaseBundle,
  onlyProduct?: ProductId,
): Promise<ReleaseBundle | undefined> {
  if (!env.RELEASES_KV) return undefined;
  if (!(await acquireLock(env))) return previous;
  try {
    const updated = await refreshReleaseBundle({ env, previous, onlyProduct });
    await writeStoredBundle(env, updated);
    return updated;
  } catch (error) {
    console.warn("Background release refresh failed.", error);
    return previous;
  }
}

export function shouldRevalidateBundle(bundle: ReleaseBundle | undefined, now = Date.now()): boolean {
  if (!bundle) return true;
  const elapsed = now - (bundle.checkedAt || 0);
  const mirrorPending = bundle.feeds.some((feed) => feed.mirrorPending);
  if (mirrorPending && elapsed >= MIRROR_RETRY_INTERVAL_MS) return true;
  return elapsed >= STALE_REFRESH_INTERVAL_MS;
}

export function maybeScheduleRevalidation(
  context: Pick<EdgeContext, "env" | "waitUntil">,
  bundle: ReleaseBundle | undefined,
) {
  if (!context.env.RELEASES_KV) return;
  if (shouldRevalidateBundle(bundle)) {
    context.waitUntil(backgroundRefreshBundle(context.env, bundle));
  }
}

export function verifyWebhookSecret(request: Request, secret?: string): boolean {
  const expected = secret?.trim();
  if (!expected) return false;
  const auth = request.headers.get("authorization") ?? "";
  const headerSecret = request.headers.get("x-release-secret") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  const candidate = bearer || headerSecret.trim();
  if (!candidate) return false;

  const encoder = new TextEncoder();
  const a = encoder.encode(candidate);
  const b = encoder.encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function classifyReleaseHtmlRoute(pathname: string): {
  matched: boolean;
  includeHistory: boolean;
} {
  const normalized = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  switch (normalized) {
    case "/":
    case "/en":
    case "/download":
    case "/en/download":
      return { matched: true, includeHistory: false };
    case "/changelog":
    case "/en/changelog":
      return { matched: true, includeHistory: true };
    default:
      return { matched: false, includeHistory: false };
  }
}

export function computeBundleEtag(staticEtag: string | null, bundle: ReleaseBundle): string {
  const base = (staticEtag ?? "static").replace(/^W\//, "").replaceAll('"', "");
  return `W/"${base}-${bundle.verified}-${bundle.checkedAt}"`;
}

export function injectBundleIntoHtml(
  response: Response,
  bundle: ReleaseBundle,
  includeHistory: boolean,
  etag?: string,
): Response {
  const Rewriter = (globalThis as unknown as { HTMLRewriter?: new () => EdgeHtmlRewriter })
    .HTMLRewriter;
  if (!Rewriter) return response;

  const payload = serializeJsonForScript(includeHistory ? bundle : slimReleaseBundle(bundle));
  const transformed = new Rewriter()
    .on("script#ice-release-payload", {
      element(element) {
        element.setInnerContent(payload, { html: true });
      },
    })
    .transform(response);

  const headers = new Headers(transformed.headers);
  headers.delete("Last-Modified");
  headers.set("ETag", etag ?? computeBundleEtag(response.headers.get("ETag"), bundle));
  headers.set("Cache-Control", "public, max-age=0, s-maxage=15, stale-while-revalidate=60");
  return new Response(transformed.body, {
    status: transformed.status,
    statusText: transformed.statusText,
    headers,
  });
}

export async function purgeLocalEdgeCache(origin: string) {
  const cacheStorage = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  if (!cacheStorage) return;
  const paths = [
    "/",
    "/en/",
    "/download/",
    "/en/download/",
    "/changelog/",
    "/en/changelog/",
    "/api/releases.json",
  ];
  await Promise.allSettled(paths.map((path) => cacheStorage.delete(new URL(path, origin).href)));
}

export { resolveTargetProduct };
