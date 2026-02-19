import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

// GET /api/settings/prompts/[type] — 读取某类提示词
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ type: string }> }
) {
  try {
    const { type } = await params;
    const prompt = await prisma.promptTemplate.findUnique({ where: { type } });
    if (!prompt) {
      return NextResponse.json({ error: `未找到类型为 "${type}" 的提示词模板` }, { status: 404 });
    }
    return NextResponse.json(prompt);
  } catch (error) {
    return NextResponse.json(
      { error: `读取提示词失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

// PUT /api/settings/prompts/[type] — 保存某类提示词
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ type: string }> }
) {
  try {
    const { type } = await params;
    const body = await request.json();
    const { name, content, variables } = body;

    if (!name || !content) {
      return NextResponse.json({ error: "缺少必填字段: name, content" }, { status: 400 });
    }

    const prompt = await prisma.promptTemplate.upsert({
      where: { type },
      update: { name, content, variables: variables || "[]" },
      create: { type, name, content, variables: variables || "[]" },
    });

    return NextResponse.json({ success: true, prompt });
  } catch (error) {
    return NextResponse.json(
      { error: `保存提示词失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
