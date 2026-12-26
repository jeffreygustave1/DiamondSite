(()=>{"use strict";
 const $=id=>document.getElementById(id),status=$("status");
 const tabs={global:"showGlobal",members:"showMembers",private:"showPrivate"}, panels={global:"globalPanel",members:"membersPanel",private:"privatePanel"};
 let composerControl=null,plusControl=null,messageMenu=null,messageMenuSerial=0;
 let connectionGeneration=0,reconnectTimer=null,reconnectController=null,reconnectRetries=0,signingOut=false,pageSuspended=false,resumePending=false;
 let active=false,profile=null,guest=false,view="global",pendingView="global",peer=null,epoch=0,profileSerial=0,messageCursor=null,memberCursor=null,olderLoaded=false,read=null,sending=false;
 const embedded=parent!==window,publicOnly=document.documentElement.dataset.communityPublicOnly==="true",standalone=publicOnly&&document.documentElement.dataset.sitechatStandalone==="true"&&!embedded;let moderator=false,verifiedHandle="",memberPrivate=!publicOnly,privateModerator=false,privateReportReviewAvailable=false,erasureEnabled=false,privacyToken=null,photoEnabled=false,photoDraft=null,photoSerial=0;
 const tell=(type,extra={})=>{if(embedded)parent.postMessage({type,...extra},location.origin);};
 const note=text=>{status.textContent=text;if(embedded)tell("diamond-community:status",{message:text});};
 // Presentation only: all API requests keep the immutable short issuer handle.
 const publicId=handle=>typeof handle==="string"&&handle?handle.replace(/@diamond\.com$/i,"")+"@Diamond.com":"";
 const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 const button=(text,action)=>{const el=node("button",text);el.type="button";el.addEventListener("click",()=>Promise.resolve(action()).catch(handleError));return el;};
 async function api(action,args={},signal){
  if(!active||document.hidden||signingOut||pageSuspended)throw new DOMException("Community connection paused.","AbortError");
  const generation=connectionGeneration;
  let response;
  try{response=await fetch("/api/community",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json","x-diamond-community":"regular"},body:JSON.stringify({action,...args}),cache:"no-store",signal});}
  catch(e){if(e?.name==="AbortError"||generation!==connectionGeneration||!active||document.hidden)throw new DOMException("Community connection paused.","AbortError");throw Object.assign(Error("Community connection temporarily unavailable."),{status:503});}
  const data=await response.json().catch(()=>({}));
  if(!active||document.hidden||signingOut||pageSuspended||generation!==connectionGeneration||signal?.aborted)throw new DOMException("Community connection paused.","AbortError");
  if(!response.ok)throw Object.assign(Error(data.error||"Member service unavailable."),{status:response.status});
  return data;
 }
 const entitled=()=>Boolean(profile||guest);
 if(publicOnly)$("workspace").append($("composer"));
 function lockComposer(locked){
  $("composer").dataset.locked=String(locked);$("message").disabled=locked;
  $("composer").querySelectorAll(".diamond-composer-launcher,.diamond-composer-plus-launcher,#composerFallback,#composerPlusFallback").forEach(b=>b.disabled=locked);
  if(locked)$("message").placeholder="This feature is not available";
  refreshComposerActions();
 }
 if(embedded&&publicOnly&&$("accountMenu")){
  for(const id of ["showSettings","showPrivacy","leaveGuest","moderationButton","refresh"]){const b=$(id);if(b){$("accountMenu").append(b);b.addEventListener("click",()=>closeAccountMenu());}}
 }
 function clearPhotoDraft(){photoSerial++;photoDraft=null;if($("profilePhotoFile")){$("profilePhotoFile").value="";$("profilePhotoConsent").checked=false;$("profilePhotoPreview").hidden=true;$("profilePhotoPreview").removeAttribute("src");$("profilePhotoSave").disabled=true;}}
 function closeMemberProfile(){profileSerial++;$("profileCard").hidden=true;$("profileBody").replaceChildren();$("profileActions").replaceChildren();}
 $("closeMemberProfile")?.addEventListener("click",closeMemberProfile);
 function clearThread(){
  closeMemberProfile();clearPhotoDraft();
  if($("exportPrivate"))$("exportPrivate").hidden=true;clearPrivateExport();
  closeMessageMenu();closeComposerPopovers();
  epoch++;if(read)read.abort();read=null;
  $("messages").replaceChildren();$("message").value="";messageCursor=null;olderLoaded=false;$("older").hidden=true;$("composer").hidden=true;
 }
 function hideAll(){connectionGeneration++;privacyToken=null;photoEnabled=false;erasureEnabled=false;if($("privacyPanel")){$("privacyPanel").hidden=true;$("privacyConfirmForm").hidden=true;$("privacyConfirmText").value="";$("showPrivacy").hidden=true;}
  profile=null;guest=false;moderator=false;privateModerator=false;privateReportReviewAvailable=false;memberPrivate=!publicOnly;verifiedHandle="";syncAccountMenu();peer=null;view="global";clearThread();if($("moderationPanel")){$("moderationPanel").hidden=true;$("moderationRows").replaceChildren();}if($("moderationButton"))$("moderationButton").hidden=true;
  for(const id of ["memberRows","friendRows","blockRows","privateRows","profileBody","profileActions"])$(id).replaceChildren();
  $("prefix").value="";$("displayName").value="";$("ownHandle").textContent="";$("discoverable").checked=false;$("dmAllowed").checked=false;$("consent").checked=false;$("guestConsent").checked=false;
  $("workspace").hidden=true;$("profileForm").hidden=true;$("access").hidden=true;$("showSettings").hidden=true;$("guestSignIn").hidden=true;$("leaveGuest").hidden=true;
 }
 // Retry only session discovery, never an uncertain mutation or its draft.
 function stopReconnect(reset=true){if(reconnectTimer!==null){clearTimeout(reconnectTimer);reconnectTimer=null;}if(reconnectController){reconnectController.abort();reconnectController=null;}if(reset)reconnectRetries=0;}
 function retrySession(e){
  if(!active||document.hidden||signingOut||pageSuspended||reconnectTimer!==null)return;
  stopReconnect(false);hideAll();$("access").hidden=false;
  $("previewStatus").hidden=!/staged|not enabled|preview/i.test(e?.message||"");
  if(reconnectRetries>=3){note("Community connection unavailable. Refresh to try again.");return;}
  const delay=[1000,2000,4000][reconnectRetries++],generation=connectionGeneration;
  note("Reconnecting to Community Chat…");
  reconnectTimer=setTimeout(()=>{reconnectTimer=null;if(active&&!document.hidden&&!signingOut&&!pageSuspended&&generation===connectionGeneration)void initialize(true);},delay);
 }
 function handleError(e){if(e?.name==="AbortError")return;if([401,403,404,410,503].includes(e.status))clearPrivateExport();if(e.status===410){stopReconnect();void showRemovalStatus().catch(()=>{hideAll();note("Your Community profile was removed.");});return;}if(e.status===503){retrySession(e);return;}if(e.status===401){stopReconnect();hideAll();$("access").hidden=false;}$("previewStatus").hidden=true;note(e.message||"Could not complete that request.");}
 function setNav(mode){
  tell("diamond-community:view-changed",{view:mode});
  for(const key of Object.keys(tabs)){
   const b=$(tabs[key]);b.setAttribute("aria-selected",String(key===mode));b.tabIndex=key===mode?0:-1;
   b.disabled=!publicOnly&&guest&&key!=="global";b.setAttribute("aria-disabled",String(b.disabled));$(panels[key]).hidden=key!==mode;
  }
 }
 function showAccess(){hideAll();$("access").hidden=false;note("Sign in with a verified DIAMOND ID to join Community Chat.");}
 function showWorkspace(){
  $("previewStatus").hidden=true;
  $("access").hidden=true;$("profileForm").hidden=true;$("workspace").hidden=false;
  $("showSettings").hidden=!profile;if($("showPrivacy"))$("showPrivacy").hidden=!(profile&&erasureEnabled);$("guestSignIn").hidden=true;$("leaveGuest").hidden=!guest;if($("moderationButton"))$("moderationButton").hidden=!((moderator||privateModerator)&&profile);
 }
 function editProfile(){
  if(guest)return;if($("privateDataNotice"))$("privateDataNotice").hidden=!memberPrivate;$("discoverable").closest("label").hidden=!memberPrivate;$("dmAllowed").closest("label").hidden=!memberPrivate;clearThread();$("workspace").hidden=true;$("profileForm").hidden=false;$("displayName").value=profile?.display_name||"";$("discoverable").checked=!!profile?.discoverable;$("dmAllowed").checked=!!profile?.dm_allowed;$("consent").checked=false;$("cancelProfile").hidden=!profile;$("profilePhotoSettings").hidden=!(profile&&memberPrivate&&photoEnabled);
 }
 async function showRemovalStatus(){
  hideAll();const result=await api("privacy-status");if(!active)return;
  $("privacyPanel").hidden=false;$("privacyPreview").hidden=true;$("privacyStatus").hidden=false;$("privacyClose").hidden=true;
  $("privacySummary").textContent="Your Community profile has been removed. Your DIAMOND ID, Cloud Mail and other sites are unchanged.";
  $("privacyCounts").textContent=result.state==="complete"?"Removal completed. Other members' authored content and reported evidence are retained until normal expiry.":"Removal accepted. Bounded cleanup is in progress. Your Community access is disabled.";
  note("Community removal requested.");
 }
 $("showPrivacy")?.addEventListener("click",()=>{if(!profile||!erasureEnabled||guest)return;clearThread();$("workspace").hidden=true;$("privacyPanel").hidden=false;$("privacyPreview").hidden=false;$("privacyStatus").hidden=true;$("privacyClose").hidden=false;$("privacyConfirmForm").hidden=true;$("privacySummary").textContent="Remove your Community profile and your authored Community content only. Your DIAMOND ID, Cloud Mail and other sites will not be deleted.";$("privacyCounts").textContent="No changes yet.";});
 $("privacyPreview")?.addEventListener("click",()=>void(async()=>{const result=await api("privacy-preview");if(!active||$("privacyPanel").hidden)return;if(result.state!=="preview"){await showRemovalStatus();return;}privacyToken=result.confirmationToken;$("privacySummary").textContent=result.scope;const cap=n=>n>=result.maxCount?"100+":String(n);$("privacyCounts").textContent="Authored messages: "+cap(result.counts.authoredMessages)+" · Relationships: "+cap(result.counts.relationships)+" · Received messages retained: "+cap(result.counts.receivedMessagesPreserved)+". Nothing is removed until confirmation.";$("privacyConfirmText").value="";$("privacyConfirmForm").hidden=false;})().catch(handleError));
 $("privacyConfirmForm")?.addEventListener("submit",e=>{e.preventDefault();void(async()=>{if(!privacyToken||$("privacyConfirmText").value!=="ERASE COMMUNITY"){note("Enter the exact confirmation phrase.");return;}const token=privacyToken;privacyToken=null;await api("privacy-confirm",{confirm:"ERASE COMMUNITY",confirmationToken:token});await showRemovalStatus();})().catch(error=>{if(error.status===409){$("privacyConfirmForm").hidden=true;note("Preview expired. Review again.");}else handleError(error);});});
 $("privacyClose")?.addEventListener("click",()=>{privacyToken=null;$("privacyConfirmText").value="";$("privacyConfirmForm").hidden=true;$("privacyPanel").hidden=true;showWorkspace();void switchView("global").catch(handleError);});
 $("privacyStatus")?.addEventListener("click",()=>void showRemovalStatus().catch(handleError));
 async function initialize(retry=false){
  if(!active||document.hidden||signingOut||pageSuspended)return;resumePending=false;stopReconnect(!retry);hideAll();note("Connecting to Global…");
  const generation=connectionGeneration,controller=new AbortController();reconnectController=controller;
  const current=()=>generation===connectionGeneration&&active&&!document.hidden&&!signingOut&&!pageSuspended&&!controller.signal.aborted;
  try{
   let data;try{data=await api("me",{},controller.signal);}catch(e){if(e.status!==401||!publicOnly)throw e;if(!current())return;try{await api("guest-session",{},controller.signal);}catch(g){if(g.status===404)throw e;if(g.status!==403)throw g;}if(!current())return;data=await api("me",{},controller.signal);}if(!current())return;
   if(data?.guest===true&&data.authenticated===false&&data.profile===null){guest=true;showWorkspace();note("Guest · public Global only");await switchView(pendingView);if(current())reconnectRetries=0;return;}
   if(!data||data.guest===true||data.authenticated!==true||typeof data.handle!=="string"||!data.handle.trim()||!(data.profile===null||data.profile&&typeof data.profile==="object"&&data.profile.handle===data.handle&&typeof data.profile.display_name==="string"))throw Object.assign(Error("Could not verify the Community session."),{status:503});
   profile=data.profile;photoEnabled=data.profilePhotosEnabled===true;erasureEnabled=data.communityErasureEnabled===true;moderator=data.moderator===true;privateModerator=data.privateModerator===true;privateReportReviewAvailable=data.privateReportReviewAvailable===true;memberPrivate=!publicOnly||data.memberPrivateEnabled===true;verifiedHandle=publicId(data.handle);syncAccountMenu();$("ownHandle").textContent=publicId(data.handle);
   if(!profile){reconnectRetries=0;editProfile();note("Choose your member profile before joining the conversation.");return;}
   showWorkspace();note("Verified member · regular browser tab");await switchView(pendingView);if(current())reconnectRetries=0;
  }catch(e){if(!current())return;if(e.status===410){stopReconnect();await showRemovalStatus();}else if(e.status===401){stopReconnect();showAccess();}else handleError(e);}
  finally{if(reconnectController===controller)reconnectController=null;}
 }
 function closeMessageMenu(restore=false){
  if(!messageMenu)return;const current=messageMenu;messageMenu=null;current.menu.hidden=true;current.trigger.setAttribute("aria-expanded","false");if(restore&&current.trigger.isConnected)current.trigger.focus();
 }
 function clearPrivateExport(){if($("privateExportPanel")){$("privateExportPanel").hidden=true;$("privateExportText").value="";}}
 async function exportPrivateConversation(){
  if(!active||!profile||guest||!memberPrivate||view!=="private"||!peer)return;
  if(!confirm("Export up to the latest 50 visible messages as text on this device? The text may include your friend's messages. Keep it private."))return;
  const generation=epoch,target=peer;
  const data=await api("export-dm",{handle:target,consent:true});
  if(!active||document.hidden||generation!==epoch||peer!==target||view!=="private"||!profile)return;
  const payload={conversation:publicId(target),retentionDays:data.retentionDays,messages:data.messages.map(m=>({from:publicId(m.handle),name:m.display_name,time:new Date(m.created_at*1000).toISOString(),text:m.body}))};
  $("privateExportText").value=JSON.stringify(payload,null,2);$("privateExportPanel").hidden=false;$("privateExportText").focus();$("privateExportText").select();note("Export ready to copy. It is not uploaded or saved automatically.");
 }
 $("exportPrivate")?.addEventListener("click",()=>exportPrivateConversation().catch(handleError));$("closePrivateExport")?.addEventListener("click",clearPrivateExport);
 function renderMessage(m,mode){
  const el=node("article");el.className="community-message";
  const label=m.display_name+(m.handle?" · "+publicId(m.handle):"");
  const heading=node("div");heading.className="community-message-heading";
  const author=memberPrivate&&profile&&m.handle?profileLink(label,m.handle,!!m.own):node("strong",label);
  heading.append(author,node("time",new Date(m.created_at*1000).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})));
  el.append(heading,node("p",m.body));
  if(m.own&&mode==="private"&&memberPrivate&&profile)heading.append(button("Remove my message",async()=>{
   if(!confirm("Remove this message from both participants’ conversation? Hidden content is physically removed at expiry; previously reported evidence may remain reviewable until then."))return;
   const generation=epoch;await api("remove-dm",{messageId:m.id,confirm:true});
   if(generation!==epoch)return;clearPrivateExport();el.remove();note("Your message was removed from the conversation.");
  }));
  if(!m.own){
   const trigger=button("…",()=>{if(messageMenu?.trigger===trigger){closeMessageMenu(true);return;}closeMessageMenu();messageMenu={trigger,menu};menu.hidden=false;trigger.setAttribute("aria-expanded","true");menu.querySelector('input:not([disabled])')?.focus({preventScroll:true});menu.scrollIntoView({block:"nearest"});});trigger.className="community-message-options";trigger.setAttribute("aria-label","Message options");trigger.setAttribute("aria-expanded","false");trigger.setAttribute("aria-haspopup","dialog");
   const menu=node("div");menu.className="community-message-menu";menu.id="communityMessageMenu"+(++messageMenuSerial);menu.hidden=true;menu.setAttribute("role","dialog");menu.setAttribute("aria-label","Report or block message");trigger.setAttribute("aria-controls",menu.id);
   const field=node("fieldset"),legend=node("legend","Report reason");field.append(legend);let reason="",busy=false;
   for(const [value,text] of [["spam","Spam"],["harassment","Harass"],["threat","Threat"],["sexual","Sexual"],["other","Other"]]){
    const choice=node("label"),radio=node("input");radio.type="radio";radio.name="reason"+messageMenuSerial;radio.value=value;radio.addEventListener("change",()=>{reason=value;report.disabled=busy||!reason;});choice.append(radio,node("span",text));field.append(choice);
   }
   const actions=node("div");actions.className="community-message-actions";
   const report=button("Report",async()=>{if(!reason||busy)return;const disclosure=mode==="private"&&!privateReportReviewAvailable?"Save this selected private message and reason for separately authorized review? No private reviewer is currently enabled.":"Send this message and selected reason to community moderators?";if(!confirm(disclosure))return;busy=true;report.disabled=true;block.disabled=true;
    try{await api(mode==="private"?"report":"report-public",{...(mode==="private"?{messageId:m.id,consent:true}:{feedId:m.feedId}),reason});closeMessageMenu(true);note(mode==="private"&&!privateReportReviewAvailable?"Private report saved. No private reviewer is currently enabled.":"Reported for review.");}
    finally{busy=false;report.disabled=!reason;block.disabled=false;}});
   report.disabled=true;
   const block=button("Block",async()=>{if(busy||!confirm("Block this sender?"))return;busy=true;report.disabled=true;block.disabled=true;try{if(memberPrivate&&profile&&m.handle)await api("block",{handle:m.handle});else await api("block-public",{feedId:m.feedId});closeMessageMenu();note("Sender blocked.");await switchView("global");}finally{busy=false;report.disabled=!reason;block.disabled=false;}});
   actions.append(report,block);menu.append(field,actions);heading.append(trigger);el.append(menu);
  }return el;
 }
 document.addEventListener("pointerdown",e=>{if(messageMenu&&!messageMenu.menu.contains(e.target)&&!messageMenu.trigger.contains(e.target))closeMessageMenu();});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&messageMenu){e.preventDefault();closeMessageMenu(true);}});
 function closeRevokedPrivateConversation(error,fromRead=false){
  if(view!=="private"||!peer||(![403,404].includes(error?.status)&&!(fromRead&&error?.status===429)))return false;
  clearThread();peer=null;$("conversation").hidden=true;$("globalPanel").append($("conversation"));$("privateEmpty").hidden=false;
  // No cached relationship info is authoritative after access was denied.
  $("privateRows").replaceChildren();
  if(error.status===429){note("Private conversation paused while access cannot be verified. Refresh after the limit resets.");return true;}
  note("This private conversation is no longer accessible.");void loadPrivateFriends().catch(handleError);
  return true;
 }
 async function loadMessages(before=null,checkOnly=false){
  if(!entitled()||!active||view==="members"||(view==="private"&&!peer)||read)return;
  const generation=epoch,mode=view,target=peer,controller=new AbortController();read=controller;
  try{
   const isDM=mode==="private";
   if($("exportPrivate"))$("exportPrivate").hidden=!isDM||!memberPrivate||!profile;
   $("conversationTitle").textContent=isDM?"Private conversation · "+publicId(target):"Global conversation";
   $("conversationNote").textContent=isDM?"Only you and this accepted friend can access this conversation. Messages expire after 30 days. "+(privateReportReviewAvailable?"Reporting shares only the selected message with authorized moderators.":"Private reports are retained for separately authorized review; none is enabled now."):"Global is public to visitors. Guest posts expire after 24 hours; member posts after 30 days. Sending publishes your message to Global.";
   $("message").placeholder=isDM?"Private message":"Message Global";$("message").maxLength=guest?1000:2000;
   const response=await api(isDM?"dm":"global",{...(isDM?{handle:target}:{}),...(before?{before}:{})},controller.signal);
   // Never render an older Global or private thread response into a different view.
   if(generation!==epoch||mode!==view||target!==peer||!active||read!==controller)return;
   if(checkOnly)return;
   closeMessageMenu();const elements=response.messages.map(m=>renderMessage(m,mode));
   if(before){const old=$("messages").scrollHeight;$("messages").prepend(...elements);$("messages").scrollTop+=$("messages").scrollHeight-old;olderLoaded=true;}
   else{$("messages").replaceChildren(...elements);olderLoaded=false;$("messages").scrollTop=$("messages").scrollHeight;}
   messageCursor=response.next;$("older").hidden=!messageCursor;$("composer").hidden=false;lockComposer(false);
   if(!response.messages.length&&!before)$("messages").append(node("p","No messages yet."));
  }catch(e){if(generation===epoch&&e.name!=="AbortError"){if(mode==="private"&&target===peer&&closeRevokedPrivateConversation(e,true))return;$("composer").hidden=true;handleError(e);}}
  finally{if(read===controller)read=null;}
 }
 async function switchView(mode){
  if(!active||!Object.hasOwn(tabs,mode))return;pendingView=mode;if(!entitled())return;
  if((!memberPrivate||guest)&&mode!=="global"){
   clearThread();view=mode;peer=null;setNav(mode);
   for(const id of ["directory","friends","profileCard","privateConversations","privateEmpty"])$(id).hidden=true;
   for(const key of ["members","private"])$(key+"Locked").hidden=mode!==key;
   $(mode+"LockedCopy").textContent=guest?"Verified DIAMOND ID is required for this feature. It is not yet enabled.":mode==="members"?"Member directory and friends are not yet enabled.":"Private messages and calls are not yet enabled.";
   $("composer").hidden=false;lockComposer(true);note(guest?"Guest · public Global only":"Verified member · regular browser tab");return;
  }
  if(guest&&mode!=="global"){note("Verified DIAMOND ID required.");return;}
  clearThread();view=mode;peer=null;setNav(mode);for(const key of ["members","private"])$(key+"Locked").hidden=true;$("directory").hidden=false;$("friends").hidden=false;$("privateConversations").hidden=false;$("profileCard").hidden=true;$("profileActions").replaceChildren();$("profileBody").replaceChildren();
  if(mode==="global"){$("globalPanel").append($("conversation"));$("conversation").hidden=false;lockComposer(false);await loadMessages();}
  if(mode==="members"){$("globalPanel").append($("conversation"));$("conversation").hidden=true;await Promise.all([loadDirectory(),loadFriends()]);}
  if(mode==="private"){$("conversation").hidden=true;$("globalPanel").append($("conversation"));$("privateEmpty").hidden=false;await loadPrivateFriends();}
 }
 function profileLink(label,handle,own=false){
  const action=()=>own?editProfile():openProfile(handle);
  const control=button(label,action);control.className="message-profile-link";
  control.setAttribute("aria-label",own?"View your Community profile":"View profile of "+label.replace(/ · .*$/,""));
  control.addEventListener("contextmenu",e=>{e.preventDefault();Promise.resolve(action()).catch(handleError);});
  return control;
 }
 function memberLink(m){
  const control=profileLink("",m.handle);control.className="member-card-link";control.setAttribute("aria-label","View profile of "+m.display_name);
  const avatar=node("span",m.display_name.trim().slice(0,1).toUpperCase()||"◇");avatar.className="member-card-avatar";avatar.setAttribute("aria-hidden","true");
  const words=node("span");words.append(node("strong",m.display_name),node("small",publicId(m.handle)));control.append(avatar,words);return control;
 }
 async function loadDirectory(after=null){
  const generation=epoch;const data=await api("directory",{prefix:$("prefix").value.trim(),after:after||""});if(view!=="members"||generation!==epoch)return;
  if(!after)$("memberRows").replaceChildren();
  for(const member of data.members){const row=node("div");row.className="row";row.append(memberLink(member));$("memberRows").append(row);}
  if(!data.members.length&&!after)$("memberRows").append(node("p","No discoverable members found."));
  memberCursor=data.next;$("membersMore").hidden=!memberCursor;
 }
 async function loadFriends(){
  const generation=epoch,data=await api("friends");if(view!=="members"||generation!==epoch)return;
  $("friendRows").replaceChildren();
  // Show actionable incoming requests before accepted/outgoing rows.
  const priority=m=>m.status==="pending"&&m.direction==="incoming"?0:m.status==="accepted"?1:2;
  for(const m of [...data.friends].sort((a,b)=>priority(a)-priority(b))){
   const row=node("div");row.className="row";row.append(memberLink(m),node("span",m.status==="accepted"?"Friend":m.direction+" request"));
   if(m.status==="pending"&&m.direction==="incoming")row.append(button("Accept",async()=>{await api("friend-accept",{handle:m.handle});await loadFriends();}));
   if(m.status==="accepted"){const message=button("Message",()=>openPrivate(m.handle));message.setAttribute("aria-label","Message "+m.display_name);row.append(message);}
   row.append(button(m.status==="accepted"?"Remove friend":m.direction==="incoming"?"Decline":"Cancel request",async()=>{await api("friend-remove",{handle:m.handle});closeMemberProfile();await loadFriends();}));$("friendRows").append(row);
  }
  if(!data.friends.length)$("friendRows").append(node("p","No friends or pending requests."));
  const blocked=await api("blocks");if(view!=="members"||generation!==epoch)return;$("blockRows").replaceChildren();
  for(const b of blocked.blocks){const row=node("div");row.className="row";row.append(node("strong",publicId(b.handle)),button("Unblock",async()=>{await api("unblock",{handle:b.handle});await loadFriends();}));$("blockRows").append(row);}
 }
 async function loadPrivateFriends(){
  const generation=epoch,data=await api("friends");if(view!=="private"||generation!==epoch)return;
  $("privateRows").replaceChildren();for(const friend of data.friends.filter(m=>m.status==="accepted")){
   const b=button(friend.display_name+" · "+publicId(friend.handle),()=>openPrivate(friend.handle));b.setAttribute("aria-pressed",String(peer===friend.handle));$("privateRows").append(b);
  }
  if(!$("privateRows").children.length)$("privateRows").append(node("p","No accepted friends yet."));
 }
 async function openPrivate(handle){
  if(!profile||!active)return;
  if(view!=="private")await switchView("private");
  clearThread();peer=null;$("conversation").hidden=true;$("privateEmpty").hidden=false;
  const generation=epoch;const data=await api("profile",{handle});
  if(view!=="private"||generation!==epoch)return;
  if(!data.canDM){note("Both members must enable private messages and accept the friendship.");return;}
  peer=data.profile.handle;$("privatePanel").append($("conversation"));$("conversation").hidden=false;$("privateEmpty").hidden=true;
  await Promise.all([loadPrivateFriends(),loadMessages()]);
 }
 async function openProfile(handle){
  if(!profile||!active)return;if(view!=="members")await switchView("members");
  const generation=epoch,serial=++profileSerial,data=await api("profile",{handle});if(view!=="members"||generation!==epoch||serial!==profileSerial)return;
  $("profileCard").hidden=false;const m=data.profile,r=data.relationship;
  const heading=node("div");heading.className="member-profile-identity";const avatar=node("span",m.display_name.trim().slice(0,1).toUpperCase()||"◇");avatar.className="member-profile-avatar";avatar.setAttribute("aria-hidden","true");const identity=node("div");identity.append(node("strong",m.display_name),node("p","Public ID: "+publicId(m.handle)),node("p",r?.status==="accepted"?"Friend":r?.status==="pending"?r.direction+" request":"Not friends"));heading.append(avatar,identity);$("profileBody").replaceChildren(heading);
  if(data.photoAvailable){
   const viewPhoto=button("View profile picture",async()=>{const response=await api("profile-photo",{handle});if(view!=="members"||generation!==epoch||serial!==profileSerial)return;if(!response.jpeg){note("This picture is no longer available.");return;}if(!/^[A-Za-z0-9+/=]{32,6700}$/.test(response.jpeg))return;const picture=node("img");picture.alt=m.display_name+"'s Community profile picture";picture.className="community-member-picture";picture.src="data:image/jpeg;base64,"+response.jpeg;const viewer=node("div");viewer.className="member-image-viewer";viewer.append(picture,button("Close picture",()=>{viewer.remove();viewPhoto.hidden=false;viewPhoto.focus();}));viewPhoto.hidden=true;$("profileBody").append(viewer);});
   $("profileBody").append(viewPhoto);
  }
  const actions=$("profileActions");actions.replaceChildren();
  if(!r)actions.append(button("Add friend",async()=>{await api("friend-request",{handle});await openProfile(handle);await loadFriends();}));
  if(r?.status==="pending"&&r.direction==="incoming")actions.append(button("Accept friend request",async()=>{await api("friend-accept",{handle});await openProfile(handle);await loadFriends();}));
  if(r)actions.append(button(r.status==="accepted"?"Remove friend":r.direction==="incoming"?"Decline":"Cancel request",async()=>{await api("friend-remove",{handle});await openProfile(handle);await loadFriends();}));
  const dm=button("Message",()=>openPrivate(handle));dm.disabled=!data.canDM;actions.append(dm);
  // No call control until actual transport, incoming-consent UI and media readiness are proven.
  const callHint=node("p","Voice and video calls are not yet available. You can exchange private messages with accepted friends.");callHint.className="call-readiness";actions.append(callHint);
  actions.append(button("Block",async()=>{if(confirm("Block "+publicId(handle)+"?")){await api("block",{handle});await switchView("global");}}));
  $("profileCard").scrollIntoView({block:"nearest"});
 }
 $("joinGuest").addEventListener("click",async()=>{if(!$("guestConsent").checked){note("Confirm public guest posting consent.");return;}try{await api("guest-session",{consent:true});await initialize();}catch(e){handleError(e);}});
 function openIdentity(){closeAccountMenu();note("Opening DIAMOND ID sign-in…");if(standalone)location.assign("/account.html");else tell("diamond-community:signin");}
 function syncAccountMenu(){if(!$("accountToggle"))return;$("accountMemberLabel").textContent=verifiedHandle||"DIAMOND ID";$("accountSignIn").hidden=Boolean(verifiedHandle);$("accountSignOut").hidden=!verifiedHandle;$("accountContinue").hidden=true;}
 function closeAccountMenu(){if(!$("accountToggle"))return;$("accountMenu").hidden=true;$("accountToggle").setAttribute("aria-expanded","false");}
 if($("accountToggle")){
 $("accountToggle").addEventListener("click",()=>{if(!$("accountMenu").hidden){closeAccountMenu();return;}syncAccountMenu();$("accountMenu").hidden=false;$("accountToggle").setAttribute("aria-expanded","true");$("accountMenu").querySelector("button:not([hidden])")?.focus();});
 $("accountSignIn").addEventListener("click",()=>{$("accountSignIn").hidden=true;$("accountContinue").hidden=false;$("accountContinue").focus();});
 $("accountContinue").addEventListener("click",openIdentity);
 $("accountSignOut").addEventListener("click",async()=>{closeAccountMenu();if(signingOut)return;signingOut=true;stopReconnect();hideAll();try{const r=await fetch(standalone?"/api/identity/account-logout":"/api/community-auth/logout",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json","x-diamond-community":"regular"},body:"{}",cache:"no-store"});if(!r.ok)throw Error("Sign-out could not be completed; this session expires shortly.");signingOut=false;await initialize();}catch(e){signingOut=false;$("access").hidden=false;note(e.message);}});
 document.addEventListener("click",e=>{if(!$("accountMenu").contains(e.target)&&!$("accountToggle").contains(e.target))closeAccountMenu();});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("accountMenu").hidden){closeAccountMenu();$("accountToggle").focus();}});
 }
 for(const id of ["signin","guestSignIn"])$(id).addEventListener("click",openIdentity);
 $("leaveGuest").addEventListener("click",async()=>{if(!confirm("Leave this guest session and remove your temporary public posts?"))return;try{await api("guest-leave",{removePosts:true});await initialize();}catch(e){handleError(e);}});
 $("refresh").addEventListener("click",()=>{if(!entitled())initialize();else if(!memberPrivate&&view!=="global")return;else if(view==="members")Promise.all([loadDirectory(),loadFriends()]).catch(handleError);else if(view==="private"&&!peer)loadPrivateFriends().catch(handleError);else loadMessages();});
 // Canvas implementations can add an sRGB ICC APP2 marker even though no
 // input metadata is preserved. Drop every APP/COM segment before the first
 // scan; the server still independently validates the bounded JPEG structure.
 function cleanPhotoJpeg(data){
  if(typeof data!=="string"||!data.startsWith("data:image/jpeg;base64,"))throw Error("Picture encoding unavailable.");
  const raw=atob(data.slice("data:image/jpeg;base64,".length));
  if(raw.length<16||raw.length>100000||raw.charCodeAt(0)!==255||raw.charCodeAt(1)!==216||raw.charCodeAt(raw.length-2)!==255||raw.charCodeAt(raw.length-1)!==217)throw Error("Invalid encoded picture.");
  let out=raw.slice(0,2),i=2;
  while(i<raw.length-2){const start=i;if(raw.charCodeAt(i++)!==255)throw Error("Invalid encoded picture.");while(raw.charCodeAt(i)===255)i++;
   const marker=raw.charCodeAt(i++);if(i+2>raw.length-2)throw Error("Invalid encoded picture.");const size=raw.charCodeAt(i)*256+raw.charCodeAt(i+1);
   if(size<2||i+size>raw.length-2)throw Error("Invalid encoded picture.");
   if(marker===218)return "data:image/jpeg;base64,"+btoa(out+raw.slice(start));
   if(!(marker>=224&&marker<=239)&&marker!==254)out+=raw.slice(start,i+size);
   i+=size;
  }
  throw Error("Invalid encoded picture.");
 }
 async function cropProfilePhoto(file){
  if(!file||file.size>5*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Choose a JPG, PNG or WebP picture up to 5 MB.");
  let bitmap,source,objectURL;
  try{
   if(typeof createImageBitmap==="function"){try{bitmap=await createImageBitmap(file);}catch{}}
   if(bitmap)source=bitmap;
   else{objectURL=URL.createObjectURL(file);const image=new Image();await new Promise((ok,bad)=>{image.onload=ok;image.onerror=()=>bad(Error("Could not open this picture."));image.src=objectURL;});source=image;}
   const width=source.naturalWidth||source.width,height=source.naturalHeight||source.height;
   if(!width||!height||width*height>24000000)throw Error("Choose a smaller picture.");
   const c=node("canvas");c.width=c.height=160;const ctx=c.getContext("2d",{alpha:false});ctx.fillStyle="#211a16";ctx.fillRect(0,0,160,160);const sz=Math.min(width,height);ctx.drawImage(source,(width-sz)/2,(height-sz)/2,sz,sz,0,0,160,160);
   for(const quality of [.72,.6,.48,.36,.24,.16]){const v=cleanPhotoJpeg(c.toDataURL("image/jpeg",quality));if(v.length<=6723)return v;}
   throw Error("This picture is too detailed; choose a simpler photo.");
  }finally{bitmap?.close();if(objectURL)URL.revokeObjectURL(objectURL);}
 }
 if($("profilePhotoFile")){
  $("profilePhotoFile").addEventListener("change",async()=>{const file=$("profilePhotoFile").files[0],stamp=++photoSerial;photoDraft=null;$("profilePhotoSave").disabled=true;$("profilePhotoPreview").hidden=true;$("profilePhotoConsent").checked=false;if(!file)return;try{const data=await cropProfilePhoto(file);if(stamp!==photoSerial||!active||!profile||document.hidden)return;photoDraft=data;$("profilePhotoPreview").src=data;$("profilePhotoPreview").hidden=false;}catch(e){note(e.message);}});
  $("profilePhotoCurrent").addEventListener("click",async()=>{if(!photoEnabled||!profile||!active)return;clearPhotoDraft();const stamp=++photoSerial;try{const r=await api("profile-photo",{handle:profile.handle});if(stamp!==photoSerial||!active||!profile||$("profileForm").hidden||document.hidden)return;if(!r.jpeg){note("No Community picture is shared yet.");return;}if(!/^[A-Za-z0-9+/=]{32,6700}$/.test(r.jpeg))return;$("profilePhotoPreview").src="data:image/jpeg;base64,"+r.jpeg;$("profilePhotoPreview").hidden=false;note("Your current Community profile picture.");}catch(e){handleError(e);}});
  $("profilePhotoConsent").addEventListener("change",()=>{$("profilePhotoSave").disabled=!photoDraft||!$("profilePhotoConsent").checked;});
  $("profilePhotoSave").addEventListener("click",async()=>{if(!photoDraft||!$("profilePhotoConsent").checked||!photoEnabled||!profile)return;try{await api("profile-photo-save",{jpeg:photoDraft.slice("data:image/jpeg;base64,".length),consent:true});clearPhotoDraft();note("Community profile picture saved.");}catch(e){handleError(e);}});
  $("profilePhotoRemove").addEventListener("click",async()=>{if(!photoEnabled||!profile||!confirm("Remove your Community profile picture? Your DIAMOND account picture is unchanged."))return;try{await api("profile-photo-remove");clearPhotoDraft();note("Community profile picture removed.");}catch(e){handleError(e);}});
 }
 $("profileForm").addEventListener("submit",async e=>{e.preventDefault();try{const data=await api("activate",{displayName:$("displayName").value,discoverable:memberPrivate?$("discoverable").checked:false,dmAllowed:memberPrivate?$("dmAllowed").checked:false,consent:$("consent").checked});profile=data.profile;showWorkspace();note("Community profile saved.");await switchView("global");}catch(err){handleError(err);}});
 $("cancelProfile").addEventListener("click",()=>{showWorkspace();switchView("global").catch(handleError);});
 $("showSettings").addEventListener("click",editProfile);
 for(const [mode,id] of Object.entries(tabs))$(id).addEventListener("click",()=>switchView(mode).catch(handleError));
 $("memberNavigation").addEventListener("keydown",e=>{
  if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
  const modes=Object.keys(tabs).filter(m=>!$(tabs[m]).disabled),i=modes.indexOf(view);
  const next=e.key==="Home"?0:e.key==="End"?modes.length-1:(i+(e.key==="ArrowRight"?1:modes.length-1))%modes.length;
  e.preventDefault();$(tabs[modes[next]]).focus();switchView(modes[next]).catch(handleError);
 });
 $("directorySearch").addEventListener("submit",e=>{e.preventDefault();loadDirectory().catch(handleError);});
 $("membersMore").addEventListener("click",()=>{if(memberCursor)loadDirectory(memberCursor).catch(handleError);});
 $("older").addEventListener("click",()=>{if(messageCursor)loadMessages(messageCursor);});
 function composingAllowed(){return active&&entitled()&&view!=="members"&&(view!=="private"||!!peer)&&!$("composer").hidden&&!sending;}
 function canSendMessage(){return composingAllowed()&&Boolean($("message").value.trim());}
 function closeComposerPopovers(){
  composerControl?.close();plusControl?.close();$("emojiPicker").hidden=true;$("composerGuidelines").hidden=true;
 }
 function refreshComposerActions(){composerControl?.refreshActions();plusControl?.refreshActions();}
 async function submitMessage(){
  if(!canSendMessage())return;
  const text=$("message").value.trim(),mode=view,target=peer,generation=epoch;
  closeComposerPopovers();sending=true;refreshComposerActions();try{
   await api(mode==="private"?"send-dm":"send-global",{text,...(mode==="private"?{handle:target}:{}),...(guest?{consent:true}:{})});
   if(generation===epoch&&mode===view&&target===peer){$("message").value="";if(read){read.abort();read=null;}await loadMessages();}
  }catch(err){if(generation===epoch&&!(mode==="private"&&target===peer&&closeRevokedPrivateConversation(err)))handleError(err);}finally{sending=false;refreshComposerActions();}
 }
 function chooseEmoji(){
  if(!composingAllowed())return;
  $("composerGuidelines").hidden=true;$("emojiPicker").hidden=false;$("emojiChoices").querySelector("button")?.focus();
 }
 function openGuidelines(){
  if(!composingAllowed())return;
  $("emojiPicker").hidden=true;$("composerGuidelines").hidden=false;$("closeGuidelines").focus();
 }
 function insertEmoji(value){
  const draft=$("message");if(!composingAllowed())return;
  const start=draft.selectionStart??draft.value.length,end=draft.selectionEnd??start;
  if(draft.value.length-(end-start)+value.length>draft.maxLength){note("Message is at its character limit.");return;}
  draft.setRangeText(value,start,end,"end");$("emojiPicker").hidden=true;draft.focus();refreshComposerActions();
 }
 for(const emoji of ["😊","😂","❤️","👍","👋","💎","✨","🎉","🙏","🔥","🤝","💬","😎","💛","✅"])$("emojiChoices").append(button(emoji,()=>insertEmoji(emoji)));
 $("closeEmoji").addEventListener("click",()=>{$("emojiPicker").hidden=true;$("message").focus();});
 $("closeGuidelines").addEventListener("click",()=>{$("composerGuidelines").hidden=true;$("message").focus();});
 for(const id of ["emojiPicker","composerGuidelines"])$(id).addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();$(id).hidden=true;$("message").focus();}});
 $("message").addEventListener("input",refreshComposerActions);
 $("composer").addEventListener("submit",e=>{e.preventDefault();void submitMessage();});
 function mountSocialComposer(){
  const shared=window.DiamondComposer,draft=$("message");
  if(!shared?.mount||!shared?.mountPlus){
   // Safe text transport remains available if the canonical asset failed to load.
   $("composerPlusFallback")?.addEventListener("click",chooseEmoji);draft.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();void submitMessage();}});return;
  }
  const options=[{id:"send",label:"Send message",description:"Send this text to the current conversation"},{id:"emoji",label:"Emoji",description:"Insert an emoji into your draft"},{id:"guidelines",label:"Community guidelines",description:"Public posting, message reporting and blocking"}];
  const plus=[{id:"emoji",label:"Emoji",description:"Insert a text emoji"},{id:"guidelines",label:"Community guidelines",description:"Read posting and reporting guidance"}];
  const action=id=>{if(id==="send")return submitMessage();if(id==="emoji")return chooseEmoji();if(id==="guidelines")return openGuidelines();};
  composerControl=shared.mount({container:$("composerOptions"),draft,idPrefix:"socialDiamond",variant:"host-actions",brandLogo:"https://diamondsite.pages.dev/assets/diamondsite-tab.gif",menuLabel:"Open DiamondSite message options",actions:options,onAction:action,isActionAllowed:id=>id==="send"?canSendMessage():composingAllowed()&&["emoji","guidelines"].includes(id),onSend:submitMessage,canSend:canSendMessage,allowModes:false,allowVoice:false,allowScreen:false,status});
  plusControl=shared.mountPlus({container:$("composerPlus"),idPrefix:"socialPlus",actions:plus,onAction:action,isActionAllowed:id=>composingAllowed()&&["emoji","guidelines"].includes(id),status});
  plusControl.refs.launcher.textContent="+";plusControl.refs.launcher.setAttribute("aria-label","Open message options");plusControl.refs.launcher.title="Message options";plusControl.refs.menu.setAttribute("aria-label","Message options");
  refreshComposerActions();
 }
 mountSocialComposer();
 window.addEventListener("message",event=>{
  if(event.origin!==location.origin||event.source!==parent||!embedded||typeof event.data?.type!=="string")return;
  if(event.data.type==="diamond-community:active"){
   const next=event.data.active===true;if(!next){active=false;resumePending=false;stopReconnect();hideAll();note("Member tab paused.");return;}
   if(!active){active=true;if(document.hidden||pageSuspended)resumePending=true;else void initialize();}
  }else if(event.data.type==="diamond-community:account-menu"&&active){if($("accountMenu")?.hidden)$("accountToggle")?.click();if(!$("accountMenu")?.hidden)parent.postMessage({type:"diamond-community:account-menu-open"},location.origin);}
  else if(event.data.type==="diamond-community:view"&&active&&Object.hasOwn(tabs,event.data.view)){pendingView=event.data.view;if(entitled()&&view!==pendingView)switchView(pendingView).catch(handleError);}
  else if(event.data.type==="diamond-community:global"&&active) switchView("global").catch(handleError);
  else if(event.data.type==="diamond-community:auth"&&active)initialize();
  else if(event.data.type==="diamond-community:signedout"&&active)initialize();
  else if(event.data.type==="diamond-community:notice")note(String(event.data.message||"Member service unavailable."));
 });
 // A cached document retains only the parent's activation bit, never account
 // data. Resume exactly once when both visibility and the page lifecycle allow,
 // regardless of visibilitychange/pageshow ordering. A parent pause still wins.
 function suspendCommunity(){resumePending=true;stopReconnect();hideAll();closeAccountMenu();if(standalone)active=false;}
 function resumeCommunity(){if(!resumePending||document.hidden||pageSuspended||signingOut)return;if(standalone)active=true;if(!active)return;resumePending=false;if(!reconnectController&&reconnectTimer===null&&!entitled())void initialize();}
 document.addEventListener("visibilitychange",()=>{if(document.hidden)suspendCommunity();else resumeCommunity();});
 window.addEventListener("pagehide",()=>{pageSuspended=true;suspendCommunity();});
 window.addEventListener("pageshow",event=>{if(!event.persisted)return;pageSuspended=false;resumeCommunity();});
 setInterval(()=>{
  if(!active||!entitled()||document.hidden||view==="members")return;
  if(view==="private"&&peer&&(olderLoaded||messageMenu)){void loadMessages(null,true);return;}
  if(!olderLoaded&&!messageMenu)void loadMessages();
 },30000);
 if($("moderationButton"))$("moderationButton").addEventListener("click",()=>void (async()=>{
  if(!(moderator||privateModerator)||!profile)return;
  const panel=$("moderationPanel"),rows=$("moderationRows");panel.hidden=!panel.hidden;rows.replaceChildren();if(panel.hidden)return;
  const sections=[...(moderator?[{label:"Public reports",action:"public-moderation",isPrivate:false}]:[]),...(privateModerator?[{label:"Private message reports · selected message only",action:"moderation",isPrivate:true}]:[])];
  for(const section of sections){
   const result=await api(section.action+"-list");if(!profile||!active||document.hidden)return;
   rows.append(node("h3",section.label));
   for(const r of result.reports||[]){
    const box=node("article");
    box.append(node("strong",section.isPrivate?publicId(r.handle):r.public_sender),node("p",r.body),node("span",r.reason),button("Hide reported message",async()=>{if(confirm("Hide this selected reported "+(section.isPrivate?"private":"public")+" message?")){await api(section.action+"-hide",{reportId:r.id});box.remove();note("Reported message hidden.");await loadMessages();}}),button("Mark reviewed",async()=>{await api(section.action+"-review",{reportId:r.id});box.remove();note("Report reviewed.");}));
    rows.append(box);
   }
   if(!result.reports?.length)rows.append(node("p","No reports awaiting review."));
  }
 })().catch(handleError));
 if(standalone){active=!document.hidden;if(active)initialize();}else if(embedded)tell("diamond-community:ready");else{note("Open DiamondSite Chat in the regular DiamondSite browser workspace.");$("access").hidden=false;$("signin").hidden=true;$("joinGuest").hidden=true;}
})();
