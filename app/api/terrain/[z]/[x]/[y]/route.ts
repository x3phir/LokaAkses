import https from "node:https";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

function fetchTerrariumTile(z: number, x: number, y: number): Promise<{ status: number; body: Buffer | null }> {
  return new Promise((resolve) => {
    const req = https.get(
      `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
      { family: 4, timeout: 8_000 },
      (res) => {
        const status = res.statusCode ?? 502;
        if (status !== 200) {
          res.resume();
          resolve({ status, body: null });
          return;
        }
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => resolve({ status: 200, body: Buffer.concat(chunks) }));
        res.on("error", () => resolve({ status: 502, body: null }));
      }
    );
    req.on("timeout", () => {
      req.destroy();
      resolve({ status: 504, body: null });
    });
    req.on("error", () => resolve({ status: 502, body: null }));
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ z: string; x: string; y: string }> }
) {
  const raw = await params;
  const z = Number(raw.z);
  const x = Number(raw.x);
  const y = Number(raw.y);

  if (
    !Number.isInteger(z) ||
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    z < 0 ||
    z > 15 ||
    x < 0 ||
    y < 0 ||
    x >= 1 << z ||
    y >= 1 << z
  ) {
    return NextResponse.json({ error: "Koordinat tile terrain tidak valid." }, { status: 400 });
  }

  const upstream = await fetchTerrariumTile(z, x, y);
  if (upstream.status !== 200 || !upstream.body) {
    return new NextResponse(null, { status: upstream.status === 404 ? 404 : upstream.status === 504 ? 504 : 502 });
  }
  return new NextResponse(new Uint8Array(upstream.body), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=604800, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
