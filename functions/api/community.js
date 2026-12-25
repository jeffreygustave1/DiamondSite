// DiamondSite embedded Global: guests only; verified member sign-in uses exact Site Chat BFF origin.
import {publicRequest} from './_community_release.mjs';
export const onRequest=({request,env})=>publicRequest(request,env,{origin:'https://diamondsite.pages.dev'});
