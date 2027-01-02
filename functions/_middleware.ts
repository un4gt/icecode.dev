import {
  classifyReleaseHtmlRoute,
  computeBundleEtag,
  injectBundleIntoHtml,
  maybeScheduleRevalidation,
  readStoredBundle,
  type EdgeContext,
} from "../src/lib/edge-releases";

export async function onRequest(context: EdgeContext): Promise<Response> {
  const { request, env } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return context.next();
  }

  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/")) {
    return context.next();
  }

  const route = classifyReleaseHtmlRoute(url.pathname);
  if (!route.matched || !env.RELEASES_KV) {
    return context.next();
  }

  // Strip conditional headers when reading the underlying static HTML asset so
  // env.ASSETS never returns a stale 304 for an unchanged static shell when KV data changed.
  const unconditionalHeaders = new Headers(request.headers);
  unconditionalHeaders.delete("if-none-match");
  unconditionalHeaders.delete("if-modified-since");
  const assetRequest = new Request(request.url, {
    method: request.method,
    headers: unconditionalHeaders,
  });

  const fetchStatic = env.ASSETS ? env.ASSETS.fetch(assetRequest) : context.next();
  const [upstream, bundle] = await Promise.all([fetchStatic, readStoredBundle(env)]);
  maybeScheduleRevalidation(context, bundle);

  const contentType = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok || !contentType.includes("text/html") || !bundle) {
    return upstream;
  }

  const etag = computeBundleEtag(upstream.headers.get("ETag"), bundle);
  const ifNoneMatch = request.headers.get("if-none-match");
  if (ifNoneMatch && ifNoneMatch === etag) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=60",
      },
    });
  }

  return injectBundleIntoHtml(upstream, bundle, route.includeHistory, etag);
}
