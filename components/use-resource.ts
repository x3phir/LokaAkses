"use client";
import { useCallback,useEffect,useState } from "react";
import { request,message } from "@/lib/client";
export function useResource<T>(url:string|null){
 const[data,setData]=useState<T|null>(null);const[error,setError]=useState("");const[loading,setLoading]=useState(!!url);
 const reload=useCallback(async()=>{if(!url)return;setLoading(true);try{setData(await request<T>(url));setError("");}catch(e){setError(message(e));}finally{setLoading(false);}},[url]);
 useEffect(()=>{let alive=true;if(!url){setData(null);setLoading(false);return;}setLoading(true);setData(null);void request<T>(url).then(result=>{if(alive){setData(result);setError("");}}).catch(e=>{if(alive)setError(message(e));}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[url]);
 return{data,error,loading,reload};
}
