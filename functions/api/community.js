import {publicRequest} from './_community_release.mjs';
import {sharedCommunityAccount} from './_shared_community_account.mjs';
export const onRequest=({request,env})=>publicRequest(request,env,{origin:'https://diamondsite.pages.dev',memberSession:sharedCommunityAccount});
