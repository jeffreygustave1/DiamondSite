import {profilePhotoRequest} from '../_profile_photo.mjs';
export const onRequest=({request,env})=>profilePhotoRequest(request,env);
