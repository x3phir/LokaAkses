import { AuthForm } from "@/components/auth-form";
import { currentProfile } from "@/lib/auth";
import { isConfigured } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
export default async function Page(){const profile=await currentProfile();if(profile)redirect(profile.must_change_password?"/ganti-sandi":"/");return <AuthForm configured={isConfigured()}/>;}
