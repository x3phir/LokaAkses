import { NextResponse } from "next/server";
import { endpoint } from "@/lib/api";
import { loadGraphEntry } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return endpoint(async () => {
    const entry = await loadGraphEntry();
    const ifNoneMatch = request.headers.get("if-none-match");
    if (ifNoneMatch && ifNoneMatch === entry.etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: entry.etag,
          "Cache-Control": "private, no-cache",
        },
      });
    }
    return NextResponse.json(entry.data, {
      status: 200,
      headers: {
        ETag: entry.etag,
        "Cache-Control": "private, no-cache",
      },
    });
  });
}
