import {accountRequest} from "./account-only-bff.mjs";
import {communityRequest} from "../functions/api/_community.mjs";
import {identityRequest,ORIGIN} from "./oauth-bff.mjs";
// Explicit deployment wrapper: no browser token bridge, no cross-origin credentials.
export function standaloneRequest(request,env,fetchImpl=fetch){
 const u=new URL(request.url);
 if(u.origin!==ORIGIN)return Response.json({error:"Unknown application origin."},{status:403});
 if(u.pathname.startsWith("/api/identity/account-"))return accountRequest(request,env,fetchImpl);
 if(u.pathname.startsWith("/api/identity/"))return identityRequest(request,env,fetchImpl);
 if(u.pathname==="/api/community")return communityRequest(request,{...env,COMMUNITY_REQUIRE_BFF:"true"},fetchImpl);
 return Response.json({error:"Not found."},{status:404});
}
