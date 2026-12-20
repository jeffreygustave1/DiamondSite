const MAX_MESSAGE = 4000;
const MAX_HISTORY = 8;

export async function onRequestPost({ request, env }) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
  const origin = request.headers.get("Origin");
  if (!origin || origin !== new URL(request.url).origin) return json({ error: "Request origin could not be verified." }, 403);
  if (!env.ASSISTANT || typeof env.ASSISTANT.fetch !== "function") return json({ error: "DiamondChat AI is not connected to this preview yet." }, 503);

  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid request body." }, 400); }
  const message = String(body?.message || "").trim();
  if (!message) return json({ error: "Write a message first." }, 400);
  if (message.length > MAX_MESSAGE) return json({ error: "Keep your message under 4,000 characters." }, 413);
  const screenImage = typeof body?.screenImage === "string" && body.screenImage.length <= 3000000 ? body.screenImage : "";
  const history = (Array.isArray(body?.history) ? body.history.slice(-MAX_HISTORY) : [])
    .filter(item => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
    .map(item => ({ role: item.role, content: item.content.trim().slice(0, MAX_MESSAGE) }))
    .filter(item => item.content);

  try {
    const upstream = await env.ASSISTANT.fetch("https://diamondchat-internal/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message, history, screenImage })
    });
    const data = await upstream.json();
    if (!upstream.ok) return json({ error: data?.error || "DiamondChat is temporarily unavailable." }, upstream.status);
    const answer = String(data?.answer || "").trim();
    if (!answer) return json({ error: "DiamondChat returned an empty response." }, 502);
    return json({ answer });
  } catch {
    return json({ error: "DiamondChat is temporarily unavailable. Please try again shortly." }, 503);
  }
}
