/* Explicit, one-shot spoken search. Browser speech service only; no recording
   or storage by DiamondSite, and no automatic navigation or background listen. */
(()=>{
"use strict";
const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
const buttons=[...document.querySelectorAll("[data-diamond-voice-target]")];
if(!buttons.length)return;
let active=null;
function statusFor(button){return document.getElementById(button.dataset.diamondVoiceStatus)}
function say(button,message){const el=statusFor(button);if(el){el.hidden=false;el.textContent=message}}
function renderButton(button,listening=false){button.setAttribute("aria-pressed",String(listening));button.setAttribute("aria-label",listening?"Stop voice search":"Start voice search");button.title=listening?"Stop and review spoken query":"Speak a search query";button.classList.toggle("voice-listening",listening)}
function finish(session,{restore=false,message=""}={}){if(active!==session)return;active=null;if(restore)session.input.value=session.original;renderButton(session.button);const cancel=document.getElementById(session.button.dataset.diamondVoiceCancel);if(cancel)cancel.hidden=true;if(message)say(session.button,message)}
function cancel(message="Voice search canceled."){const session=active;if(!session)return;finish(session,{restore:true,message});try{session.recognition.abort()}catch{}}
function start(button){
 const input=document.getElementById(button.dataset.diamondVoiceTarget);
 if(!input)return;
 if(!Recognition){say(button,"Voice search is not available in this browser. Type your query or use your device’s dictation keyboard.");return}
 if(active?.button===button){try{say(button,"Finishing transcription…");active.recognition.stop()}catch{finish(active,{message:"Review your query before searching."})}return}
 if(active)cancel();let recognition;
 try{recognition=new Recognition()}catch{say(button,"Voice search is unavailable. Type your query instead.");return}
 const session={button,input,recognition,original:input.value,final:"",interim:""};active=session;renderButton(button,true);
 const cancelButton=document.getElementById(button.dataset.diamondVoiceCancel);if(cancelButton)cancelButton.hidden=false;
 recognition.lang=navigator.language||"en-US";recognition.continuous=false;recognition.interimResults=true;
 recognition.onstart=()=>{if(active===session)say(button,"Listening… Your browser may process speech with its voice service. Stop or cancel anytime.")};
 recognition.onresult=event=>{if(active!==session)return;let final="",interim="";for(let i=0;i<event.results.length;i++){const value=event.results[i][0]?.transcript||"";if(event.results[i].isFinal)final+=value+" ";else interim+=value+" "}session.final=final.trim();session.interim=interim.trim();const text=[session.final,session.interim].filter(Boolean).join(" ");if(text){input.value=text.slice(0,input.maxLength>0?input.maxLength:2000);input.dispatchEvent(new Event("input",{bubbles:true}));say(button,"Spoken query preview. Stop when you’re done.")}};
 recognition.onerror=event=>{if(active!==session)return;const labels={"not-allowed":"Microphone permission was denied. Type your query or enable microphone access in your browser.","service-not-allowed":"The browser’s speech service is unavailable. Type your query instead.","no-speech":"No speech detected. Try again or type your query.","audio-capture":"No microphone is available.","network":"The browser’s speech service is temporarily unavailable.","aborted":"Voice search canceled."};finish(session,{restore:!session.final,message:labels[event.error]||"Voice search unavailable. Try typing your query."})};
 recognition.onend=()=>{if(active!==session)return;const text=(session.final||session.interim).trim();if(text){input.value=text.slice(0,input.maxLength>0?input.maxLength:2000);finish(session,{message:"Review your query, then press Enter to search."});input.focus({preventScroll:true})}else finish(session,{restore:true,message:"No spoken query received. Try again or type your search."})};
 try{say(button,"Starting your browser’s speech recognition…");recognition.start()}catch{finish(session,{restore:true,message:"Voice search could not start. Type your query instead."})}
}
for(const button of buttons){renderButton(button);button.addEventListener("click",()=>start(button));const cancelButton=document.getElementById(button.dataset.diamondVoiceCancel);cancelButton?.addEventListener("click",()=>cancel());const input=document.getElementById(button.dataset.diamondVoiceTarget);input?.addEventListener("keydown",e=>{if(e.key==="Escape"&&active?.input===input){e.preventDefault();cancel()}else if(e.key==="Enter"&&active?.input===input){e.preventDefault();e.stopImmediatePropagation();try{active.recognition.stop()}catch{cancel()}}else if(e.key==="Enter"){const status=statusFor(button);if(status)status.hidden=true}},true)}
document.addEventListener("visibilitychange",()=>{if(document.hidden)cancel()});window.addEventListener("pagehide",()=>cancel());
new MutationObserver(()=>{if(active&&(!active.input.getClientRects().length||(active.input.id==='browserAddress'&&document.body.classList.contains('browser-chrome-hidden'))))cancel()}).observe(document.body,{attributes:true,attributeFilter:["class"]});
})();
