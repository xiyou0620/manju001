import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

// POST /api/settings/models — 添加模型
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { provider, name, purpose, apiFormat } = body;

    if (!provider || !name || !purpose) {
      return NextResponse.json(
        { error: "缺少必填字段: provider, name, purpose" },
        { status: 400 }
      );
    }

    const maxOrder = await prisma.modelConfig.aggregate({ _max: { sortOrder: true } });
    const model = await prisma.modelConfig.create({
      data: {
        provider,
        name,
        purpose,
        apiFormat: apiFormat || "sora",
        sortOrder: (maxOrder._max.sortOrder || 0) + 1,
      },
    });

    return NextResponse.json({ success: true, model });
  } catch (error) {
    return NextResponse.json(
      { error: `添加模型失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
