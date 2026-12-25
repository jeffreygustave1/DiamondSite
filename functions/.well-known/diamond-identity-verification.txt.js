// A completed first-party ownership challenge cannot be reused. This exact
// path intentionally returns no old nonce and must not cache its response.
export const onRequest=()=>new Response(null,{status:410,headers:{"cache-control":"no-store, max-age=0","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
