import {onRequestGet as publicSearch} from "./search.js";

// Private queries use a POST body and are never recorded in DiamondSite's local
// index, member history, or D1. The upstream public providers still receive the
// query; this is not a promise about network/platform/provider logging.
const headers={"Cache-Control":"private, no-store, max-age=0","Pragma":"no-cache","X-Content-Type-Options":"nosniff"};
export async function onRequestPost({request}){
  const origin=request.headers.get("Origin");
  if(origin&&origin!==new URL(request.url).origin)return Response.json({error:"Private search requires the DiamondSite origin."},{status:403,headers});
  if(!request.headers.get("Content-Type")?.includes("application/json"))return Response.json({error:"Use JSON."},{status:415,headers});
  let data;try{const raw=await request.text();if(raw.length>1500)throw Error("oversize");data=JSON.parse(raw)}catch{return Response.json({error:"Invalid private search."},{status:400,headers})}
  const query=String(data?.q||"").trim().slice(0,180);
  if(!query)return Response.json({error:"Enter a search term."},{status:400,headers});
  const target=new URL("/api/search",request.url);
  target.searchParams.set("q",query);target.searchParams.set("kind","web");
  try{
    const response=await publicSearch({request:new Request(target.toString(),{method:"GET",credentials:"omit",cache:"no-store"}),env:{}});
    return new Response(response.body,{status:response.status,headers:{...headers,"Content-Type":"application/json; charset=utf-8"}});
  }catch{return Response.json({error:"Public sources are temporarily unavailable."},{status:502,headers})}
}
export function onRequestGet(){return Response.json({error:"Use private POST search."},{status:405,headers})}
