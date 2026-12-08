import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL =
  process.env.PEDIGREE_BACKEND_URL ?? "http://127.0.0.1:8000";

export async function POST(req: NextRequest) {
  try {
    const body = await req.text();
    const upstream = await fetch(`${BACKEND_URL}/api/pedigree`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      cache: "no-store"
    });

    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: {
        "Content-Type":
          upstream.headers.get("Content-Type") ?? "application/json"
      }
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Backend proxy request failed";
    return NextResponse.json(
      {
        detail: `백엔드에 연결하지 못했습니다. FastAPI 서버를 확인해 주세요. (${message})`
      },
      { status: 502 }
    );
  }
}
