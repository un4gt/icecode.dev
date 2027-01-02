import {
  purgeLocalEdgeCache,
  readStoredBundle,
  resolveTargetProduct,
  verifyWebhookSecret,
  writeStoredBundle,
  type EdgeContext,
} from "../../../src/lib/edge-releases";
import type { ReleaseBundle } from "../../../src/lib/packages";
import { refreshReleaseBundle } from "../../../src/lib/release-sync";

interface WebhookBody {
  product?: string;
  repo?: string;
  source?: string;
  tag?: string;
  bundle?: ReleaseBundle;
}

function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeaders,
    },
  });
}

export async function onRequest(context: EdgeContext): Promise<Response> {
  const { request, env } = context;
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405, { Allow: "POST" });
  }

  if (!env.RELEASE_WEBHOOK_SECRET?.trim()) {
    return jsonResponse({ ok: false, error: "Webhook secret is not configured" }, 503);
  }

  if (!verifyWebhookSecret(request, env.RELEASE_WEBHOOK_SECRET)) {
    return jsonResponse({ ok: false, error: "Unauthorized" }, 401);
  }

  if (!env.RELEASES_KV) {
    return jsonResponse({ ok: false, error: "RELEASES_KV binding is missing" }, 503);
  }

  let body: WebhookBody = {};
  try {
    const text = await request.text();
    if (text.trim()) body = JSON.parse(text) as WebhookBody;
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  let bundle: ReleaseBundle;
  if (env.ALLOW_TEST_BUNDLE === "1" && body.bundle && Array.isArray(body.bundle.feeds)) {
    bundle = body.bundle;
  } else {
    const previous = await readStoredBundle(env);
    const onlyProduct = resolveTargetProduct(body);
    try {
      bundle = await refreshReleaseBundle({ env, previous, onlyProduct });
    } catch (error) {
      return jsonResponse(
        {
          ok: false,
          error: error instanceof Error ? error.message : "Failed to refresh releases",
        },
        502,
      );
    }
  }

  await writeStoredBundle(env, bundle);
  await purgeLocalEdgeCache(new URL(request.url).origin);

  return jsonResponse({
    ok: true,
    source: body.source ?? "manual",
    verified: bundle.verified,
    defaultChannel: bundle.defaultChannel,
    availableChannels: bundle.availableChannels,
    feeds: bundle.feeds.map((feed) => ({
      id: feed.id,
      label: feed.label,
      stable: feed.latest.stable?.tag ?? null,
      nightly: feed.latest.nightly?.tag ?? null,
      mirrorPending: Boolean(feed.mirrorPending),
    })),
  });
}
