// Fail closed. The exact verified DIAMOND ID account and chat BFF belongs to the
// canonical Site Chat origin; no cross-origin token handoff or guest session.
export const onRequest=()=>Response.json({error:"Open Diamond Site Chat and sign in with your verified DIAMOND ID."},{status:403,headers:{"cache-control":"no-store","x-content-type-options":"nosniff"}});
