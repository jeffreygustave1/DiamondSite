"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const p = require("./browser-policy.cjs");
test("HTTP(S) navigation is direct and strict",()=>{
  for(const bad of ["file:///secret","javascript:alert(1)","data:text/html,hi","https://a:b@x.test","https://x.test\\foo","https://","https://x.test/\n","custom://a"]) assert.equal(p.safeURL(bad),null);
  assert.equal(p.addressTarget("example.com/path"),"https://example.com/path");
  assert.equal(p.addressTarget("https://example.com/a"),"https://example.com/a");
  assert.equal(p.addressTarget("http://localhost:1234"),"http://localhost:1234/");
  assert.equal(p.addressTarget("hello world"),null);
  assert.equal(p.addressTarget("file:///etc/passwd"),null);
});
test("private profiles unique and nonpersistent; regular shares one partition",()=>{
  const regular=p.isolatedPartition(false), a=p.isolatedPartition(true), b=p.isolatedPartition(true);
  assert.ok(regular.startsWith("persist:"));
  assert.equal(p.isolatedPartition(false),regular);
  assert.notEqual(a,b);
  assert.ok(!a.startsWith("persist:"));
  assert.ok(!b.startsWith("persist:"));
});
test("remote contents have no privileged preload or Node",()=>{
 const prefs=p.guestPreferences("session");
 assert.equal(prefs.sandbox,true);
 assert.equal(prefs.contextIsolation,true);
 assert.equal(prefs.nodeIntegration,false);
 assert.equal(prefs.nodeIntegrationInSubFrames,false);
 assert.equal(prefs.nodeIntegrationInWorker,false);
 assert.equal(prefs.webSecurity,true);
 assert.equal(prefs.allowRunningInsecureContent,false);
 assert.equal(prefs.webviewTag,false);
 assert.equal(prefs.preload,undefined);
});
test("pilot does not claim default-browser registration",()=>{
 assert.match(p.defaultSettingsGuide("win32",false),/not installed or registered/);
 assert.match(p.defaultSettingsGuide("win32",true),/Settings > Apps > Default apps/);
});
