export class RequestError extends Error { constructor(message:string,public status:number,public code?:string){super(message);} }
export async function request<T>(url:string,init?:RequestInit):Promise<T> {
 const response=await fetch(url,{...init,cache:"no-store",headers:{...(init?.body instanceof FormData?{}:init?.body?{"Content-Type":"application/json"}:{}),...init?.headers}});
 const payload=await response.json().catch(()=>({error:"Respons layanan tidak dapat dibaca."}));
 if(!response.ok)throw new RequestError(payload.error??"Permintaan gagal.",response.status,payload.code);
 return payload as T;
}
export function message(error:unknown){return error instanceof Error?error.message:"Terjadi kesalahan. Silakan coba kembali.";}
