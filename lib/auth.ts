import "server-only";
import { redirect } from "next/navigation";
import { isConfigured, serverClient } from "./supabase/server";
import type { Profile } from "./domain";

export async function currentProfile(): Promise<Profile | null> {
  if (!isConfigured()) return null;
  const db = await serverClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) return null;
  const { data } = await db.from("profiles").select("id,display_name,role,is_active,must_change_password").eq("id", user.id).single();
  return data?.is_active ? data as Profile : null;
}
export async function requirePage(admin = false) {
  const profile = await currentProfile();
  if (!profile) redirect("/masuk");
  if (profile.must_change_password) redirect("/ganti-sandi");
  if (admin && profile.role !== "admin") redirect("/akses-ditolak");
  return profile;
}
export async function requireResponderPage() {
  const profile = await requirePage();
  if (profile.role !== "responder") redirect("/akses-ditolak");
  return profile;
}
