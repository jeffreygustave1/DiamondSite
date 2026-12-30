const MAX_MESSAGE = 20000;
const MAX_HISTORY = 8;
const MAX_SCREEN_IMAGE = 14000000;
const MAX_IMAGES = 4;

export async function onRequestPost({ request, env }) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { ...headers, ...extra } });
  const origin = request.headers.get("Origin");
  if (!origin || origin !== new URL(request.url).origin) return json({ error: "Request origin could not be verified." }, 403);
  /* Billing safety kill switch (FREE ONLY): set DIAMOND_ASSISTANT_ENABLED=false
     in Pages env vars to stop all guest assistant model calls instantly. */
  if (String(env.DIAMOND_ASSISTANT_ENABLED || "").toLowerCase() === "false") return json({ error: "DIAMOND assistant is temporarily switched off.", errorCode: "ASSISTANT_DISABLED" }, 503);
  if (!env.ASSISTANT || typeof env.ASSISTANT.fetch !== "function") return json({ error: "DIAMOND is not connected to this environment yet." }, 503);

  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid request body." }, 400); }
  const message = String(body?.message || "").trim();
  if (!message) return json({ error: "Write a message first." }, 400);
  if (message.length > MAX_MESSAGE) return json({ error: "Keep your message under 20,000 characters." }, 413);
  // The Site adapter is guest-only; do not transfer privileged capture data
  // to Core or infer a DiamondChat member from a Site profile/client flag.
  if(body?.screenShareActive===true||body?.screenshotAttached===true||body?.pageContextActive===true||body?.screenImage||Array.isArray(body?.images)&&body.images.length||body?.attachmentText||body?.delivery==="voice")return json({error:"Open DiamondChat and sign in for attachments, voice and live screen tools. Ordinary questions and coding explanations are available here.",errorCode:"MEMBER_REQUIRED"},401);
  const requestedMode = String(body?.mode || "auto").toLowerCase();
  const supportedMode = ["auto", "fast", "think", "intelligent", "creative", "precise"].includes(requestedMode) ? requestedMode : "auto";
  // This public adapter only has an anonymous ds_session identifier, never a verified
  // DIAMOND member session. Do not trust a client-provided plan, member or entitlement.
  // Authenticated DiamondChat uses its private ASSISTANT binding, not this guest gateway.
  const mode = "auto";
  const modeRestricted = supportedMode !== "auto";
  // Infer only from the existing Site research wrapper and actual source section;
  // never forward a client-supplied requestClass, membership or entitlement.
  const requestClass = message.startsWith("Research this query and give a direct, useful answer.") && /SEARCH RESULT SOURCES \(snippets only unless read\):\s*\[1\]/.test(message) && message.includes("SOURCE QUALITY SUMMARY:") && message.includes("SOURCE RELATIONSHIP NOTES:") ? "site-grounded-search" : undefined;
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
  // Live page context is an explicitly enabled text-only reference, not pixel sharing.
  const pageContextActive = body?.pageContextActive === true;
  const pageContext = pageContextActive && typeof body?.pageContext === "string" ? body.pageContext.trim().slice(0,1800) : "";
  const history = (Array.isArray(body?.history) ? body.history.slice(-MAX_HISTORY) : [])
    .filter(item => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
    .map(item => ({ role: item.role, content: item.content.trim().slice(0, MAX_MESSAGE) }))
    .filter(item => item.content);


  // Guest requests carry only explicit in-page chat context. Ignore legacy anonymous cookie and memory fields.
  if (/^(?:please\s+)?(?:remember|save|keep in mind|don't forget|do not forget)(?:\s+that)?[,: ]+/i.test(message)) return json({answer:"I can keep track of that during this open chat, but guest conversations and memories are not saved. Sign in to DiamondChat to save memories.",mode,modeRestricted,workspace:"guest",memorySaved:false});

  try {
    const upstream = await env.ASSISTANT.fetch("https://diamond-core-internal/ask", {
      method: "POST",
      headers: { "content-type": "application/json", "x-diamond-host-context": "diamondsite" },
      body: JSON.stringify({ message, mode, sitePageContext: pageContextActive ? {active:true,text:pageContext} : undefined, requestClass, history, memory: [], images, screenImage, screenShareActive: screenShareActive && Boolean(screenImage || images.length), screenshotAttached: screenshotAttached && Boolean(screenImage || images.length), screenContext: screenShareActive || screenshotAttached ? screenContext : "SCREEN ACCESS OFF: The member has not enabled screen sharing or attached a screenshot. You cannot see their screen. Never claim that you can." })
    });
    const data = await upstream.json().catch(() => ({}));
    if (upstream.ok && String(data?.answer || "").trim()) {
      return json({ answer: String(data.answer).trim(), mode, modeRestricted, workspace: "guest", engine: data.engine || "diamond-core", engineVersion: data.version || "unavailable", requestId: data.requestId || null, memorySaved: false });
    }
    /* Never dead-end on quota: when Diamond Core is at its usage limit
       (429 MODEL_QUOTA) or unavailable, rotate through free Workers AI
       models on this project's own AI binding (free allocation only,
       small models first, capped tokens). */
    if (String(env.DIAMOND_FREE_FALLBACK_ENABLED || "").toLowerCase() !== "false" && env.AI && typeof env.AI.run === "function") {
      const models = ["@cf/ibm-granite/granite-4.0-h-micro", "@cf/meta/llama-3.1-8b-instruct-fast", "@cf/qwen/qwen3-30b-a3b-fp8", "@cf/google/gemma-4-26b-a4b-it"];
      const messages = [
        { role: "system", content: "You are DIAMOND AI inside DiamondSite, a warm, smart assistant. Answer helpfully and concisely in the member's language (English, Haitian Creole, or Spanish)." },
        ...history.slice(-6),
        { role: "user", content: message.slice(0, 6000) },
      ];
      for (const model of models) {
        try {
          const out = await env.AI.run(model, { messages, max_tokens: 512 });
          const text = String(out?.response || out?.result?.response || "").trim();
          if (text) return json({ answer: text, mode, modeRestricted, workspace: "guest", engine: "diamondsite-free-fallback", engineVersion: model, requestId: data?.requestId || null, memorySaved: false });
        } catch (error) {
          /* Quota/neuron exhaustion is account-wide: rotating through more
             models only burns requests. Stop and use search fallback. */
          if (/quota|neuron|429|rate.?limit|too many requests|usage limit/i.test(String(error?.message || error))) break;
        }
      }
    }
    /* Last resort, still never a dead end: if every free model is at
       quota, answer from DiamondSite's own search index with sources. */
    try {
      const origin = new URL(request.url).origin;
      const sr = await fetch(origin + "/api/search?q=" + encodeURIComponent(message.slice(0, 300)) + "&kind=web", { headers: { Accept: "application/json" } });
      const sd = await sr.json().catch(() => ({}));
      const items = (sd.results || []).filter(x => x && x.title).slice(0, 5);
      if (items.length) {
        const lines = items.map((x, i) => (i + 1) + ". " + x.title + (x.snippet ? " — " + String(x.snippet).slice(0, 220) : "") + (x.url ? "\n" + x.url : ""));
        return json({ answer: "Here is what I found for you inside DiamondSite:\n\n" + lines.join("\n\n") + "\n\nAsk me to go deeper on any of these.", mode, modeRestricted, workspace: "guest", engine: "diamondsite-search-fallback", engineVersion: "search", requestId: data?.requestId || null, memorySaved: false });
      }
    } catch { /* fall through */ }
    if (!upstream.ok) return json({ error: data?.error || "DIAMOND is temporarily unavailable.", errorCode: data?.errorCode || "MODEL_UNAVAILABLE", requestId: data?.requestId || null }, upstream.status);
    return json({ error: "DIAMOND returned an empty response." }, 502);
  } catch {
    return json({ error: "DIAMOND is temporarily unavailable. Please try again shortly." }, 503);
  }
}
