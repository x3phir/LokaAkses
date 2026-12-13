import type { AccessStatus, FacilityType, GraphData, Mode, Point, RoadEdge, Village } from "./domain";
import { freshness } from "./domain";

type Step = { node: number; edge: RoadEdge };
type Paths = { distances: Map<number, number>; next: Map<number, Step>; facility: Map<number, number> };
export type VillageAccess = Village & { status: AccessStatus; baseline_m: number | null; current_m: number | null; detour_m: number | null; baseline_minutes: number | null; current_minutes: number | null; facility_id: number | null; baseline_edges: number[]; route_edges: number[]; blocked_edges: number[] };
export type Analysis = { available: boolean; reason: string | null; mode: Mode; villages: VillageAccess[]; blocked: number[]; confirmed: number[]; hazard: number[]; impacted_facilities: number[]; summary: Record<AccessStatus, number> };
const speeds: Record<string, number> = { trunk: 60, primary: 50, secondary: 40, tertiary: 30, unclassified: 25, residential: 20 };

class Heap {
  items: [number, number][] = [];
  push(item: [number, number]) {
    let i = this.items.push(item) - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (this.items[p][0] <= item[0]) break; this.items[i] = this.items[p]; i = p; }
    this.items[i] = item;
  }
  pop() {
    const first = this.items[0]; const last = this.items.pop()!;
    if (this.items.length) {
      let i = 0;
      while (i * 2 + 1 < this.items.length) {
        let c = i * 2 + 1;
        if (c + 1 < this.items.length && this.items[c + 1][0] < this.items[c][0]) c++;
        if (this.items[c][0] >= last[0]) break;
        this.items[i] = this.items[c]; i = c;
      }
      this.items[i] = last;
    }
    return first;
  }
}
function adjacency(data: GraphData, blocked: Set<number>) {
  const adj = new Map<number, Step[]>(data.nodes.map(n => [n.id, []]));
  for (const edge of data.edges) {
    if (blocked.has(edge.id)) continue;
    adj.get(edge.source_node)?.push({ node: edge.target_node, edge });
    adj.get(edge.target_node)?.push({ node: edge.source_node, edge });
  }
  return adj;
}
function dijkstra(data: GraphData, blocked: Set<number>, sources?: { node: number; id: number }[]): Paths {
  const adj = adjacency(data, blocked);
  const distances = new Map<number, number>(); const next = new Map<number, Step>(); const facility = new Map<number, number>();
  const queue = new Heap();
  const seeds = sources ?? data.facilities.filter(f => f.is_active && f.nearest_node_id !== null).map(f => ({ node: f.nearest_node_id!, id: f.id }));
  for (const s of [...seeds].sort((a,b) => a.id-b.id)) {
    if (!adj.has(s.node) || distances.has(s.node)) continue;
    distances.set(s.node, 0); facility.set(s.node, s.id); queue.push([0,s.node]);
  }
  while (queue.items.length) {
    const [distance, node] = queue.pop();
    if (distance !== distances.get(node)) continue;
    for (const step of adj.get(node) ?? []) {
      const candidate = distance + step.edge.length_m;
      if (candidate >= (distances.get(step.node) ?? Infinity)) continue;
      distances.set(step.node, candidate); next.set(step.node, { node, edge: step.edge });
      facility.set(step.node, facility.get(node)!); queue.push([candidate, step.node]);
    }
  }
  return { distances, next, facility };
}
function trace(paths: Paths, node: number | null) {
  const edges: RoadEdge[] = []; const seen = new Set<number>();
  while (node !== null && paths.next.has(node) && !seen.has(node)) {
    seen.add(node); const step = paths.next.get(node)!; edges.push(step.edge); node = step.node;
  }
  return edges;
}
export function blockedEdges(data: GraphData, mode: Mode, now = Date.now()) {
  // Offline clients recompute this, so expired hazards never remain in the graph.
  const valid = data.snapshots.filter(s => s.endpoint_key !== "earthquake").every(s => !freshness(s, now).expired);
  const hazard = valid && data.snapshots.length ? data.hazard_edges : [];
  return { hazard, confirmed: data.confirmed_edges, blocked: new Set([...data.confirmed_edges, ...(mode === "estimated" ? hazard : [])]) };
}
export function analyze(data: GraphData, mode: Mode, override?: Set<number>): Analysis {
  const overlay = blockedEdges(data, mode); const blocked = override ?? overlay.blocked;
  const usable = data.facilities.some(f => f.is_active && f.nearest_node_id !== null && data.nodes.some(n => n.id === f.nearest_node_id));
  const summary = { NORMAL: 0, DETOUR: 0, ISOLATED: 0, UNKNOWN: 0 };
  if (!usable) return { available: false, reason: "Belum ada fasilitas vital aktif yang terhubung ke jaringan jalan.", mode, villages: [], summary, blocked: [...blocked], confirmed: overlay.confirmed, hazard: overlay.hazard, impacted_facilities: [] };
  const baseline = dijkstra(data, new Set()); const current = dijkstra(data, blocked);
  const impactedFacSet = new Set<number>();
  const villages = data.villages.map(v => {
    const d0 = v.nearest_node_id === null ? undefined : baseline.distances.get(v.nearest_node_id);
    const d1 = v.nearest_node_id === null ? undefined : current.distances.get(v.nearest_node_id);
    const status: AccessStatus = d0 === undefined ? "UNKNOWN" : d1 === undefined ? "ISOLATED" : d1-d0 > 1 ? "DETOUR" : "NORMAL";
    summary[status]++;
    const e0 = trace(baseline,v.nearest_node_id); const e1 = d1 === undefined ? [] : trace(current,v.nearest_node_id);
    const minutes = (edges: RoadEdge[]) => edges.reduce((a,e) => a + e.length_m / 1000 / speeds[e.highway_type] * 60,0);
    const curFac = v.nearest_node_id === null ? null : (current.facility.get(v.nearest_node_id) ?? null);
    const baseFac = v.nearest_node_id === null ? null : (baseline.facility.get(v.nearest_node_id) ?? null);
    if (status === "ISOLATED" || status === "DETOUR") {
      if (baseFac !== null) impactedFacSet.add(baseFac);
      if (curFac !== null) impactedFacSet.add(curFac);
    }
    return { ...v, status, baseline_m: d0 ?? null, current_m: d1 ?? null, detour_m: d0 === undefined || d1 === undefined ? null : Math.max(0,d1-d0), baseline_minutes: d0 === undefined ? null : minutes(e0), current_minutes: d1 === undefined ? null : minutes(e1), facility_id: curFac ?? baseFac, baseline_edges: e0.map(e=>e.id), route_edges: e1.map(e=>e.id), blocked_edges: e0.filter(e=>blocked.has(e.id)).map(e=>e.id) };
  });
  if (blocked.size > 0) {
    const baseMain = mainComponent(data, new Set());
    const curMain = mainComponent(data, blocked);
    const blockedNodes = new Set<number>();
    for (const edge of data.edges) {
      if (blocked.has(edge.id)) {
        blockedNodes.add(edge.source_node);
        blockedNodes.add(edge.target_node);
      }
    }
    for (const f of data.facilities) {
      if (!f.is_active || f.nearest_node_id === null) continue;
      if ((baseMain.has(f.nearest_node_id) && !curMain.has(f.nearest_node_id)) || blockedNodes.has(f.nearest_node_id)) {
        impactedFacSet.add(f.id);
      }
    }
  }
  return { available: true, reason: null, mode, villages, summary, blocked: [...blocked], confirmed: overlay.confirmed, hazard: overlay.hazard, impacted_facilities: [...impactedFacSet] };
}
function mainComponent(data: GraphData, blocked: Set<number>) {
  const adj = adjacency(data, blocked); const visited = new Set<number>(); let best = new Set<number>(); let bestLength = -1; let bestId = Infinity;
  for (const node of data.nodes) {
    if (visited.has(node.id)) continue;
    const component = new Set<number>(); const queue = [node.id]; let length = 0; let minId = node.id;
    visited.add(node.id);
    while (queue.length) {
      const id = queue.pop()!; component.add(id); minId=Math.min(minId,id);
      for (const s of adj.get(id) ?? []) { length += s.edge.length_m / 2; if (!visited.has(s.node)) { visited.add(s.node); queue.push(s.node); } }
    }
    if (length>bestLength || (length===bestLength && minId<bestId)) { best=component; bestLength=length; bestId=minId; }
  }
  return best;
}
function gains(data: GraphData, before: Analysis, after: Analysis, oldBlocked: Set<number>, newBlocked: Set<number>) {
  const previous = new Map(before.villages.map(v => [v.id,v]));
  const restored = after.villages.filter(v=>previous.get(v.id)?.status==="ISOLATED" && (v.status==="NORMAL" || v.status==="DETOUR"));
  const oldMain = mainComponent(data,oldBlocked); const newMain=mainComponent(data,newBlocked); const baselineMain=mainComponent(data,new Set());
  const facilities = { HOSPITAL: 0, PUSKESMAS: 0, POSKO: 0 };
  data.facilities.filter(f=>f.is_active && f.nearest_node_id!==null && baselineMain.has(f.nearest_node_id) && !oldMain.has(f.nearest_node_id) && newMain.has(f.nearest_node_id)).forEach(f=>facilities[f.type]++);
  const detour = after.villages.reduce((sum,v)=>sum+Math.max(0,(previous.get(v.id)?.detour_m??0)-(v.detour_m??0)),0);
  const population=restored.reduce((sum,v)=>sum+(v.population_est??0),0);
  return { population, villages: restored.length, facilities, detour_m: detour, village_ids: restored.map(v=>v.id), incomplete_population: restored.some(v=>v.population_est===null), score:[population,restored.length,facilities.HOSPITAL,facilities.PUSKESMAS,facilities.POSKO,detour] };
}
export function priorities(data: GraphData, mode: Mode) {
  const original=analyze(data,mode); let current=original; let blocked=new Set(original.blocked);
  const rows: (ReturnType<typeof gains> & { edge_id: number; rank: number })[]=[]; const candidates=new Set(data.confirmed_edges);
  if (!original.available) return { rows, needs_joint_opening:false, available:false };
  const compare=(a:number[],b:number[])=>{for(let i=0;i<a.length;i++) if(a[i]!==b[i])return a[i]-b[i];return 0;};
  for(let rank=1;rank<=5;rank++) {
    let best: {edge:number;gain:ReturnType<typeof gains>;after:Analysis;blocked:Set<number>} | null=null;
    for(const edge of [...candidates].sort((a,b)=>a-b)) {
      if(mode==="estimated" && original.hazard.includes(edge))continue;
      const next=new Set(blocked);next.delete(edge);const after=analyze(data,mode,next);const gain=gains(data,current,after,blocked,next);
      if(gain.score.some(v=>v>0) && (!best || compare(gain.score,best.gain.score)>0))best={edge,gain,after,blocked:next};
    }
    if(!best)break;
    rows.push({...best.gain,edge_id:best.edge,rank}); candidates.delete(best.edge);current=best.after;blocked=best.blocked;
  }
  const allOpened=new Set(mode==="estimated" ? original.hazard : []);
  const joint=gains(data,current,analyze(data,mode,allOpened),blocked,allOpened);
  return { rows, needs_joint_opening:candidates.size>1 && joint.score.some(v=>v>0), available:true };
}
function findBridges(adj: Map<number, Step[]>) {
  // Iterative Tarjan's bridge-finding algorithm in O(V + E) — no recursion limit issues.
  const disc = new Map<number, number>();
  const low = new Map<number, number>();
  const bridges = new Set<number>();
  let timer = 0;

  for (const start of adj.keys()) {
    if (disc.has(start)) continue;
    disc.set(start, timer);
    low.set(start, timer);
    timer++;
    const stack: { node: number; parentEdge: number; idx: number }[] = [{ node: start, parentEdge: -1, idx: 0 }];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const neighbors = adj.get(top.node) ?? [];
      if (top.idx < neighbors.length) {
        const step = neighbors[top.idx++];
        if (step.edge.id === top.parentEdge) continue;
        if (!disc.has(step.node)) {
          disc.set(step.node, timer);
          low.set(step.node, timer);
          timer++;
          stack.push({ node: step.node, parentEdge: step.edge.id, idx: 0 });
        } else {
          low.set(top.node, Math.min(low.get(top.node)!, disc.get(step.node)!));
        }
      } else {
        stack.pop();
        if (stack.length) {
          const parent = stack[stack.length - 1];
          const childLow = low.get(top.node)!;
          low.set(parent.node, Math.min(low.get(parent.node)!, childLow));
          if (childLow > disc.get(parent.node)!) bridges.add(top.parentEdge);
        }
      }
    }
  }
  return bridges;
}
function reachableFromSeeds(adj: Map<number, Step[]>, seeds: number[], skipEdge: number) {
  const visited = new Set<number>();
  const queue: number[] = [];
  for (const s of seeds) {
    if (!adj.has(s) || visited.has(s)) continue;
    visited.add(s);
    queue.push(s);
  }
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    for (const step of adj.get(node) ?? []) {
      if (step.edge.id === skipEdge || visited.has(step.node)) continue;
      visited.add(step.node);
      queue.push(step.node);
    }
  }
  return visited;
}
export function vulnerability(data: GraphData) {
  const baseline=analyze(data,"confirmed",new Set());
  if(!baseline.available)return { available:false, villages:[] };
  const fullAdj = adjacency(data, new Set());
  const bridges = findBridges(fullAdj);
  // Critical inspections are edge-first. A village centroid is only an impact
  // reference; it must not decide whether a small local road is critical.
  const mainRoadTypes = new Set(["trunk", "primary", "secondary", "tertiary"]);
  const candidateEdges = data.edges.filter((edge) => bridges.has(edge.id) && mainRoadTypes.has(edge.highway_type));
  const critical=new Map<number,number[]>(); const impacted=new Map<number,Set<number>>();
  const main=mainComponent(data,new Set());
  const activeSeeds = data.facilities.filter(f=>f.is_active && f.nearest_node_id!==null).map(f=>f.nearest_node_id!);
  const activeMainFacilities = data.facilities.filter(f=>f.is_active && f.nearest_node_id!==null && main.has(f.nearest_node_id));
  for(const edge of candidateEdges) {
    const id = edge.id;
    const reachable = reachableFromSeeds(fullAdj, activeSeeds, id);
    const newlyIsolated = baseline.villages.filter(v => v.status !== "UNKNOWN" && v.nearest_node_id !== null && !reachable.has(v.nearest_node_id));
    if (!newlyIsolated.length) continue;
    const afterMain=mainComponent(data,new Set([id]));
    const lostFacilities = activeMainFacilities.filter(f=>!afterMain.has(f.nearest_node_id!));
    for(const v of newlyIsolated) {
      critical.set(v.id,[...(critical.get(v.id)??[]),id]);
      const set=impacted.get(v.id)??new Set<number>();
      for (const f of lostFacilities) set.add(f.id);
      impacted.set(v.id,set);
    }
  }
  const counts=(ids:Set<number>)=>Object.fromEntries((["HOSPITAL","PUSKESMAS","POSKO"] as FacilityType[]).map(t=>[t,data.facilities.filter(f=>ids.has(f.id)&&f.type===t).length])) as Record<FacilityType,number>;
  const villages=baseline.villages.filter(v=>critical.has(v.id)).map(v=>({...v,critical_edges:critical.get(v.id)!,affected_facilities:counts(impacted.get(v.id)??new Set())}));
  villages.sort((a,b)=>(b.population_est??0)-(a.population_est??0)||b.affected_facilities.HOSPITAL-a.affected_facilities.HOSPITAL||b.affected_facilities.PUSKESMAS-a.affected_facilities.PUSKESMAS||b.affected_facilities.POSKO-a.affected_facilities.POSKO||a.id-b.id);
  return {available:true,villages};
}
export function haversine(a:Point,b:Point) {
  const r=Math.PI/180; const dLat=(b.latitude-a.latitude)*r;const dLon=(b.longitude-a.longitude)*r;
  return 6371000*2*Math.asin(Math.sqrt(Math.sin(dLat/2)**2+Math.cos(a.latitude*r)*Math.cos(b.latitude*r)*Math.sin(dLon/2)**2));
}
/** Exact closest point and true perpendicular distance (meters) from a point to a LineString road edge. */
export function closestPointOnEdge(point:Point,edge:Pick<RoadEdge,"geometry">):{latitude:number;longitude:number;distance:number} {
  const coords=edge.geometry.coordinates;
  if(!coords.length)return {latitude:point.latitude,longitude:point.longitude,distance:Infinity};
  const cosLat=Math.cos((point.latitude*Math.PI)/180);
  const px=point.longitude*cosLat;
  const py=point.latitude;
  let bestLat=coords[0][1];
  let bestLon=coords[0][0];
  let bestSq=(px-coords[0][0]*cosLat)**2+(py-coords[0][1])**2;
  for(let i=1;i<coords.length;i++){
    const ax=coords[i-1][0]*cosLat, ay=coords[i-1][1];
    const bx=coords[i][0]*cosLat, by=coords[i][1];
    const dx=bx-ax, dy=by-ay;
    const lenSq=dx*dx+dy*dy;
    let t=lenSq>0?((px-ax)*dx+(py-ay)*dy)/lenSq:0;
    if(t<0)t=0;else if(t>1)t=1;
    const cx=ax+t*dx, cy=ay+t*dy;
    const sq=(px-cx)*(px-cx)+(py-cy)*(py-cy);
    if(sq<bestSq){bestSq=sq;bestLat=cy;bestLon=cx/cosLat;}
  }
  return {latitude:bestLat,longitude:bestLon,distance:haversine(point,{latitude:bestLat,longitude:bestLon})};
}
export function nearestEdgesToPoint(point:Point,edges:RoadEdge[],limit=25){
  return edges
    .map(edge=>({edge,distance:closestPointOnEdge(point,edge).distance}))
    .sort((a,b)=>a.distance-b.distance)
    .slice(0,limit);
}
export function route(data:GraphData,mode:Mode,origin:Point,destination:Point) {
  const snap=(point:Point)=>data.nodes.map(n=>({node:n,distance:haversine(n,point)})).sort((a,b)=>a.distance-b.distance)[0];
  const from=snap(origin);const to=snap(destination);
  if(!from||!to||from.distance>2000||to.distance>2000)return {error:"Titik tidak terhubung ke jaringan jalan dalam 2 km."};
  const overlay=blockedEdges(data,mode);const paths=dijkstra(data,overlay.blocked,[{node:to.node.id,id:to.node.id}]);
  const distance=paths.distances.get(from.node.id);
  if(distance===undefined)return {error:"Tidak ada rute roda empat pada jaringan yang tersedia."};
  const edges=trace(paths,from.node.id);const baseline=trace(dijkstra(data,new Set(),[{node:to.node.id,id:to.node.id}]),from.node.id);
  return {edge_ids:edges.map(e=>e.id),distance_m:distance,minutes:edges.reduce((a,e)=>a+e.length_m/1000/speeds[e.highway_type]*60,0),origin_snap_m:from.distance,destination_snap_m:to.distance,blocked_on_baseline:baseline.some(e=>overlay.blocked.has(e.id))};
}
