"use strict";
const api=window.diamondToolbar, $=id=>document.getElementById(id);
const act=(name,value)=>api.command(name,value).catch(()=>{$("status").textContent="Action unavailable.";});
for(const id of ["back","forward","reload","home","ai","private","new","default"]) $(id).addEventListener("click",()=>act(id));
$("nav").addEventListener("submit",event=>{event.preventDefault();act("navigate",$("address").value);$("address").blur();});
api.onState(state=>{
  $("tabs").replaceChildren();
  for(const tab of state.tabs){
    const group=document.createElement("div");group.className="tab";
    const choose=document.createElement("button");choose.textContent=tab.isPrivate?"Private tab":tab.title;
    choose.className=tab.id===state.active?"active":"";choose.addEventListener("click",()=>act("select",tab.id));
    const close=document.createElement("button");close.textContent="×";close.setAttribute("aria-label","Close tab");close.addEventListener("click",()=>act("close",tab.id));
    group.append(choose,close);$("tabs").append(group);
  }
  if(document.activeElement!==$("address")) $("address").value=state.url||"";
  $("back").disabled=!state.canBack;$("forward").disabled=!state.canForward;
  $("ai").disabled=state.isPrivate;$("home").disabled=state.isPrivate;
  $("status").textContent=state.message||(state.isPrivate?"Private session: local site storage is in memory only; websites/network providers may retain activity.":"Native pilot — site navigation uses the Chromium engine.");
});
act("state");
