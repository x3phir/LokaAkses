import Link from "next/link";
import { ArrowUpRight, Compass, Database, ShieldCheck, Scale } from "lucide-react";
import { AlertBanner } from "@/components/uistacks/alert-banner";
import { Badge } from "@/components/uistacks/badge";
import { Attribution, PageTitle, Panel } from "@/components/common";
import { DISCLAIMER, SOURCE } from "@/lib/domain";

export default function Page() {
  return (
    <>
      <PageTitle
        title="Tentang LokaAkses"
        description="Sistem pemantauan konektivitas wilayah dan prioritas pemulihan akses berbasis jaringan jalan untuk Koridor Cisarua."
        action={
          <Link href="/" className="link-button primary">
            Buka peta <ArrowUpRight size={16} />
          </Link>
        }
      />

      <div className="mb-5">
        <AlertBanner variant="warning" title={DISCLAIMER}>
          LokaAkses membantu pemetaan konektivitas desa terhadap fasilitas vital (RSUD, Puskesmas, Posko) dan koordinasi pembukaan akses. Informasi resmi kebencanaan selalu merujuk langsung kepada PVMBG / {SOURCE}.
        </AlertBanner>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="space-y-3">
          <div className="flex items-center gap-2 text-fg">
            <Compass size={20} strokeWidth={1.5} />
            <h2 className="text-lg font-semibold">Metodologi konektivitas</h2>
          </div>
          <p className="text-sm leading-6 text-fg-muted">
            Jaringan jalan direpresentasikan sebagai graf terhubung antar simpul jalan di Koridor Cisarua, yang mencakup Kecamatan Cisarua, Parongpong, Ngamprah, Padalarang, dan Lembang. Perhitungan jarak terpendek dijalankan dengan algoritma Dijkstra multi-sumber dari seluruh fasilitas vital aktif.
          </p>
          <ul className="space-y-2 text-sm leading-6 text-fg-muted">
            <li>
              <strong className="text-fg">Mode Terkonfirmasi (default):</strong> hanya menghitung ruas yang terputus berdasarkan laporan relawan yang telah diverifikasi koordinator posko.
            </li>
            <li>
              <strong className="text-fg">Mode Perkiraan:</strong> menambahkan ruas yang beririsan dengan zona resmi MAGMA aktif (belum kedaluwarsa) sebagai ruas berpotensi terdampak.
            </li>
            <li>
              <strong className="text-fg">Prioritas pemulihan:</strong> urutan greedy hingga 5 ruas terverifikasi berdasarkan jumlah estimasi penduduk pulih, jumlah desa pulih, fasilitas vital yang terhubung kembali ke komponen utama, dan penghematan jarak memutar.
            </li>
          </ul>
        </Panel>

        <Panel className="space-y-3">
          <div className="flex items-center gap-2 text-fg">
            <ShieldCheck size={20} strokeWidth={1.5} />
            <h2 className="text-lg font-semibold">Integritas data & privasi</h2>
          </div>
          <ul className="space-y-2 text-sm leading-6 text-fg-muted">
            <li>
              <strong className="text-fg">Verifikasi berjenjang:</strong> laporan lapangan baru selalu berstatus menunggu verifikasi dan tidak langsung mengubah status peta publik.
            </li>
            <li>
              <strong className="text-fg">Foto privat tanpa metadata:</strong> unggahan foto diperiksa tipe berkasnya, dikompresi ulang di server untuk menghapus EXIF, dan disimpan di bucket privat yang hanya dapat diakses pelapor terkait atau koordinator.
            </li>
            <li>
              <strong className="text-fg">Akses berbasis peran:</strong> publik hanya membaca proyeksi peta tanpa identitas pelapor atau catatan internal; akun relawan dan koordinator dikelola secara terkendali dengan audit log.
            </li>
          </ul>
        </Panel>

        <Panel className="space-y-3">
          <div className="flex items-center gap-2 text-fg">
            <Database size={20} strokeWidth={1.5} />
            <h2 className="text-lg font-semibold">Status integrasi sumber data</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">PostgreSQL / PostGIS (Supabase)</Badge>
            <Badge tone="neutral">OpenStreetMap (ODbL)</Badge>
            <Badge tone="success">Sinkronisasi MAGMA: aktif di sisi server</Badge>
          </div>
          <p className="text-sm leading-6 text-fg-muted">
            Data MAGMA diambil melalui route server, disimpan dengan cache dan label kesegaran, lalu dibedakan dari hasil analitik LokaAkses. Tidak ada status kebencanaan buatan atau akun demo berotoritas yang disisipkan pada aplikasi.
          </p>
        </Panel>

        <Panel className="space-y-3">
          <div className="flex items-center gap-2 text-fg">
            <Scale size={20} strokeWidth={1.5} />
            <h2 className="text-lg font-semibold">Lisensi & atribusi perangkat lunak</h2>
          </div>
          <ul className="space-y-2 text-sm leading-6 text-fg-muted">
            <li>Peta dasar & jaringan jalan: kontributor OpenStreetMap (ODbL).</li>
            <li>Data resmi gunung api, gerakan tanah, gempa: {SOURCE}.</li>
            <li>Aplikasi web: Next.js, React, Tailwind CSS, UI Stacks (komponen gratis berlisensi MIT), Lucide Icons (ISC), Motion (MIT), Leaflet (BSD-2-Clause), pdf-lib (MIT).</li>
          </ul>
        </Panel>
      </div>

      <div className="mt-5">
        <Attribution />
      </div>
    </>
  );
}
