import {
  maybeScheduleRevalidation,
  readStoredBundle,
  writeStoredBundle,
  type EdgeContext,
} from "../../src/lib/edge-releases";
import { slimReleaseBundle } from "../../src/lib/packages";
import { refreshReleaseBundle } from "../../src/lib/release-sync";

export async function onRequest(context: EdgeContext): Promise<Response> {
  const { request, env } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: {
        Allow: "GET, HEAD",
        "Content-Type": "application/json; charset=utf-8",
      },
    });
  }

  const url = new URL(request.url);
  const slim = url.searchParams.get("view") === "slim";
  let bundle = await readStoredBundle(env);

  if (bundle) {
    maybeScheduleRevalidation(context, bundle);
  } else {
    try {
      bundle = await refreshReleaseBundle({ env });
      if (env.RELEASES_KV) {
        context.waitUntil(writeStoredBundle(env, bundle));
      }
    } catch {
      return new Response(JSON.stringify({ ok: false, error: "Release feed unavailable" }), {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
          "Content-Type": "application/json; charset=utf-8",
        },
      });
    }
  }

  const payload = slim ? slimReleaseBundle(bundle) : bundle;
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      "Cache-Control": "public, max-age=15, stale-while-revalidate=120",
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}
