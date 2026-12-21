const MAX_MESSAGE = 4000;
const MAX_HISTORY = 8;
const MAX_SCREEN_IMAGE = 4000000;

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
  const requestedMode = String(body?.mode || "auto").toLowerCase();
  const mode = ["auto","fast","think","intelligent","creative","precise"].includes(requestedMode) ? requestedMode : "auto";
  const modeGuidance = {
    auto: "RESPONSE MODE: AUTO. Adapt to the request. Give a quick direct answer for simple questions; use careful, structured analysis for complex, technical, or multi-part tasks; be creative only when the task calls for it.",
    fast: "RESPONSE MODE: FAST. Prioritize speed and a concise, useful answer. Lead with the result, avoid unnecessary background, and expand only when needed for correctness or safety.",
    think: "RESPONSE MODE: THINKING. Take extra care with multi-step reasoning, check assumptions and edge cases before answering, and provide a clear conclusion with a brief explanation. Do not reveal private chain-of-thought; summarize only the useful reasoning.",
    intelligent: "RESPONSE MODE: INTELLIGENT. Aim for the strongest well-rounded answer. Analyze the request carefully, connect relevant details, consider alternatives and tradeoffs, and organize complex answers clearly without padding.",
    creative: "RESPONSE MODE: CREATIVE. Explore original ideas, useful alternatives, and engaging approaches while keeping factual claims accurate and clearly distinguished from invention.",
    precise: "RESPONSE MODE: PRECISE. Be exact, direct, and evidence-conscious. Separate known facts from uncertainty, avoid speculation, and use specific steps or definitions where helpful."
  };
  const guidedMessage = modeGuidance[mode] + "\\n\\nMember request:\\n" + message;
\
Member request:\
" + message;
  if (!message) return json({ error: "Write a message first." }, 400);
  if (message.length > MAX_MESSAGE) return json({ error: "Keep your message under 4,000 characters." }, 413);
  const screenShareActive = body?.screenShareActive === true;
  const screenshotAttached = body?.screenshotAttached === true;
  const screenImage = (screenShareActive || screenshotAttached) && typeof body?.screenImage === "string" ? body.screenImage : "";
  if ((screenShareActive || screenshotAttached) && !screenImage) return json({ error: "Screen sharing is on, but DIAMOND did not receive a screenshot. Restart screen sharing and try again." }, 422);
  if (screenImage.length > MAX_SCREEN_IMAGE) return json({ error: "The shared screen image is too large. Restart screen sharing and try again." }, 413);
  if (screenImage && !/^data:image\/(?:jpeg|png|webp);base64,/i.test(screenImage)) return json({ error: "The shared screen image format is not supported. Restart screen sharing and try again." }, 422);
  const screenContext = typeof body?.screenContext === "string" ? body.screenContext.slice(0, 1800) : "";
  const history = (Array.isArray(body?.history) ? body.history.slice(-MAX_HISTORY) : [])
    .filter(item => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
    .map(item => ({ role: item.role, content: item.content.trim().slice(0, MAX_MESSAGE) }))
    .filter(item => item.content);

  if (!screenImage && /^(?:can you|do you|are you able to).{0,40}(?:see|view|watch|look at).{0,40}(?:my )?(?:screen|display|desktop)\??$/i.test(message)) return json({ answer: "No. Screen sharing is off, so I cannot see your screen. Turn on the screen-share control and approve the browser permission if you want me to view it." });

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

  try {
    const upstream = await env.ASSISTANT.fetch("https://diamondchat-internal/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: guidedMessage, mode, history, memory: memories, screenImage, screenShareActive: screenShareActive && Boolean(screenImage), screenshotAttached: screenshotAttached && Boolean(screenImage), screenContext: screenShareActive || screenshotAttached ? screenContext : "SCREEN ACCESS OFF: The member has not enabled screen sharing or attached a screenshot. You cannot see their screen. Never claim that you can." })
    });
    const data = await upstream.json();
    if (!upstream.ok) return json({ error: data?.error || "DIAMOND is temporarily unavailable." }, upstream.status);
    const answer = String(data?.answer || "").trim();
    if (!answer) return json({ error: "DIAMOND returned an empty response." }, 502);
    return json({ answer, memorySaved: /^remember(?: that| this)?[:\s]+/i.test(message) }, 200, {
      "set-cookie": "ds_session=" + sessionId + "; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax"
    });
  } catch {
    return json({ error: "DIAMOND is temporarily unavailable. Please try again shortly." }, 503);
  }
}
