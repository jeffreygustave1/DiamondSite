function sameSecret(a,b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export async function onRequestPost({ request, env }) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
  const origin = request.headers.get("Origin");
  if (!origin || origin !== new URL(request.url).origin) return json({ error: "Request origin could not be verified." }, 403);
  const expected = env.CRAWLER_TRIGGER_TOKEN;
  const provided = request.headers.get("Authorization") || "";
  if (!expected || !sameSecret(provided, "Bearer " + expected)) return json({ error: "Invalid trigger key." }, 401);
  if (!env.CRAWLER || typeof env.CRAWLER.fetch !== "function") return json({ error: "Crawler service is not connected to this preview." }, 503);
  try {
    const upstream = await env.CRAWLER.fetch("https://diamondsite-crawler-internal/run", {
      method: "POST",
      headers: { "Authorization": "Bearer " + expected }
    });
    const data = await upstream.json();
    return json(data, upstream.status);
  } catch {
    return json({ error: "Crawler trigger failed. Please try again." }, 503);
  }
}
