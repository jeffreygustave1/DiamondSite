import {publicRequest} from './_community_release.mjs';
import {communityAccount} from './_community_account.mjs';
export const onRequest=({request,env})=>publicRequest(request,env,{origin:'https://diamondsite.pages.dev',memberSession:communityAccount});
