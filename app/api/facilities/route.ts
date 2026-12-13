import { authorize,checkDb,endpoint,json } from "@/lib/api";
import { invalidateGraphCache } from "@/lib/data";
import { serverClient } from "@/lib/supabase/server";
import { facilitySchema } from "@/lib/validation";
export async function POST(request:Request){return endpoint(async()=>{
 await authorize(request,true);const payload=facilitySchema.parse(await request.json());const db=await serverClient();
 const {data,error}=await db.rpc("save_facility",{payload});checkDb(error);
 invalidateGraphCache();
 return json({id:data});
});}
