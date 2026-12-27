/* First-party Site adapter for the canonical presentation shell.
 * Site's actual assistant request/capability gate stays guest-only. A verified
 * Site profile does not grant Chat membership, Premium or private tools. */
(function(){
"use strict";
function mount(){
 if(!window.DiamondWorkspaceShell||siteWorkspaceShell||!aiPanel||!aiMessages||!aiForm)return;
 // Existing conversation branching stays intact within each temporary session.
 // Never persist history to browser storage, send it to another account, or
 // carry an attachment/screen-sharing context into a different conversation.
 let active=0,next=1;const parked=new Map();
 const title=history=>String(history.find(item=>item.role==="user")?.content||"New chat").slice(0,72);
 const capture=()=>{storeSiteAiBranch();return {id:active,branchId:aiBranchId,nextBranch:aiNextBranch,branches:[...aiBranches].map(([id,b])=>[id,{label:b.label,history:b.history.map(x=>({...x}))}]),draft:aiPrompt.value.slice(0,4000),label:title(aiHistory)}};
 const entries=()=>[...Array.from(parked.values()).filter(x=>x.id!==active),{id:active,label:title(aiHistory)}].sort((a,b)=>b.id-a.id).map(x=>({id:x.id,label:x.label,active:x.id===active}));
 function resetVisual(){siteComposer?.close();siteComposer?.reset("Voice stopped.");stopAllScreenSharing();window.__diamondScreenImage=undefined;window.__diamondScreenshotAttached=false;const f=document.getElementById("composeFile");if(f)f.value="";}
 function keepCurrent(){parked.set(active,capture());while(parked.size>12){const first=Array.from(parked.keys()).find(id=>id!==active);if(first===undefined)break;parked.delete(first)}}
 function switchTo(saved){resetVisual();active=saved.id;aiBranches.clear();for(const [id,b] of saved.branches)aiBranches.set(id,{label:b.label,history:b.history.map(x=>({...x}))});aiNextBranch=saved.nextBranch;aiPrompt.value=saved.draft;aiPrompt.style.height="";aiStatus.textContent="";renderSiteAiBranch(saved.branchId);siteWorkspaceShell?.render();}
 function allowed(){if(!aiTurnBusy)return true;aiStatus.textContent="Wait for Diamond to finish the current response.";return false;}
 const settings=document.getElementById("aiSettings"),header=aiPanel.querySelector(".ai-head"),context=aiPanel.querySelector(".ai-context");
 const libraryNote=document.createElement("p");libraryNote.hidden=true;libraryNote.textContent="Open your verified DiamondChat workspace for its Library, saved conversations, and approved account tools.";libraryNote.className="settings-group";settings.append(libraryNote);
 siteWorkspaceShell=window.DiamondWorkspaceShell.mount({mode:"embedded",panel:aiPanel,header,close:aiClose,context,settings,messages:aiMessages,branch:aiBranchToolbar,composer:aiForm,accountHost:document.getElementById("siteDiamondAccountHeader"),
  getEntries:entries,hasMessages:()=>aiHistory.length>0,
  onNew:()=>{if(!allowed())return false;if(!aiHistory.length&&!aiPrompt.value.trim()){resetVisual();return true;}keepCurrent();switchTo({id:next++,branchId:0,nextBranch:1,branches:[[0,{label:"Original conversation",history:[]}]],draft:"",label:"New chat"});return true;},
  onSelect:id=>{if(!allowed())return false;if(id===active)return true;const saved=parked.get(id);if(!saved)return false;keepCurrent();switchTo(saved);return true;},
  onSettings:open=>{if(open){window.DiamondSiteChatAccount?.refresh();siteComposer?.close();stopAllScreenSharing();aiPrompt.blur();}else{libraryNote.hidden=true;updateSiteAiBranches();}},
  onAccount:()=>document.getElementById("siteAiSettingsSignIn")?.click(),
  onLibrary:()=>{libraryNote.hidden=false;document.getElementById("siteAiOpenAccount")?.focus({preventScroll:true});},
  onPrompt:value=>{if(!allowed())return;aiPrompt.value=String(value).slice(0,4000);aiPrompt.dispatchEvent(new Event("input",{bubbles:true}));aiPrompt.focus({preventScroll:true});},
  focusDraft:()=>{if(!aiForm.hidden)aiPrompt.focus({preventScroll:true});}
 });
 if(siteWorkspaceShell){
  aiPanel.inert=!aiPanel.classList.contains("open");
  if(window.DiamondVisualViewport?.version==="1.1.0"){
   aiPanel.dataset.diamondViewportAnchor="fixed";
   window.DiamondVisualViewport.mount({root:aiPanel,editor:"#aiPrompt"});
  }
 }
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
