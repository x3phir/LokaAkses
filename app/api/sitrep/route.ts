import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { z } from "zod";
import { authorize, endpoint } from "@/lib/api";
import { buildCsv } from "@/lib/csv";
import { loadGraph } from "@/lib/data";
import { DISCLAIMER, FACILITY_LABEL, SOURCE, STATUS_LABEL, dateTime, freshness, number } from "@/lib/domain";
import { analyze, priorities } from "@/lib/graph";
import { serviceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safe(text: string) {
  return text
    .replaceAll("—", "-")
    .replaceAll("–", "-")
    .replaceAll("·", "|")
    .replaceAll("×", "x")
    .replaceAll("…", "...")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number) {
  const words = safe(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

export async function GET(request: Request) {
  return endpoint(async () => {
    const actor = await authorize(undefined, true);
    const q = new URL(request.url).searchParams;
    const mode = z.enum(["confirmed", "estimated"]).parse(q.get("mode") ?? "confirmed");
    const format = z.enum(["pdf", "csv"]).parse(q.get("format") ?? "pdf");
    const csvKind = z.enum(["villages", "blockages", "priority"]).parse(q.get("csvKind") ?? "villages");
    const regionParam = q.get("regionId");
    const regionId = regionParam ? z.coerce.number().int().positive().parse(regionParam) : null;

    const data = await loadGraph();
    const analysis = analyze(data, mode);
    const priority = priorities(data, mode);

    const regionName = regionId
      ? data.regions.find((r) => r.id === regionId)?.name ?? `Wilayah #${regionId}`
      : "Seluruh Koridor Cisarua";

    const filteredVillages = analysis.villages.filter((v) => !regionId || v.region_id === regionId);
    const counts = {
      ISOLATED: filteredVillages.filter((v) => v.status === "ISOLATED").length,
      DETOUR: filteredVillages.filter((v) => v.status === "DETOUR").length,
      NORMAL: filteredVillages.filter((v) => v.status === "NORMAL").length,
      UNKNOWN: filteredVillages.filter((v) => v.status === "UNKNOWN").length,
    };

    const generatedAt = new Date().toISOString();
    const stamp = generatedAt.slice(0, 16).replace(/[:T]/g, "-");

    if (format === "csv") {
      const magmaMeta = data.snapshots.length
        ? data.snapshots
            .map((s) => {
              const st = freshness(s);
              const sourceTime = s.source_updated_at
                ? `pembaruan sumber ${dateTime(s.source_updated_at)}`
                : "pembaruan sumber tidak tersedia dari endpoint MAGMA";
              return `${s.endpoint_key} (${sourceTime}; diambil ${dateTime(s.fetched_at)}${st.expired ? ", kedaluwarsa" : st.stale ? ", tidak terkini" : ""})`;
            })
            .join("; ")
        : "Data resmi MAGMA belum terhubung";

      const metaLines = [
        `LokaAkses SitRep CSV (${csvKind})`,
        `Wilayah: ${regionName} | Mode: ${mode} | Dibuat: ${dateTime(generatedAt)} | Koordinator: ${actor.display_name}`,
        `Sumber resmi: ${SOURCE} (${magmaMeta})`,
        `Penafian: ${DISCLAIMER}`,
      ];

      let csv = "";
      if (csvKind === "villages") {
        csv = buildCsv(
          metaLines,
          ["village_id", "village_name", "region", "status", "population_est", "baseline_km", "current_km", "detour_km", "est_minutes", "nearest_facility"],
          filteredVillages.map((v) => {
            const reg = data.regions.find((r) => r.id === v.region_id)?.name ?? "";
            const fac = data.facilities.find((f) => f.id === v.facility_id);
            return [
              v.id,
              v.name,
              reg,
              v.status,
              v.population_est ?? "",
              v.baseline_m === null ? "" : (v.baseline_m / 1000).toFixed(2),
              v.current_m === null ? "" : (v.current_m / 1000).toFixed(2),
              v.detour_m === null ? "" : (v.detour_m / 1000).toFixed(2),
              v.current_minutes === null ? "" : Math.round(v.current_minutes),
              fac ? `${fac.name} (${FACILITY_LABEL[fac.type]})` : "",
            ];
          })
        );
      } else if (csvKind === "blockages") {
        const confirmedSet = new Set(analysis.confirmed);
        const hazardSet = new Set(analysis.hazard);
        const blockedList = data.edges.filter(
          (e) =>
            (!regionId || e.region_id === regionId) &&
            (confirmedSet.has(e.id) || (mode === "estimated" && hazardSet.has(e.id)))
        );
        csv = buildCsv(
          metaLines,
          ["edge_id", "edge_name", "region", "highway_type", "length_m", "edge_status"],
          blockedList.map((e) => [
            e.id,
            e.name ?? `Ruas #${e.id}`,
            data.regions.find((r) => r.id === e.region_id)?.name ?? "",
            e.highway_type,
            Math.round(e.length_m),
            confirmedSet.has(e.id) ? "CONFIRMED_CUT" : "POTENTIALLY_IMPACTED",
          ])
        );
      } else {
        csv = buildCsv(
          metaLines,
          ["rank", "edge_id", "edge_name", "region", "villages_recovered", "population_recovered", "incomplete_population", "hospitals_reconnected", "puskesmas_reconnected", "posko_reconnected", "detour_reduction_km"],
          priority.rows.map((row) => {
            const edge = data.edges.find((e) => e.id === row.edge_id);
            return [
              row.rank,
              row.edge_id,
              edge?.name ?? `Ruas #${row.edge_id}`,
              edge ? data.regions.find((r) => r.id === edge.region_id)?.name ?? "" : "",
              row.villages,
              row.population,
              row.incomplete_population ? "true" : "false",
              row.facilities.HOSPITAL,
              row.facilities.PUSKESMAS,
              row.facilities.POSKO,
              (row.detour_m / 1000).toFixed(2),
            ];
          })
        );
      }

      if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
        await serviceClient()
          .from("audit_logs")
          .insert({
            actor_id: actor.id,
            action: "sitrep.export",
            entity_type: "sitrep",
            entity_id: regionId ? `region:${regionId}` : "area:bandung-raya",
            detail_json: { format: "csv", csvKind, mode, region_id: regionId },
          });
      }

      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="lokaakses-sitrep-${csvKind}-${mode}-${stamp}.csv"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const isolatedList = filteredVillages
      .filter((v) => v.status === "ISOLATED")
      .sort((a, b) => (b.population_est ?? 0) - (a.population_est ?? 0));
    const detourList = filteredVillages
      .filter((v) => v.status === "DETOUR")
      .sort((a, b) => (b.detour_m ?? 0) - (a.detour_m ?? 0));

    const pdf = await PDFDocument.create();
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

    const pageWidth = 595.28;
    const pageHeight = 841.89;
    const margin = 44;
    const maxWidth = pageWidth - margin * 2;
    const ink = rgb(0.1, 0.1, 0.12);
    const muted = rgb(0.36, 0.36, 0.4);
    const danger = rgb(0.76, 0.18, 0.21);
    const lineColor = rgb(0.86, 0.86, 0.89);

    let page: PDFPage = pdf.addPage([pageWidth, pageHeight]);
    let y = pageHeight - margin;

    const ensureSpace = (height: number) => {
      if (y - height < margin + 24) {
        page = pdf.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
    };

    const writeLine = (text: string, size = 10, font = regular, color = ink, gap = 4) => {
      const lines = wrapText(text, font, size, maxWidth);
      for (const line of lines) {
        ensureSpace(size + gap);
        page.drawText(line, { x: margin, y: y - size, size, font, color });
        y -= size + gap;
      }
    };

    const divider = () => {
      ensureSpace(14);
      y -= 4;
      page.drawLine({ start: { x: margin, y }, end: { x: pageWidth - margin, y }, thickness: 0.7, color: lineColor });
      y -= 10;
    };

    const heading = (title: string) => {
      ensureSpace(26);
      y -= 6;
      writeLine(title, 12, bold, ink, 6);
    };

    const modeLabel = mode === "confirmed" ? "Terkonfirmasi (hanya laporan terverifikasi)" : "Perkiraan (terverifikasi + zona resmi MAGMA aktif)";

    writeLine("LOKAAKSES - LAPORAN SITUASI AKSES WILAYAH (SITREP)", 15, bold, ink, 6);
    writeLine(`Wilayah: ${regionName} | Mode: ${modeLabel}`, 10, regular, muted, 4);
    writeLine(`Dibuat: ${dateTime(generatedAt)} | Koordinator: ${actor.display_name}`, 9.5, regular, muted, 4);
    writeLine(`PERHATIAN: ${DISCLAIMER}`, 9.5, bold, danger, 6);
    divider();

    heading("1. Ringkasan Konektivitas Desa");
    if (!analysis.available) {
      writeLine(analysis.reason ?? "Perhitungan konektivitas belum tersedia karena jaringan jalan atau fasilitas vital belum dimuat.", 10, regular, muted, 6);
    } else {
      const isolatedPop = isolatedList.reduce((acc, v) => acc + (v.population_est ?? 0), 0);
      const detourPop = detourList.reduce((acc, v) => acc + (v.population_est ?? 0), 0);
      const missingPop = [...isolatedList, ...detourList].some((v) => v.population_est === null);
      writeLine(`- Terisolasi total: ${number(counts.ISOLATED)} desa (est. ${number(isolatedPop)} jiwa)`, 10, bold, counts.ISOLATED > 0 ? danger : ink, 4);
      writeLine(`- Akses terbatas (memutar): ${number(counts.DETOUR)} desa (est. ${number(detourPop)} jiwa)`, 10, regular, ink, 4);
      writeLine(`- Akses normal: ${number(counts.NORMAL)} desa`, 10, regular, ink, 4);
      writeLine(`- Tidak terhitung: ${number(counts.UNKNOWN)} desa`, 10, regular, muted, 4);
      writeLine(`- Ruas terkonfirmasi putus: ${number(analysis.confirmed.length)} ruas${mode === "estimated" ? ` | Ruas berpotensi terdampak: ${number(analysis.hazard.length)} ruas` : ""}`, 9.5, regular, muted, 4);
      if (missingPop) {
        writeLine("Catatan: Sebagian desa belum memiliki data estimasi penduduk; total jiwa di atas adalah batas bawah.", 9, regular, muted, 4);
      }
    }
    divider();

    heading("2. Desa Terisolasi Total & Akses Terbatas");
    if (!isolatedList.length && !detourList.length) {
      writeLine("Tidak ada desa berstatus terisolasi total atau akses terbatas pada cakupan dan mode ini.", 10, regular, muted, 6);
    } else {
      for (const v of isolatedList.slice(0, 25)) {
        const reg = data.regions.find((r) => r.id === v.region_id)?.name ?? "-";
        const pop = v.population_est === null ? "penduduk belum tersedia" : `${number(v.population_est)} jiwa`;
        const fac = data.facilities.find((f) => f.id === v.facility_id);
        writeLine(
          `[${STATUS_LABEL.ISOLATED}] ${v.name} (${reg}) | ${pop} | Fasilitas normal: ${fac ? `${fac.name} (${FACILITY_LABEL[fac.type]})` : "-"}`,
          9.5,
          regular,
          ink,
          4
        );
      }
      if (isolatedList.length > 25) {
        writeLine(`... dan ${isolatedList.length - 25} desa terisolasi lainnya.`, 9, regular, muted, 4);
      }
      for (const v of detourList.slice(0, 20)) {
        const reg = data.regions.find((r) => r.id === v.region_id)?.name ?? "-";
        const extra = v.detour_m === null ? "-" : `+${(v.detour_m / 1000).toFixed(1)} km`;
        const estMin = v.current_minutes === null ? "-" : `${number(v.current_minutes)} menit`;
        writeLine(
          `[${STATUS_LABEL.DETOUR}] ${v.name} (${reg}) | Tambahan jarak ${extra} | Est. waktu ${estMin}`,
          9.5,
          regular,
          ink,
          4
        );
      }
      if (detourList.length > 20) {
        writeLine(`... dan ${detourList.length - 20} desa akses terbatas lainnya.`, 9, regular, muted, 4);
      }
    }
    divider();

    heading("3. Prioritas Pemulihan Ruas (Urutan Greedy, Maksimal 5)");
    if (!priority.available || !priority.rows.length) {
      writeLine("Belum ada prioritas pemulihan yang dapat dihitung (tidak ada ruas terverifikasi yang berdampak atau graf belum tersedia).", 10, regular, muted, 6);
    } else {
      for (const row of priority.rows) {
        const edge = data.edges.find((e) => e.id === row.edge_id);
        const edgeName = edge?.name ? `${edge.name} (#${row.edge_id})` : `Ruas #${row.edge_id}`;
        const reg = edge ? data.regions.find((r) => r.id === edge.region_id)?.name : "";
        writeLine(
          `#${row.rank} ${edgeName}${reg ? ` - ${reg}` : ""}: memulihkan ${number(row.villages)} desa (est. ${number(row.population)} jiwa${row.incomplete_population ? ", sebagian penduduk belum lengkap" : ""}), hemat memutar ${(row.detour_m / 1000).toFixed(1)} km.`,
          9.5,
          regular,
          ink,
          4
        );
      }
      if (priority.needs_joint_opening) {
        writeLine("Catatan: Masih terdapat desa terisolasi yang memerlukan pembukaan lebih dari satu ruas secara bersamaan.", 9, bold, danger, 4);
      }
    }
    divider();

    heading(`4. Status Data Resmi (${SOURCE})`);
    if (!data.snapshots.length) {
      writeLine("Data resmi MAGMA Indonesia belum terhubung pada database saat ini.", 9.5, regular, muted, 4);
    } else {
      for (const s of data.snapshots) {
        const state = freshness(s);
        const tag = state.expired ? " [KEDALUWARSA - tidak dipakai pada perkiraan]" : state.stale ? " [DATA TIDAK TERKINI]" : " [AKTIF]";
        writeLine(
          `- ${s.endpoint_key}: Sumber ${s.source_updated_at ? dateTime(s.source_updated_at) : "tidak tersedia"} | Diambil ${dateTime(s.fetched_at)}${tag}`,
          9,
          regular,
          ink,
          3
        );
      }
    }
    writeLine("Atribusi: Data resmi berasal dari MAGMA Indonesia, PVMBG. Data konektivitas merupakan analisis jaringan LokaAkses, bukan pengumuman resmi pemerintah.", 8.5, regular, muted, 4);

    const bytes = await pdf.save();

    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      await serviceClient()
        .from("audit_logs")
        .insert({
          actor_id: actor.id,
          action: "sitrep.export",
          entity_type: "sitrep",
          entity_id: regionId ? `region:${regionId}` : "area:bandung-raya",
          detail_json: { format: "pdf", mode, region_id: regionId, isolated: counts.ISOLATED, detour: counts.DETOUR },
        });
    }

    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="lokaakses-sitrep-${mode}-${stamp}.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
