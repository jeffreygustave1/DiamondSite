import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("DiamondSite loads the shared DIAMOND composer with exactly two screen choices", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const assistant = await readFile(new URL("../functions/api/assistant.js", import.meta.url), "utf8");
  assert.match(html, /https:\/\/diamondchat\.pages\.dev\/diamond-ai-controls\.js/);
  const menu = html.match(/<div class="screen-share-menu" id="screenShareMenu" role="menu" hidden>([\s\S]*?)<\/div>/);
  assert.ok(menu);
  assert.equal([...menu[1].matchAll(/<button\b/g)].length, 2);
  assert.match(html, /id="shareBrowserTab"/);
  assert.match(html, /id="allowWebsiteVision"/);
  assert.match(html, /displaySurface:'browser'/);
  assert.match(html, /surfaceSwitching:'exclude'/);
  assert.match(html, /async function startBrowserTabShare\(live\)/);
  assert.match(html, /liveObservationRun\+\+/);
  assert.match(html, /liveObservationTimer=setInterval\(observeLiveScreen,10000\)/);
  assert.match(html, /LIVE SCREEN FEED: The member explicitly enabled live viewing of this browser tab/);
  assert.doesNotMatch(html, /html2canvas/);
  // Anonymous sessions now intentionally carry only current-page history.
  assert.match(assistant, /history,\s*memory:\s*\[\]/);
  assert.doesNotMatch(assistant, /sharedMemories|env\.DB/);
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/.test(match[1]) || /application\/ld\+json/i.test(match[1])) continue;
    new vm.Script(match[2], { filename: "DiamondSite inline script" });
  }
});
