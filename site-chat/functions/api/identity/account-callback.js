import {accountRequest} from "../../../account-only-bff.mjs";
export const onRequest=({request,env})=>accountRequest(request,env);
