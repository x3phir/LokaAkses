import { z } from "zod";
import { ApiError,authorize,checkDb,endpoint,json } from "@/lib/api";
import { serviceClient,serverClient } from "@/lib/supabase/server";
export async function GET(){return endpoint(async()=>{
 await authorize(undefined,true);const db=await serverClient();const {data,error}=await db.from("profiles").select("id,display_name,role,is_active,must_change_password,created_at").eq("role","responder").order("created_at",{ascending:false});checkDb(error);return json(data);
});}
export async function POST(request:Request){return endpoint(async()=>{
 const actor=await authorize(request,true);const input=z.object({display_name:z.string().trim().min(2).max(150),email:z.string().email()}).parse(await request.json());
 const db=serviceClient();const password=crypto.randomUUID()+"aA!";
 const {data,error}=await db.auth.admin.createUser({email:input.email,password,email_confirm:true});
 if(error||!data.user)throw new ApiError(400,"Akun tidak dapat dibuat. Periksa email dan konfigurasi layanan.");
 const saved=await db.from("profiles").insert({id:data.user.id,display_name:input.display_name,role:"responder",must_change_password:true});
 if(saved.error){await db.auth.admin.deleteUser(data.user.id);checkDb(saved.error);}
 const audit=await db.from("audit_logs").insert({actor_id:actor.id,action:"user.create",entity_type:"profile",entity_id:data.user.id});checkDb(audit.error);
 return json({password,id:data.user.id},201);
});}
export async function PATCH(request:Request){return endpoint(async()=>{
 const actor=await authorize(request,true);const input=z.object({id:z.string().uuid(),action:z.enum(["activate","deactivate","reset"])}).parse(await request.json());const db=serviceClient();
 const {data:target,error}=await db.from("profiles").select("role").eq("id",input.id).single();checkDb(error);
 if(!target||target.role!=="responder"||input.id===actor.id)throw new ApiError(403,"Aksi ini hanya berlaku untuk akun relawan.");
 let password:string|undefined;
 if(input.action==="reset"){
  checkDb((await db.from("profiles").update({must_change_password:true}).eq("id",input.id)).error);
  password=crypto.randomUUID()+"aA!";const reset=await db.auth.admin.updateUserById(input.id,{password});checkDb(reset.error);
 }else checkDb((await db.from("profiles").update({is_active:input.action==="activate"}).eq("id",input.id)).error);
 checkDb((await db.from("audit_logs").insert({actor_id:actor.id,action:`user.${input.action}`,entity_type:"profile",entity_id:input.id})).error);
 return json({ok:true,password});
});}
