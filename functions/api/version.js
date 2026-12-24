const RELEASE = "2026.12.24.1";
const SITE = "DiamondSite";
const INTEGRATION = "shared-engine";

export async function onRequestGet({ env }) {
  let sharedRelease = RELEASE;
  try {
    if (env?.ASSISTANT?.fetch) {
      const health = await env.ASSISTANT.fetch("https://diamond-core-internal/health");
      if (health.ok) {
        const data = await health.json();
        if (typeof data?.version === "string") sharedRelease = data.version;
      }
    }
  } catch {}

  return Response.json({
    site: SITE,
    siteRelease: RELEASE,
    sharedDiamondChatRelease: sharedRelease,
    assistantIntegration: INTEGRATION,
    canonicalDiamondChatLogo: "https://diamondchat.pages.dev/api/brand-logo",
    versionEndpoint: "/api/version"
  }, {
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "CDN-Cache-Control": "no-store",
      "Cloudflare-CDN-Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}
