import { openDB } from "idb";
import type { GraphData, InspectionRequest } from "./domain";
import { request } from "./client";
export type QueuedReport = { client_uuid:string; owner_id:string; fields:Record<string,string>; photo:File|null; error?:string; created_at:string };
const database=()=>openDB("lokaakses-v1",1,{upgrade(db){db.createObjectStore("cache");db.createObjectStore("reports",{keyPath:"client_uuid"});}});
export async function cacheGraph(data:GraphData){const db=await database();await db.put("cache",{...data,facilities:data.facilities.filter(f=>f.is_active)},"public-graph");}
export async function cachedGraph():Promise<GraphData|undefined>{return (await database()).get("cache","public-graph");}
export async function cacheInspections(rows:InspectionRequest[]){const db=await database();await db.put("cache",{rows,cached_at:new Date().toISOString()},"field-inspections");}
export async function cachedInspections():Promise<{rows:InspectionRequest[];cached_at:string}|undefined>{return (await database()).get("cache","field-inspections");}
export async function queuedReports(owner:string):Promise<QueuedReport[]>{const rows=await (await database()).getAll("reports");return rows.filter((r:QueuedReport)=>r.owner_id===owner);}
export async function enqueue(item:QueuedReport){const db=await database();const tx=db.transaction("reports","readwrite");const rows:QueuedReport[]=await tx.store.getAll();if(rows.filter(r=>r.owner_id===item.owner_id).length>=20)throw new Error("Antrean penuh (20 laporan). Kirim atau hapus laporan tersimpan terlebih dahulu.");await tx.store.put(item);await tx.done;window.dispatchEvent(new Event("queue-changed"));}
export async function removeQueued(id:string){await(await database()).delete("reports",id);window.dispatchEvent(new Event("queue-changed"));}
export function reportForm(item:Pick<QueuedReport,"fields"|"photo">){const form=new FormData();Object.entries(item.fields).forEach(([key,value])=>form.set(key,value));if(item.photo)form.set("photo",item.photo);return form;}
let running=false;
export async function syncQueue(owner:string){
 if(running||!navigator.onLine)return;running=true;
 try{
  const session=await request<{id:string}>("/api/auth");if(session.id!==owner)return;
  for(const row of await queuedReports(owner)){
   try{await request("/api/reports",{method:"POST",body:reportForm(row)});await removeQueued(row.client_uuid);}
   catch(error){row.error=error instanceof Error?error.message:"Pengiriman gagal";await(await database()).put("reports",row);window.dispatchEvent(new Event("queue-changed"));break;}
  }
 }finally{running=false;}
}
