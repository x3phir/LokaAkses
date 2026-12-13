import { MapDashboard } from "@/components/map-dashboard";
import { notFound } from "next/navigation";
export default async function Page({params}:{params:Promise<{id:string}>}){const id=Number((await params).id);if(!Number.isSafeInteger(id)||id<1)notFound();return <MapDashboard villageId={id}/>;}
