import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// GET /api/debug/settings - 查看当前设置
export async function GET() {
  try {
    const settings = await prisma.globalSettings.findUnique({
      where: { id: "singleton" },
    });
    
    return NextResponse.json({
      suapiApiKey: settings?.suapiApiKey || "未设置",
      suapiApiKeyLength: settings?.suapiApiKey?.length || 0,
      suapiBaseUrl: settings?.suapiBaseUrl || "未设置",
    });
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}
