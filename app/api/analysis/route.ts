import { z } from "zod";
import { endpoint,json,authorize } from "@/lib/api";
import { loadGraph,loadVulnerability } from "@/lib/data";
import { priorities,route } from "@/lib/graph";
export const dynamic="force-dynamic";
export async function GET(request:Request){return endpoint(async()=>{
 const q=new URL(request.url).searchParams;const kind=z.enum(["vulnerability","priority","route"]).parse(q.get("kind"));
 const mode=z.enum(["confirmed","estimated"]).parse(q.get("mode")??"confirmed");
 if(kind==="vulnerability")return json(await loadVulnerability());
 await authorize(undefined,kind==="priority");
 const data=await loadGraph();
 if(kind==="priority")return json(priorities(data,mode));
 const point=z.object({latitude:z.coerce.number().min(-90).max(90),longitude:z.coerce.number().min(-180).max(180)});
 return json(route(data,mode,point.parse({latitude:q.get("fromLat"),longitude:q.get("fromLng")}),point.parse({latitude:q.get("toLat"),longitude:q.get("toLng")})));
});}
