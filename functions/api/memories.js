const headers = {"Cache-Control":"no-store"};
// Guest memory is not a member identity. Never query or write legacy records.
export async function onRequestGet(){return Response.json({memories:[],workspace:"guest",memoryAvailable:false}, {headers});}
export async function onRequestDelete(){return Response.json({cleared:false,workspace:"guest",memoryAvailable:false,error:"Saved memories require a verified DiamondChat member account."},{status:403,headers});}
