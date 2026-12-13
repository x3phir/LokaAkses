import { AuthForm } from "@/components/auth-form";
import { currentProfile } from "@/lib/auth";
import { redirect } from "next/navigation";
export default async function Page(){if(!await currentProfile())redirect("/masuk");return <AuthForm passwordOnly/>;}
