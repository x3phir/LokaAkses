import { z } from "zod";
import { ApiError,authorize,checkDb,endpoint,json } from "@/lib/api";
import { isConfigured,serverClient,serviceClient } from "@/lib/supabase/server";
export async function GET(){return endpoint(async()=>{const profile=await authorize(undefined,false,true);return json(profile);});}
export async function POST(request:Request){return endpoint(async()=>{
 if(request.headers.get("origin")!==new URL(request.url).origin)throw new ApiError(403,"Asal permintaan tidak diizinkan.");
 if(!isConfigured())throw new ApiError(503,"Layanan akun belum terhubung.");
 const body=await request.json();const action=z.enum(["login","logout","password"]).parse(body.action);const db=await serverClient();
 if(action==="login"){
  const input=z.object({email:z.string().email(),password:z.string().min(1).max(200)}).parse(body);
  const {error}=await db.auth.signInWithPassword(input);
  if(error)throw new ApiError(401,"Email atau kata sandi tidak sesuai, atau akses sementara dibatasi.");
  try {const profile=await authorize(undefined,false,true);return json({redirect:profile.must_change_password?"/ganti-sandi":profile.role==="admin"?"/koordinator/verifikasi":"/relawan/pemeriksaan"});}
  catch(error){await db.auth.signOut();throw error;}
 }
 if(action==="logout"){await db.auth.signOut();return json({redirect:"/"});}
 const profile=await authorize(request,false,true);
 const password=z.string().min(12,"Gunakan minimal 12 karakter").max(200).parse(body.password);
 const {error}=await db.auth.updateUser({password});
 if(error)throw new ApiError(400,"Kata sandi tidak dapat diubah. Gunakan sandi baru atau masuk ulang.");
 const admin=serviceClient();const saved=await admin.from("profiles").update({must_change_password:false}).eq("id",profile.id);checkDb(saved.error);
 return json({redirect:"/"});
});}
