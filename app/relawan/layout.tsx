import { requireResponderPage } from "@/lib/auth";
export const dynamic = "force-dynamic";
export default async function ResponderLayout({children}:{children:React.ReactNode}){await requireResponderPage();return children;}
