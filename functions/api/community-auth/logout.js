import {sharedCommunityLogout} from "../_shared_community_account.mjs";
export const onRequest=({request,env})=>sharedCommunityLogout(request,env);
