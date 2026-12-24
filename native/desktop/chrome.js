"use strict";
const api=window.diamondToolbar, $=id=>document.getElementById(id);
const tabNodes=new Map();
const act=(name,value)=>api.command(name,value).catch(()=>{$("status").textContent="Action unavailable.";});
for(const id of ["back","forward","reload","home","ai","live-toggle","preview","preview-off","private","new","default"]) $(id).addEventListener("click",()=>act(id));
$("nav").addEventListener("submit",event=>{event.preventDefault();act("navigate",$("address").value);$("address").blur();});
api.onState(state=>{
  const ids=new Set(state.tabs.map(t=>t.id));
  for(const [id,node] of tabNodes)if(!ids.has(id)){node.group.remove();tabNodes.delete(id);}
  for(const tab of state.tabs){
    let node=tabNodes.get(tab.id);
    if(!node){
      const group=document.createElement("div");group.className="tab";
      const choose=document.createElement("button");
      const icon=document.createElement("img");icon.className="favicon";icon.alt="";icon.width=16;icon.height=16;icon.referrerPolicy="no-referrer";
      const label=document.createElement("span");label.className="tab-label";
      choose.append(icon,label);choose.addEventListener("click",()=>act("select",tab.id));
      const close=document.createElement("button");close.textContent="×";close.setAttribute("aria-label","Close tab");close.addEventListener("click",()=>act("close",tab.id));
      group.append(choose,close);$("tabs").append(group);
      node={group,choose,icon,label};tabNodes.set(tab.id,node);
    }
    node.label.textContent=tab.isPrivate?"Private tab":tab.title;
    node.choose.className=tab.id===state.active?"active":"";
    const favicon=!tab.isPrivate&&/^data:image\/(?:gif|png|jpeg|webp|x-icon|vnd\.microsoft\.icon);base64,/i.test(tab.favicon||"")?tab.favicon:null;
    if(favicon){ if(node.icon.getAttribute("src")!==favicon)node.icon.setAttribute("src",favicon);node.icon.hidden=false;}
    else {node.icon.removeAttribute("src");node.icon.hidden=true;}
  }
  if(document.activeElement!==$("address")) $("address").value=state.url||"";
  $("back").disabled=!state.canBack;$("forward").disabled=!state.canForward;
  $("ai").disabled=state.isPrivate;$("home").disabled=state.isPrivate;
  $("live-toggle").textContent=state.live?"Allow Live ON":"Allow Live";
  $("live-toggle").disabled=state.isPrivate||!!state.search;
  $("preview").hidden=!state.live;
  $("preview").disabled=!state.live||!!state.preview;
  $("preview-panel").hidden=!state.preview;
  if(state.preview)$("preview-image").src=state.preview.dataURL;else $("preview-image").removeAttribute("src");
  const results=$("results");results.replaceChildren();results.hidden=!state.search;
  if(state.search){
    const heading=document.createElement("h2");heading.textContent="Search: "+state.search.query;results.append(heading);
    for(const [i,item] of state.search.results.entries()){
      const row=document.createElement("article");row.className="result";
      const open=document.createElement("button");open.textContent=item.title;open.addEventListener("click",()=>act("search-open",i));
      const url=document.createElement("small");url.textContent=item.url;
      const description=document.createElement("p");description.textContent=item.description;
      row.append(open,url,description);results.append(row);
    }
  }
  $("status").textContent=state.message||(state.isPrivate?"Private session: local site storage is in memory only; websites/network providers may retain activity.":"Native pilot — site navigation uses the Chromium engine.");
});
act("state");
