(()=>{"use strict";
 const $=id=>document.getElementById(id),status=$("status");
 let active=false,profile=null,peer=null,view=new URL(location.href).searchParams.get("view")==="dm"?"dm":"global",section="conversation",messageCursor=null,memberCursor=null,busy=false,olderLoaded=false;
 const embedded=parent!==window;
 const tell=(type,extra={})=>{if(embedded)parent.postMessage({type,...extra},location.origin);};
 const note=text=>{status.textContent=text;};
 const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 function button(text,action){const el=node("button",text);el.type="button";el.addEventListener("click",()=>Promise.resolve(action()).catch(handleError));return el;}
 async function api(action,args={}){
  if(!active)throw Object.assign(Error("Return to this active DiamondSite Chat tab."),{status:403});
  const response=await fetch("/api/community",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json","x-diamond-community":"regular"},body:JSON.stringify({action,...args}),cache:"no-store"});
  const data=await response.json().catch(()=>({}));
  if(!active)throw Object.assign(Error("Member tab paused."),{status:403});
  if(!response.ok)throw Object.assign(Error(data.error||"Member service unavailable."),{status:response.status});
  return data;
 }
 function clearMessages(){ $("messages").replaceChildren();$("message").value="";messageCursor=null;olderLoaded=false;$("older").hidden=true;}
 function hideAll(){profile=null;peer=view==="dm"?peer:null;clearMessages();$("workspace").hidden=true;$("profileForm").hidden=true;$("access").hidden=true;}
 function handleError(error){if(error.status===401||error.status===503){hideAll();$("access").hidden=error.status!==401;}note(error.message||"Could not complete that request.");}
 function showSection(id){section=id;for(const key of ["conversation","directory","friends","profileCard"])$(key).hidden=key!==id;$("profileForm").hidden=true;}
 function editProfile(){ $("profileForm").hidden=false;$("displayName").value=profile?.display_name||"";$("discoverable").checked=!!profile?.discoverable;$("dmAllowed").checked=!!profile?.dm_allowed;$("consent").checked=false;}
 async function initialize(){
  if(!active)return;hideAll();note("Checking verified member access…");
  try{
   const data=await api("me");profile=data.profile;$("ownHandle").textContent="@"+data.handle;
   if(!profile){editProfile();note("Choose your member profile before joining the conversation.");return;}
   $("workspace").hidden=false;note("Verified member · regular browser tab");
   if(view==="dm"&&!peer){showSection("friends");await loadFriends();return;}
   showSection("conversation");await loadMessages();
  }catch(e){handleError(e);}
 }
 function goGlobal(){view="global";peer=null;clearMessages();showSection("conversation");return loadMessages();}
 function renderMessage(m){
  const el=node("article");const member=button(m.display_name+" · @"+m.handle,()=>openProfile(m.handle));el.append(member);
  const time=node("time",new Date(m.created_at*1000).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}));el.append(time,node("p",m.body));
  if(!m.own){
   const reasons=node("select");reasons.setAttribute("aria-label","Report reason");for(const r of ["spam","harassment","threat","sexual","other"]){const opt=node("option",r);opt.value=r;reasons.append(opt);}
   el.append(reasons,button("Report",async()=>{if(confirm("Send this message and selected reason to community moderators?")){await api("report",{messageId:m.id,reason:reasons.value});note("Reported for review.");}}),button("Block",async()=>{if(confirm("Block @"+m.handle+" and stop messages/friendship with them?")){await api("block",{handle:m.handle});note("Member blocked.");await goGlobal();}}));
  }return el;
 }
 async function loadMessages(before=null){
  if(!profile||!active||section!=="conversation"||busy)return;
  busy=true;try{
   const isDM=view==="dm";if(isDM&&!peer)return;
   $("conversationTitle").textContent=isDM?"Private conversation · @"+peer:"Global conversation";
   $("conversationNote").textContent=isDM?"Only you and the accepted friend can read this conversation. Reporting a message shares that specific message with authorized moderators.":"Global posts are visible to verified community members. Choose what you share.";
   $("message").placeholder=isDM?"Private message":"Message the community";
   const response=await api(isDM?"dm":"global",{...(isDM?{handle:peer}:{}),...(before?{before}:{})});
   const elements=response.messages.map(renderMessage);
   if(before){$("messages").prepend(...elements);olderLoaded=true;}else{$("messages").replaceChildren(...elements);olderLoaded=false;$("messages").scrollTop=$("messages").scrollHeight;}
   messageCursor=response.next;$("older").hidden=!messageCursor;$("composer").hidden=false;
   if(!response.messages.length&&!before)$("messages").append(node("p","No messages yet."));
  }catch(e){$("composer").hidden=true;handleError(e);}finally{busy=false;}
 }
 async function loadDirectory(after=null){
  const data=await api("directory",{prefix:$("prefix").value.trim(),after:after||""});
  if(!after)$("memberRows").replaceChildren();
  for(const member of data.members){const row=node("div");row.className="row";row.append(node("strong",member.display_name+" · @"+member.handle),button("View profile",()=>openProfile(member.handle)));$("memberRows").append(row);}
  if(!data.members.length&&!after)$("memberRows").append(node("p","No discoverable members found."));
  memberCursor=data.next;$("membersMore").hidden=!memberCursor;
 }
 async function loadFriends(){
  const data=await api("friends");$("friendRows").replaceChildren();
  for(const m of data.friends){
   const row=node("div");row.className="row";row.append(node("strong",m.display_name+" · @"+m.handle+" · "+(m.status==="accepted"?"Friend":m.direction+" request")));
   if(m.status==="pending"&&m.direction==="incoming")row.append(button("Accept",async()=>{await api("friend-accept",{handle:m.handle});await loadFriends();}));
   row.append(button(m.status==="accepted"?"Remove":"Decline / cancel",async()=>{await api("friend-remove",{handle:m.handle});await loadFriends();}),button("Profile",()=>openProfile(m.handle)));$("friendRows").append(row);
  }
  if(!data.friends.length)$("friendRows").append(node("p","No friends or pending requests."));
  const blocked=await api("blocks");$("blockRows").replaceChildren();
  for(const b of blocked.blocks){const row=node("div");row.className="row";row.append(node("strong","@"+b.handle),button("Unblock",async()=>{await api("unblock",{handle:b.handle});await loadFriends();}));$("blockRows").append(row);}
 }
 async function openProfile(handle){
  const data=await api("profile",{handle});showSection("profileCard");const m=data.profile,r=data.relationship;
  $("profileBody").replaceChildren(node("strong",m.display_name),node("p","Public ID: @"+m.handle),node("p",r?.status==="accepted"?"Friend":r?.status==="pending"?r.direction+" request":"Not friends"));
  const actions=$("profileActions");actions.replaceChildren();
  if(!r)actions.append(button("Add friend",async()=>{await api("friend-request",{handle});await openProfile(handle);}));
  if(r?.status==="pending"&&r.direction==="incoming")actions.append(button("Accept friend request",async()=>{await api("friend-accept",{handle});await openProfile(handle);}));
  if(r)actions.append(button(r.status==="accepted"?"Remove friend":"Decline / cancel",async()=>{await api("friend-remove",{handle});await openProfile(handle);}));
  actions.append(button("Send private message",()=>{if(!data.canDM){note("Both members must enable private messages and accept the friendship.");return;}tell("diamond-community:dm",{handle});}));
  const capability=await api("call-capabilities");
  const callHint=node("p",capability.notice||"Member audio/video calls are not available in this preview.");callHint.className="call-readiness";actions.append(callHint);
  // Native/WebRTC device permissions and reviewed relay setup are not enabled in this draft.
  for(const label of ["Audio call · not available","Video call · not available"]){const control=node("button",label);control.type="button";control.disabled=true;actions.append(control);}
  actions.append(button("Block",async()=>{if(confirm("Block @"+handle+"?")){await api("block",{handle});await goGlobal();}}));
 }
 $("signin").addEventListener("click",()=>{note("Opening DIAMOND sign-in…");tell("diamond-community:signin");});
 $("refresh").addEventListener("click",()=>{if(!profile)initialize();else if(section==="conversation")loadMessages();else if(section==="friends")loadFriends().catch(handleError);else if(section==="directory")loadDirectory().catch(handleError);});
 $("profileForm").addEventListener("submit",async e=>{e.preventDefault();try{const data=await api("activate",{displayName:$("displayName").value,discoverable:$("discoverable").checked,dmAllowed:$("dmAllowed").checked,consent:$("consent").checked});profile=data.profile;$("profileForm").hidden=true;$("workspace").hidden=false;note("Community profile saved.");if(view==="dm"&&!peer){showSection("friends");await loadFriends();}else{showSection("conversation");await loadMessages();}}catch(err){handleError(err);}});
 $("showGlobal").addEventListener("click",()=>goGlobal().catch(handleError));
 $("showMembers").addEventListener("click",()=>{showSection("directory");loadDirectory().catch(handleError);});
 $("showFriends").addEventListener("click",()=>{showSection("friends");loadFriends().catch(handleError);});
 $("showSettings").addEventListener("click",editProfile);
 $("directorySearch").addEventListener("submit",e=>{e.preventDefault();loadDirectory().catch(handleError);});
 $("membersMore").addEventListener("click",()=>{if(memberCursor)loadDirectory(memberCursor).catch(handleError);});
 $("older").addEventListener("click",()=>{if(messageCursor)loadMessages(messageCursor);});
 $("composer").addEventListener("submit",async e=>{e.preventDefault();if(!active||busy)return;const text=$("message").value.trim();if(!text)return;try{await api(view==="dm"?"send-dm":"send-global",{text,...(view==="dm"?{handle:peer}:{})});$("message").value="";await loadMessages();}catch(err){handleError(err);}});
 window.addEventListener("message",event=>{
  if(event.origin!==location.origin||event.source!==parent||!embedded||typeof event.data?.type!=="string")return;
  if(event.data.type==="diamond-community:active"){
   const next=event.data.active===true;
   if(!next){active=false;hideAll();note("Member tab paused.");return;}
   if(!active){active=true;initialize();}
  }else if(event.data.type==="diamond-community:peer"&&view==="dm"&&/^[a-z0-9._-]{3,32}$/i.test(event.data.handle||"")){
   peer=event.data.handle.toLowerCase();if(active&&profile){clearMessages();showSection("conversation");loadMessages();}
  }else if(event.data.type==="diamond-community:auth"&&active)initialize();
  else if(event.data.type==="diamond-community:signedout"){hideAll();$("access").hidden=false;note("Signed out.");}
  else if(event.data.type==="diamond-community:notice")note(String(event.data.message||"Member service unavailable."));
 });
 document.addEventListener("visibilitychange",()=>{if(document.hidden)clearMessages();else if(active&&profile&&section==="conversation")loadMessages();});
 // Moderate polling only on the selected, visible regular tab. No service-worker queue.
 setInterval(()=>{if(active&&profile&&!document.hidden&&section==="conversation"&&!olderLoaded)loadMessages();},30000);
 if(embedded)tell("diamond-community:ready");else{note("Open DiamondSite Chat in the regular DiamondSite browser workspace.");$("access").hidden=false;$("signin").hidden=true;}
})();
