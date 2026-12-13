import { authorize,checkDb,endpoint,json } from "@/lib/api";
import { serverClient } from "@/lib/supabase/server";
export async function GET(request:Request){return endpoint(async()=>{
 await authorize(undefined,true);const q=new URL(request.url).searchParams;const page=Math.max(0,Number(q.get("page"))||0);const db=await serverClient();
 const {data,error,count}=await db.from("audit_logs").select("*",{count:"exact"}).order("created_at",{ascending:false}).range(page*50,page*50+49);checkDb(error);return json({rows:data,total:count,page});
});}
