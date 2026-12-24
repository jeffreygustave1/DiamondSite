const MAX_MESSAGE = 20000;
const MAX_HISTORY = 8;
const MAX_SCREEN_IMAGE = 14000000;
const MAX_IMAGES = 4;

function sessionFrom(request) {
  const raw = request.headers.get("Cookie") || "";
  const found = raw.match(/(?:^|;\s*)ds_session=([a-f0-9-]{36})/i);
  return found?.[1] || crypto.randomUUID();
}

export async function onRequestPost({ request, env }) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { ...headers, ...extra } });
  const origin = request.headers.get("Origin");
  if (!origin || origin !== new URL(request.url).origin) return json({ error: "Request origin could not be verified." }, 403);
  if (!env.ASSISTANT || typeof env.ASSISTANT.fetch !== "function") return json({ error: "DIAMOND is not connected to this environment yet." }, 503);

  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid request body." }, 400); }
  const message = String(body?.message || "").trim();
  if (!message) return json({ error: "Write a message first." }, 400);
  if (message.length > MAX_MESSAGE) return json({ error: "Keep your message under 20,000 characters." }, 413);
  const requestedMode = String(body?.mode || "auto").toLowerCase();
  const supportedMode = ["auto", "fast", "think", "intelligent", "creative", "precise"].includes(requestedMode) ? requestedMode : "auto";
  // This public adapter only has an anonymous ds_session identifier, never a verified
  // DIAMOND member session. Do not trust a client-provided plan, member or entitlement.
  // Authenticated DiamondChat uses its private ASSISTANT binding, not this guest gateway.
  const mode = "auto";
  const modeRestricted = supportedMode !== "auto";
  const screenShareActive = body?.screenShareActive === true;
  const screenshotAttached = body?.screenshotAttached === true;
  const screenImage = (screenShareActive || screenshotAttached) && typeof body?.screenImage === "string" ? body.screenImage : "";
  const images = Array.isArray(body?.images) ? body.images : [];
  if (images.length > MAX_IMAGES) return json({ error: "Choose up to four images per message." }, 413);
  const imageList = screenImage && !images.includes(screenImage) ? [screenImage, ...images] : images;
  if (imageList.length > MAX_IMAGES) return json({ error: "Choose up to four images per message." }, 413);
  const totalImageChars = imageList.reduce((sum, image) => sum + (typeof image === "string" ? image.length : 0), 0);
  if ((screenShareActive || screenshotAttached) && !screenImage && images.length === 0) return json({ error: "Screen sharing is on, but DIAMOND did not receive an image. Restart screen sharing and try again." }, 422);
  if (totalImageChars > MAX_SCREEN_IMAGE) return json({ error: "The selected images are too large. Choose fewer or smaller images." }, 413);
  if (imageList.some(image => typeof image !== "string" || !/^data:image\/(?:jpeg|png|webp);base64,/i.test(image))) return json({ error: "An image format is not supported. Use JPEG, PNG, or WebP." }, 422);
  const screenContext = typeof body?.screenContext === "string" ? body.screenContext.slice(0, 1800) : "";
  const history = (Array.isArray(body?.history) ? body.history.slice(-MAX_HISTORY) : [])
    .filter(item => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
    .map(item => ({ role: item.role, content: item.content.trim().slice(0, MAX_MESSAGE) }))
    .filter(item => item.content);

  if (!screenImage && /^(?:can you|do you|are you able to).{0,40}(?:see|view|watch|look at).{0,40}(?:my )?(?:screen|display|desktop)\??$/i.test(message)) return json({ answer: "No. Screen sharing is off, so I cannot see your screen. Turn on the screen-share control and approve the browser permission if you want me to view it.", mode, modeRestricted, workspace: "guest" });

  const sessionId = sessionFrom(request);
  let memories = [];
  if (env.DB) {
    try {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS diamondsite_memories (session_id TEXT NOT NULL, memory TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(session_id, memory))").run();
      const remember = message.match(/^remember(?: that| this)?[:\s]+(.{3,500})$/i);
      if (remember) await env.DB.prepare("INSERT OR IGNORE INTO diamondsite_memories (session_id, memory) VALUES (?, ?)").bind(sessionId, remember[1].trim()).run();
      const saved = await env.DB.prepare("SELECT memory FROM diamondsite_memories WHERE session_id = ? ORDER BY created_at DESC LIMIT 12").bind(sessionId).all();
      memories = (saved.results || []).map(row => String(row.memory).slice(0, 500));
    } catch {}
  }
  const sharedMemories = (Array.isArray(body?.memory) ? body.memory : [])
    .filter(memory => typeof memory === "string")
    .slice(0, 12)
    .map(memory => memory.slice(0, 500));
  memories = [...new Set([...memories, ...sharedMemories])].slice(0, 12);

  try {
    const upstream = await env.ASSISTANT.fetch("https://diamondchat-internal/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message, mode, history, memory: memories, images, screenImage, screenShareActive: screenShareActive && Boolean(screenImage || images.length), screenshotAttached: screenshotAttached && Boolean(screenImage || images.length), screenContext: screenShareActive || screenshotAttached ? screenContext : "SCREEN ACCESS OFF: The member has not enabled screen sharing or attached a screenshot. You cannot see their screen. Never claim that you can." })
    });
    const data = await upstream.json();
    if (!upstream.ok) return json({ error: data?.error || "DIAMOND is temporarily unavailable." }, upstream.status);
    const answer = String(data?.answer || "").trim();
    if (!answer) return json({ error: "DIAMOND returned an empty response." }, 502);
    return json({ answer, mode, modeRestricted, workspace: "guest", engine: data.engine || "diamond-core", engineVersion: data.version || "unavailable", requestId: data.requestId || null, memorySaved: /^remember(?: that| this)?[:\s]+/i.test(message) }, 200, {
      "set-cookie": "ds_session=" + sessionId + "; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax"
    });
  } catch {
    return json({ error: "DIAMOND is temporarily unavailable. Please try again shortly." }, 503);
  }
}
