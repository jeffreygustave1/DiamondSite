import {sharedCommunityStatus} from "../_shared_community_account.mjs";
export const onRequest=({request,env})=>sharedCommunityStatus(request,env);
