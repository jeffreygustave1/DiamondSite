function getSession(request) {
  const raw = request.headers.get("Cookie") || "";
  return raw.match(/(?:^|;\\s*)ds_session=([a-f0-9-]{36})/i)?.[1] || null;
}
export async function onRequestGet({ request, env }) {
  const session = getSession(request);
  if (!session || !env.DB) return Response.json({ memories: [] }, { headers: { "Cache-Control": "no-store" } });
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS diamondsite_memories (session_id TEXT NOT NULL, memory TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(session_id, memory))").run();
    const result = await env.DB.prepare("SELECT memory, created_at FROM diamondsite_memories WHERE session_id = ? ORDER BY created_at DESC LIMIT 50").bind(session).all();
    return Response.json({ memories: result.results || [] }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Memory is temporarily unavailable." }, { status: 503 });
  }
}
export async function onRequestDelete({ request, env }) {
  const session = getSession(request);
  if (!session || !env.DB) return Response.json({ cleared: true }, { headers: { "Cache-Control": "no-store" } });
  try {
    await env.DB.prepare("DELETE FROM diamondsite_memories WHERE session_id = ?").bind(session).run();
    return Response.json({ cleared: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Memory could not be cleared." }, { status: 503 });
  }
}
