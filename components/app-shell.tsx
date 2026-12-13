"use client";
// Adapted from UI Stacks App shell: https://uistacks.dev/blocks/app-shell
import { useEffect,useId,useRef,useState,type ReactNode } from "react";
import Link from "next/link";
import { usePathname,useRouter } from "next/navigation";
import { AnimatePresence,motion,useReducedMotion } from "motion/react";
import { Map,Mountain,Network,Info,LogIn,FilePlus2,ClipboardCheck,ClipboardList,Route,ShieldCheck,Construction,FileDown,Hospital,Users,History,Menu,X,ArrowUpRight,LogOut,KeyRound,PanelLeftClose,PanelLeftOpen,type LucideIcon } from "lucide-react";
import { Avatar } from "@/components/uistacks/avatar";
import { Breadcrumbs } from "@/components/uistacks/breadcrumbs";
import { ThemeToggle } from "@/components/uistacks/theme-toggle";
import { ProgressiveBlur } from "@/components/ui/progressive-blur";
import { BrandBadge } from "./brand-logo";
import { useApp } from "./providers";
import { OfflineBadge } from "./common";
import { message,request } from "@/lib/client";
const ring="outline-none focus-visible:ring-2 focus-visible:ring-[var(--fg)]/30 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]";
type Nav={href:string;label:string;icon:LucideIcon;group:string};
const publicNav:Nav[]=[
 {href:"/peta",label:"Peta konektivitas",icon:Map,group:"Pantau wilayah"},
 {href:"/kerentanan",label:"Kerentanan akses",icon:Network,group:"Pantau wilayah"},
 {href:"/data-resmi",label:"Data resmi MAGMA",icon:Mountain,group:"Pantau wilayah"},
];
const responderNav:Nav[]=[
 {href:"/relawan/pemeriksaan",label:"Daftar pemeriksaan",icon:ClipboardCheck,group:"Lapangan"},
 {href:"/relawan/lapor",label:"Buat laporan",icon:FilePlus2,group:"Lapangan"},
 {href:"/relawan/laporan-saya",label:"Laporan saya",icon:ClipboardList,group:"Lapangan"},
 {href:"/relawan/rute",label:"Rute logistik",icon:Route,group:"Lapangan"},
];
const adminNav:Nav[]=[
 {href:"/koordinator/verifikasi",label:"Verifikasi laporan",icon:ShieldCheck,group:"Koordinator"},
 {href:"/lapor",label:"Buat laporan",icon:FilePlus2,group:"Koordinator"},
 {href:"/koordinator/prioritas",label:"Prioritas pemulihan",icon:Construction,group:"Koordinator"},
 {href:"/koordinator/sitrep",label:"Ekspor SitRep",icon:FileDown,group:"Koordinator"},
 {href:"/koordinator/fasilitas",label:"Fasilitas vital",icon:Hospital,group:"Kelola"},
 {href:"/koordinator/akun",label:"Akun relawan",icon:Users,group:"Kelola"},
 {href:"/koordinator/audit",label:"Log aktivitas",icon:History,group:"Kelola"},
];
export default function AppShell({children}:{children:ReactNode}){
 const {profile,theme,setTheme}=useApp();const pathname=usePathname();const router=useRouter();const reduce=useReducedMotion();const uid=useId();
 const [menu,setMenu]=useState(false);const [collapsed,setCollapsed]=useState(false);const [said,setSaid]=useState("");const [busy,setBusy]=useState(false);
 const menuButton=useRef<HTMLButtonElement>(null);const bottomMenuButton=useRef<HTMLButtonElement>(null);const menuPanel=useRef<HTMLDivElement>(null);
 useEffect(()=>{try{if(localStorage.getItem("lokaakses-sidebar-collapsed")==="1")setCollapsed(true);}catch{}},[]);
 const toggleSidebar=()=>setCollapsed(prev=>{const next=!prev;try{localStorage.setItem("lokaakses-sidebar-collapsed",next?"1":"0");}catch{}return next;});
 const roleNav = profile?.must_change_password
  ? []
  : profile?.role === "admin"
    ? adminNav
    : profile
      ? responderNav
      : [];
 const nav=[...publicNav,...roleNav,{href:"/tentang",label:"Tentang LokaAkses",icon:Info,group:"Informasi"}];
 const label=nav.find(n=>n.href==="/" ? pathname==="/" : pathname.startsWith(n.href))?.label??(pathname==="/masuk"?"Masuk ke posko":pathname==="/ganti-sandi"?"Ganti kata sandi":"Detail wilayah");
 useEffect(()=>{
  if(!menu)return;
  menuPanel.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus();
  const close=(back:boolean)=>{setMenu(false);if(back)(bottomMenuButton.current?.offsetParent?bottomMenuButton.current:menuButton.current)?.focus();};
  const key=(e:KeyboardEvent)=>{if(e.key==="Escape")close(true);};
  const down=(e:PointerEvent)=>{const t=e.target as Node;if(!menuPanel.current?.contains(t)&&!menuButton.current?.contains(t)&&!bottomMenuButton.current?.contains(t))close(false);};
  document.addEventListener("keydown",key);document.addEventListener("pointerdown",down);
  return()=>{document.removeEventListener("keydown",key);document.removeEventListener("pointerdown",down);};
 },[menu]);
 const logout=async()=>{setBusy(true);try{await request("/api/auth",{method:"POST",body:JSON.stringify({action:"logout"})});window.location.assign("/");}catch(e){setSaid(message(e));setBusy(false);}};
 const isActive=(href:string)=>href==="/"?pathname==="/":pathname.startsWith(href);
 const mobileTabs:{href:string;label:string;icon:LucideIcon}[]=profile&&!profile.must_change_password
  ?profile.role==="admin"
   ?[
     {href:"/peta",label:"Peta",icon:Map},
     {href:"/koordinator/verifikasi",label:"Verifikasi",icon:ShieldCheck},
     {href:"/koordinator/prioritas",label:"Prioritas",icon:Construction},
     {href:"/lapor",label:"Lapor",icon:FilePlus2},
    ]
   :[
     {href:"/peta",label:"Peta",icon:Map},
     {href:"/relawan/pemeriksaan",label:"Cek",icon:ClipboardCheck},
     {href:"/relawan/lapor",label:"Lapor",icon:FilePlus2},
     {href:"/relawan/laporan-saya",label:"Laporan",icon:ClipboardList},
    ]
  :[
     {href:"/peta",label:"Peta",icon:Map},
    {href:"/kerentanan",label:"Rentan",icon:Network},
    {href:"/data-resmi",label:"MAGMA",icon:Mountain},
    {href:"/masuk",label:"Masuk",icon:LogIn},
   ];
 const activeMobileTab=mobileTabs.find(t=>isActive(t.href))?.href;
 const moreActive=menu||!activeMobileTab;
 const navigation=(mobile=false,rail=false)=><nav aria-label="Navigasi utama" className={`flex flex-col ${rail?"items-center gap-1":"gap-0.5"}`}>{nav.map((n,i)=>{
  const active=isActive(n.href);
  const newGroup=i===0||n.group!==nav[i-1].group;
  return <div key={n.href} className={rail?"w-full flex flex-col items-center":"w-full"}>{newGroup&&(rail?(i>0&&<span aria-hidden="true" className="my-1.5 h-px w-6 bg-[var(--border-soft)]"/>):<p className={`${i===0?"mb-1 mt-1":"mb-1 mt-3.5"} px-2.5 text-[10px] font-medium uppercase tracking-wider text-fg-muted`}>{n.group}</p>)}
   <Link href={n.href} aria-current={active?"page":undefined} aria-label={rail?n.label:undefined} title={rail?n.label:undefined} onClick={()=>{setMenu(false);if(mobile)menuButton.current?.focus();}} className={`relative flex items-center rounded-[10px] transition-colors ${ring} ${rail?"size-9 justify-center":mobile?"min-h-11 gap-3 px-3 text-sm":"min-h-9 gap-2.5 px-2.5 text-[13px]"} ${active?"font-medium text-fg":"text-fg-muted hover:bg-subtle hover:text-fg"}`}>
    {active&&<motion.span layoutId={`${uid}-${mobile?"mobile":"desktop"}`} className="absolute inset-0 rounded-[10px] bg-subtle shadow-[var(--shadow-btn-secondary)] dark:bg-[color-mix(in_srgb,var(--fg)_14%,var(--surface))]" transition={reduce?{duration:0}:{type:"spring",stiffness:420,damping:34}}/>}
    <n.icon size={mobile?19:17} strokeWidth={1.6} className="relative shrink-0"/>{!rail&&<span className="relative truncate">{n.label}</span>}
   </Link></div>;
 })}</nav>;
 const identity=<div className="flex items-center gap-2.5 px-1.5"><Avatar name={profile?.display_name??"Pengunjung"} size="sm"/><div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium">{profile?.display_name??"Akses publik"}</p><p className="truncate text-[11px] text-fg-muted">{profile?.role==="admin"?"Koordinator posko":profile?"Relawan lapangan":"Tanpa akun"}</p></div>{profile?<button type="button" className={`grid size-8 shrink-0 place-items-center rounded-[9px] hover:bg-subtle ${ring}`} onClick={()=>void logout()} disabled={busy} aria-label="Keluar" title="Keluar"><LogOut size={16}/></button>:<Link href="/masuk" onClick={()=>setMenu(false)} aria-label="Masuk" title="Masuk" className={`grid size-8 shrink-0 place-items-center rounded-[9px] hover:bg-subtle ${ring}`}><LogIn size={16}/></Link>}</div>;
 if(pathname==="/") return <>{children}</>;
 return <div className="@container h-dvh min-h-[480px] w-full bg-[var(--bg)] text-fg">
  <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:z-[3000] focus:bg-surface focus:p-3">Lewati navigasi</a>
  <div data-studio-panels className="relative flex h-full min-w-0 overflow-hidden bg-surface">
   <aside aria-label="Sidebar LokaAkses" className={`hidden shrink-0 flex-col gap-2 border-r border-[var(--border-soft)] @min-[1024px]:flex ${reduce?"":"transition-[width] duration-200 ease-out"} ${collapsed?"w-[60px] px-2 py-2":"w-[204px] px-2.5 py-2"}`}>
    <Link href="/" title="LokaAkses" className={`flex h-10 items-center overflow-hidden ${collapsed?"justify-center":"gap-2.5 px-1.5"}`}><WorkspaceMark/>{!collapsed&&<div className="min-w-0"><span className="block truncate text-[15px] font-semibold tracking-tight">LokaAkses</span><span className="block truncate text-[11px] text-fg-muted">Koridor Cisarua</span></div>}</Link>
    <div className="flex-1 overflow-y-auto py-1">{navigation(false,collapsed)}</div>
    {!collapsed&&<div className="rounded-[12px] bg-subtle px-2.5 py-2 text-[11px] leading-4 text-fg-muted"><span className="font-medium text-fg">Koridor Cisarua</span><br/>Pantau akses lima kecamatan.<br/><Link href="/tentang" className="mt-1 inline-flex items-center gap-1 text-fg">Tentang data <ArrowUpRight size={12}/></Link></div>}
    <div className={`border-t border-[var(--border-soft)] pt-2 ${collapsed?"flex flex-col items-center gap-1.5":"mt-1"}`}>
     {collapsed?(profile?<button type="button" onClick={()=>void logout()} disabled={busy} aria-label="Keluar" title={`Keluar (${profile.display_name})`} className={`grid size-9 place-items-center rounded-[10px] text-fg-muted hover:bg-subtle hover:text-fg ${ring}`}><LogOut size={17}/></button>:<Link href="/masuk" aria-label="Masuk posko" title="Masuk posko" className={`grid size-9 place-items-center rounded-[10px] text-fg-muted hover:bg-subtle hover:text-fg ${ring}`}><LogIn size={17}/></Link>):identity}
    </div>
   </aside>
    <div className="relative flex min-w-0 flex-1 flex-col">
     <header className="hidden h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-soft)] px-3.5 md:flex lg:px-4">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
       <button type="button" onClick={toggleSidebar} aria-label={collapsed?"Perluas sidebar":"Kecilkan sidebar"} aria-expanded={!collapsed} title={collapsed?"Perluas sidebar":"Kecilkan sidebar"} className={`hidden size-8 shrink-0 place-items-center rounded-[9px] text-fg-muted hover:bg-subtle hover:text-fg @min-[1024px]:grid ${ring}`}>{collapsed?<PanelLeftOpen size={17} strokeWidth={1.6}/>:<PanelLeftClose size={17} strokeWidth={1.6}/>}</button>
       <span aria-hidden="true" className="hidden h-4 w-px bg-[var(--border-soft)] @min-[1024px]:block"/>
       <Link href="/" aria-label="Beranda LokaAkses" className={`shrink-0 rounded-[11px] @min-[1024px]:hidden ${ring}`}><WorkspaceMark/></Link>
       <div className="min-w-0 flex-1"><Breadcrumbs size="sm" items={[{id:"app",label:"Ruang koordinasi"},{id:pathname,label}]} onNavigate={(_,at,e)=>{e.preventDefault();if(at===0)router.push("/");}}/></div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
       <OfflineBadge/>
       <ThemeToggle value={theme} onValueChange={setTheme} content="icons" lightLabel="Mode terang" darkLabel="Mode gelap" aria-label="Tema tampilan"/>
       {profile?<Link href="/ganti-sandi" className={`grid size-8 place-items-center rounded-[9px] text-fg-muted hover:bg-subtle hover:text-fg ${ring}`} aria-label="Ganti kata sandi" title="Ganti kata sandi"><KeyRound size={16}/></Link>:<Link href="/masuk" className="link-button inline-flex !min-h-8 !px-3 !text-xs">Masuk posko <ArrowUpRight size={13}/></Link>}
       <button ref={menuButton} type="button" aria-label={menu?"Tutup menu":"Buka menu"} aria-expanded={menu} aria-controls={`${uid}-menu`} onClick={()=>setMenu(!menu)} className={`-mr-1 grid size-9 place-items-center rounded-[10px] hover:bg-subtle @min-[1024px]:hidden ${ring}`}>{menu?<X size={18}/>:<Menu size={18}/>}</button>
      </div>
     </header>
     {said&&<p role="alert" className="px-4 py-2 text-sm text-danger-text sm:px-6">{said}</p>}
     <main id="main-content" className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)] px-4 pb-24 pt-4 sm:px-5 md:pb-8 @min-[720px]:px-6 @min-[720px]:pt-5">{children}</main>
    </div>
    <ProgressiveBlur position="bottom" height="80px" blurLevels={[0.5, 1, 2, 4, 7, 11, 16, 22]} className="fixed z-[900] md:hidden" />
    <nav aria-label="Navigasi bawah mobile" className="pointer-events-none fixed inset-x-0 bottom-3 z-[1200] flex items-center justify-center gap-2.5 px-3 md:hidden" style={{paddingBottom:"env(safe-area-inset-bottom)"}}>
     <div className="pointer-events-auto inline-flex h-14 items-center gap-1 rounded-full bg-subtle/92 p-1.5 shadow-[var(--shadow-overlay)] ring-1 ring-[var(--border-soft)] backdrop-blur-xl">
      {mobileTabs.map(tab=>{
       const active=!menu&&activeMobileTab===tab.href;
       return <Link key={tab.href} href={tab.href} aria-label={tab.label} title={tab.label} aria-current={active?"page":undefined} onClick={()=>setMenu(false)} className={`relative flex h-11 w-14 items-center justify-center rounded-full transition-colors duration-200 ${ring} ${active?"text-fg":"text-fg-muted hover:text-fg"}`}>
        {active&&<motion.span layoutId={`${uid}-bottom-nav`} className="absolute inset-0 rounded-full bg-surface shadow-[var(--shadow-btn-secondary)] dark:bg-[color-mix(in_srgb,var(--fg)_16%,var(--surface))]" transition={reduce?{duration:0}:{type:"spring",stiffness:420,damping:34}}/>}
        <tab.icon size={20} strokeWidth={1.65} className="relative shrink-0"/>
       </Link>;
      })}
     </div>
     <button ref={bottomMenuButton} type="button" aria-label={menu?"Tutup menu lainnya":"Menu lainnya"} title="Menu lainnya" aria-expanded={menu} aria-controls={`${uid}-menu`} onClick={()=>setMenu(!menu)} className={`pointer-events-auto grid size-14 shrink-0 place-items-center rounded-full bg-subtle/92 p-1.5 shadow-[var(--shadow-overlay)] ring-1 ring-[var(--border-soft)] backdrop-blur-xl transition-colors duration-200 ${ring} ${moreActive?"text-fg":"text-fg-muted hover:text-fg"}`}>
      <span className={`grid size-full place-items-center rounded-full transition-all duration-200 ${moreActive?"bg-surface shadow-[var(--shadow-btn-secondary)] dark:bg-[color-mix(in_srgb,var(--fg)_16%,var(--surface))]":""}`}>
       {menu?<X size={20} strokeWidth={1.65}/>:<Menu size={20} strokeWidth={1.65}/>}
      </span>
     </button>
    </nav>
    <AnimatePresence>{menu&&<>
     <motion.div aria-hidden="true" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduce?0:.15}} onClick={()=>setMenu(false)} className="fixed inset-0 z-[1900] bg-black/25 backdrop-blur-[2px] dark:bg-black/55 @min-[1024px]:hidden"/>
     <motion.div ref={menuPanel} id={`${uid}-menu`} initial={{opacity:0,y:reduce?0:16}} animate={{opacity:1,y:0}} exit={{opacity:0,y:reduce?0:12}} transition={{duration:reduce?0:.18}} className="fixed inset-x-3 bottom-3 z-[2000] max-h-[78dvh] overflow-y-auto rounded-[22px] border border-[var(--border-soft)] bg-raised p-4 shadow-[var(--shadow-overlay)] md:bottom-auto md:inset-x-4 md:top-[68px] md:max-h-[calc(100dvh-84px)] md:rounded-[18px] @min-[1024px]:hidden">
      <div className="mb-3 flex justify-center md:hidden" aria-hidden="true"><span className="h-1 w-10 rounded-full bg-[var(--track-strong)]"/></div>
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border-soft)] pb-3 md:hidden">
       <Link href="/" onClick={()=>setMenu(false)} className="flex items-center gap-2.5"><WorkspaceMark/><div><span className="block text-sm font-semibold tracking-tight">LokaAkses</span><span className="text-[11px] text-fg-muted">Koridor Cisarua</span></div></Link>
       <div className="flex items-center gap-1.5">
        <OfflineBadge/>
        <ThemeToggle value={theme} onValueChange={setTheme} content="icons" lightLabel="Mode terang" darkLabel="Mode gelap" aria-label="Tema tampilan"/>
        <button type="button" aria-label="Tutup menu" onClick={()=>setMenu(false)} className={`grid size-9 place-items-center rounded-[10px] hover:bg-subtle ${ring}`}><X size={18}/></button>
       </div>
      </div>
      {navigation(true)}
      {profile&&<div className="mt-2 md:hidden"><Link href="/ganti-sandi" onClick={()=>setMenu(false)} className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-sm text-fg-muted hover:bg-subtle ${ring}`}><KeyRound size={18} strokeWidth={1.5}/>Ganti kata sandi</Link></div>}
      <div className="mt-4 border-t border-[var(--border-soft)] pt-4">{identity}</div>
     </motion.div>
    </>}</AnimatePresence>
  </div>
 </div>;
}
function WorkspaceMark(){return <BrandBadge size="sm"/>;}
