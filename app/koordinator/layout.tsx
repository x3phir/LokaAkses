import { requirePage } from "@/lib/auth";
export const dynamic = "force-dynamic";
export default async function CoordinatorLayout({children}:{children:React.ReactNode}){await requirePage(true);return children;}
