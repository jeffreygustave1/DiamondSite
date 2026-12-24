/* Explicit one-shot voice search and the canonical Diamond voice intent router.
   No recording, raw transcript persistence or background listening. */
(()=>{
"use strict";
const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
const buttons=[...document.querySelectorAll("[data-diamond-voice-target]")];
if(!buttons.length)return;
let active=null,pending=null;
function statusFor(button){return document.getElementById(button.dataset.diamondVoiceStatus)}
function say(button,message){const el=statusFor(button);if(el){el.hidden=false;el.textContent=message}}
function renderButton(button,listening=false){button.setAttribute("aria-pressed",String(listening));button.setAttribute("aria-label",listening?"Stop voice search":"Start voice search");button.title=listening?"Stop and review spoken command":"Speak a search or browser command";button.classList.toggle("voice-listening",listening)}
function finish(session,{restore=false,message=""}={}){if(active!==session)return;active=null;if(restore)session.input.value=session.original;renderButton(session.button);const cancel=document.getElementById(session.button.dataset.diamondVoiceCancel);if(cancel)cancel.hidden=true;if(message)say(session.button,message)}
function clearPending({restore=false,message=""}={}){const p=pending;if(!p)return;pending=null;p.confirm.remove();const cancelButton=document.getElementById(p.session.button.dataset.diamondVoiceCancel);if(cancelButton)cancelButton.hidden=true;if(restore)p.session.input.value=p.session.original;if(message)say(p.session.button,message)}
function cancel(message="Voice search canceled."){if(pending){clearPending({restore:true,message});return}const session=active;if(!session)return;finish(session,{restore:true,message});try{session.recognition.abort()}catch{}}
function runIntent(session,intent){
 const router=window.DiamondBrowserIntents,host=window.DiamondSiteVoiceActions;
 if(!router?.validate(intent)||!host?.execute){say(session.button,"Could not verify the spoken command. Review your query and press Enter if you want to search.");return}
 const cancelButton=document.getElementById(session.button.dataset.diamondVoiceCancel);
 if(intent.requiresConfirmation){
  const confirm=document.createElement("button");confirm.type="button";confirm.textContent="Continue";confirm.setAttribute("aria-label","Continue with "+intent.label);
  const p={session,intent,confirm};pending=p;if(cancelButton){cancelButton.hidden=false;cancelButton.before(confirm)}else statusFor(session.button)?.after(confirm);
  say(session.button,intent.label+" — Continue to proceed or Cancel.");
  confirm.addEventListener("click",()=>{if(pending!==p)return;clearPending();try{host.execute(intent);say(session.button,intent.label)}catch{say(session.button,"Could not open that destination. Try typing your search.")}});
  confirm.focus({preventScroll:true});return;
 }
 try{host.execute(intent);say(session.button,intent.label)}catch{say(session.button,"Could not complete that command. Try typing your search.")}
}
function interpretFinal(session){
 const router=window.DiamondBrowserIntents;if(!router||!session.final){say(session.button,"Review your query, then press Enter to search.");return}
 const intent=router.parse(session.final,{activated:true,final:true});
 if(intent.kind==="dictation"){say(session.button,"Review your query, then press Enter to search.");return}
 if(intent.kind==="blocked"){session.input.value=session.original;say(session.button,intent.reason||"That spoken command could not be verified.");return}
 runIntent(session,intent);
}
function start(button){
 const input=document.getElementById(button.dataset.diamondVoiceTarget);
 if(!input)return;
 if(!Recognition){say(button,"Voice search is not available in this browser. Type your query or use your device’s dictation keyboard.");return}
 if(active?.button===button){try{say(button,"Finishing transcription…");active.recognition.stop()}catch{finish(active,{message:"Review your query before searching."})}return}
 if(active||pending)cancel();let recognition;
 try{recognition=new Recognition()}catch{say(button,"Voice search is unavailable. Type your query instead.");return}
 const session={button,input,recognition,original:input.value,final:"",interim:""};active=session;renderButton(button,true);
 const cancelButton=document.getElementById(button.dataset.diamondVoiceCancel);if(cancelButton)cancelButton.hidden=false;
 recognition.lang=navigator.language||"en-US";recognition.continuous=false;recognition.interimResults=true;
 recognition.onstart=()=>{if(active===session)say(button,"Listening… Your browser may process speech with its voice service. Stop or cancel anytime.")};
 recognition.onresult=event=>{if(active!==session)return;let final="",interim="";for(let i=0;i<event.results.length;i++){const value=event.results[i][0]?.transcript||"";if(event.results[i].isFinal)final+=value+" ";else interim+=value+" "}session.final=final.trim();session.interim=interim.trim();const text=[session.final,session.interim].filter(Boolean).join(" ");if(text){input.value=text.slice(0,input.maxLength>0?input.maxLength:2000);input.dispatchEvent(new Event("input",{bubbles:true}));say(button,"Spoken command preview. Stop when you’re done.")}};
 recognition.onerror=event=>{if(active!==session)return;const labels={"not-allowed":"Microphone permission was denied. Type your query or enable microphone access in your browser.","service-not-allowed":"The browser’s speech service is unavailable. Type your query instead.","no-speech":"No speech detected. Try again or type your query.","audio-capture":"No microphone is available.","network":"The browser’s speech service is temporarily unavailable.","aborted":"Voice search canceled."};finish(session,{restore:!session.final,message:labels[event.error]||"Voice search unavailable. Try typing your query."})};
 recognition.onend=()=>{if(active!==session)return;const text=(session.final||session.interim).trim();if(text){input.value=text.slice(0,input.maxLength>0?input.maxLength:2000);finish(session);interpretFinal(session);if(!pending&&document.body.classList.contains("browser-newtab-mode"))input.focus({preventScroll:true})}else finish(session,{restore:true,message:"No spoken query received. Try again or type your search."})};
 try{say(button,"Starting your browser’s speech recognition…");recognition.start()}catch{finish(session,{restore:true,message:"Voice search could not start. Type your query instead."})}
}
for(const button of buttons){renderButton(button);button.addEventListener("click",()=>start(button));const cancelButton=document.getElementById(button.dataset.diamondVoiceCancel);cancelButton?.addEventListener("click",()=>cancel());const input=document.getElementById(button.dataset.diamondVoiceTarget);input?.addEventListener("input",()=>{if(pending?.session.input===input)clearPending({message:"Voice command canceled because you edited the query."})});input?.addEventListener("keydown",e=>{if(e.key==="Escape"&&(active?.input===input||pending?.session.input===input)){e.preventDefault();cancel()}else if(e.key==="Enter"&&pending?.session.input===input){e.preventDefault();e.stopImmediatePropagation();pending.confirm.focus()}else if(e.key==="Enter"&&active?.input===input){e.preventDefault();e.stopImmediatePropagation();try{active.recognition.stop()}catch{cancel()}}else if(e.key==="Enter"){const status=statusFor(button);if(status)status.hidden=true}},true)}
document.addEventListener("visibilitychange",()=>{if(document.hidden)cancel()});window.addEventListener("pagehide",()=>cancel());
new MutationObserver(()=>{const current=active||pending?.session;if(current&&(!current.input.getClientRects().length||(current.input.id==='browserAddress'&&document.body.classList.contains('browser-chrome-hidden'))))cancel()}).observe(document.body,{attributes:true,attributeFilter:["class"]});
})();
