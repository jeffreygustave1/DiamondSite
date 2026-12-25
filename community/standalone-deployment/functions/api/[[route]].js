// Review-only Pages wrapper; no project currently points at this directory.
import {standaloneRequest} from "../../../standalone-api.mjs";
export const onRequest=({request,env})=>standaloneRequest(request,env);
