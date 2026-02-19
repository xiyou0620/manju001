import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

// GET /api/settings — 读取全局设置（含模型配置+提示词模板）
export async function GET() {
  try {
    const [settings, models, prompts] = await Promise.all([
      prisma.globalSettings.findUnique({ where: { id: "singleton" } }),
      prisma.modelConfig.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.promptTemplate.findMany({ orderBy: { type: "asc" } }),
    ]);

    return NextResponse.json({
      settings: settings || {
        volcanoApiKey: "",
        volcanoBaseUrl: "https://ark.cn-beijing.volces.com/api/v3",
        relayApiKey: "",
        relayBaseUrl: "https://manju.chat",
        minimaxApiKey: "",
        minimaxBaseUrl: "https://api.minimaxi.com",
        suapiApiKey: "",
        suapiBaseUrl: "https://api.suapi.top",
        defaultVideoDuration: 6,
        defaultVideoResolution: "768P",
      },
      models,
      prompts,
    });
  } catch (error) {
    return NextResponse.json(
      { error: `读取全局设置失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

// PUT /api/settings — 保存全局设置
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const {
      volcanoApiKey, volcanoBaseUrl,
      relayApiKey, relayBaseUrl,
      minimaxApiKey, minimaxBaseUrl,
      suapiApiKey, suapiBaseUrl,
      defaultVideoDuration, defaultVideoResolution,
    } = body;

    const settings = await prisma.globalSettings.upsert({
      where: { id: "singleton" },
      update: {
        volcanoApiKey, volcanoBaseUrl,
        relayApiKey, relayBaseUrl,
        minimaxApiKey, minimaxBaseUrl,
        suapiApiKey, suapiBaseUrl,
        defaultVideoDuration: defaultVideoDuration ?? 6,
        defaultVideoResolution: defaultVideoResolution || "768P",
      },
      create: {
        id: "singleton",
        volcanoApiKey: volcanoApiKey || "",
        volcanoBaseUrl: volcanoBaseUrl || "https://ark.cn-beijing.volces.com/api/v3",
        relayApiKey: relayApiKey || "",
        relayBaseUrl: relayBaseUrl || "https://manju.chat",
        minimaxApiKey: minimaxApiKey || "",
        minimaxBaseUrl: minimaxBaseUrl || "https://api.minimaxi.com",
        suapiApiKey: suapiApiKey || "",
        suapiBaseUrl: suapiBaseUrl || "https://api.suapi.top",
        defaultVideoDuration: defaultVideoDuration ?? 6,
        defaultVideoResolution: defaultVideoResolution || "768P",
      },
    });

    return NextResponse.json({ success: true, settings });
  } catch (error) {
    return NextResponse.json(
      { error: `保存全局设置失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
