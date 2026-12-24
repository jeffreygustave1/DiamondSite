import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("DiamondSite mounts canonical DiamondChat composer without copied controls", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const assistant = await readFile(new URL("../functions/api/assistant.js", import.meta.url), "utf8");
  assert.match(html, /https:\/\/diamondchat\.pages\.dev\/diamond-composer\.js"/);
  assert.match(html, /https:\/\/diamondchat\.pages\.dev\/diamond-composer\.css"/);
  assert.match(html, /https:\/\/diamondchat\.pages\.dev\/diamond-voice-composer\.js"/);
  assert.match(html, /DiamondComposer\.mount/);
  assert.match(html, /id="siteDiamondOptions"/);
  assert.match(html, /isMember:\(\)=>false/);
  assert.doesNotMatch(html, /id="aiModeMenu"|id="composeScreenShare"|id="screenShareMenu"|id="shareBrowserTab"/);
  assert.doesNotMatch(html, /diamond-ai-controls\.js|aiPrompt\.addEventListener\('keydown'/);
  assert.match(html, /onScreenShare:mode=>startBrowserTabShare\(mode==='live'\)/);
  assert.match(html, /onStopScreenShare:/);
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
