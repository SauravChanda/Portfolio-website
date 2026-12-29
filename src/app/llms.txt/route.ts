import { NextRequest, NextResponse } from "next/server";
import { PORTFOLIO } from "@/data/portfolio";
import { generateLlmsTxt } from "@/lib/llms";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl?.origin;
  const baseUrl = origin && origin !== "null" ? origin : PORTFOLIO.meta.siteUrl;
  const content = generateLlmsTxt(baseUrl);

  return new NextResponse(content, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
