import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("DiamondSite mounts canonical DiamondChat composer without copied controls", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const assistant = await readFile(new URL("../functions/api/assistant.js", import.meta.url), "utf8");
  assert.match(html, /https:\/\/diamondchat\.pages\.dev\/diamond\-shared\-presentation\-v1\-d35f8d586ecf03feb5d5\-diamond-composer\.js"/);
  assert.match(html, /https:\/\/diamondchat\.pages\.dev\/diamond\-shared\-presentation\-v1\-d35f8d586ecf03feb5d5\-diamond-composer\.css"/);
  assert.match(html, /https:\/\/diamondchat\.pages\.dev\/diamond\-shared\-presentation\-v1\-d35f8d586ecf03feb5d5\-diamond-voice-composer\.js"/);
  assert.match(html, /DiamondComposer\.mount/);
  assert.match(html, /https:\/\/diamondchat\.pages\.dev\/diamond\-shared\-presentation\-v1\-d35f8d586ecf03feb5d5\-diamond-message-renderer\.js/);
  assert.match(html, /DiamondMessageRenderer\.render\(node,text\)/);
  assert.match(html, /id="siteDiamondOptions"/);
  assert.match(html, /isMember:\(\)=>window\.DiamondSiteChatAccount\?\.isConnected\(\)===true/);
  assert.doesNotMatch(html, /id="aiModeMenu"|id="composeScreenShare"|id="screenShareMenu"|id="shareBrowserTab"/);
  assert.doesNotMatch(html, /diamond-ai-controls\.js|aiPrompt\.addEventListener\('keydown'/);
  // The current guest/shared text embed deliberately does not expose live screen.
  assert.match(html, /onScreenShare:\(\)=>\{aiStatus.textContent='Open DiamondChat and sign in for live screen tools\.'/);
  assert.doesNotMatch(html, /onScreenShare:mode=>mode==='live'\?startSiteLiveContext\(\):startBrowserTabShare\(\)/);
  assert.match(html, /onStopScreenShare:/);
  assert.match(html, /monitorTypeSurfaces:'include'/);
  assert.match(html, /setCaptureHandleConfig/);
  assert.match(html, /getDisplayMedia\(options\)/);
  assert.match(html, /surfaceSwitching:'exclude'/);
  assert.match(html, /async function startBrowserTabShare\(\)/);
  assert.match(html, /allowVoice:false,allowScreen:false,allowLive:false,liveContext:false/);
  assert.match(html, /if\(connectedChat\)await connectedChat\.ready\(\)/);
  assert.match(html, /connectedChat\?\.requiresReconnect\(\)/);
  assert.match(html, /return connectedChat\.ask\(message,/);
  assert.match(html, /function startSiteLiveContext\(\)/);
  assert.doesNotMatch(html, /observeLiveScreen|liveObservationTimer|LIVE SCREEN FEED/);
  assert.doesNotMatch(html, /html2canvas/);
  // Anonymous sessions now intentionally carry only current-page history.
  assert.match(assistant, /history,\s*memory:\s*\[\]/);
  assert.doesNotMatch(assistant, /sharedMemories|env\.DB/);
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/.test(match[1]) || /application\/ld\+json/i.test(match[1])) continue;
    new vm.Script(match[2], { filename: "DiamondSite inline script" });
  }
});
