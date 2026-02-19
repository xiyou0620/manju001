import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

// GET /api/projects — 获取项目列表
export async function GET() {
  try {
    const projects = await prisma.project.findMany({
      include: {
        _count: { select: { chapters: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const result = projects.map((p) => ({
      ...p,
      chapterCount: p._count.chapters,
    }));

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: `获取项目列表失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

// POST /api/projects — 创建项目
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, description } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: "项目名称不能为空" }, { status: 400 });
    }

    const project = await prisma.project.create({
      data: { name: name.trim(), description: description?.trim() || "" },
    });

    return NextResponse.json({ success: true, project });
  } catch (error) {
    return NextResponse.json(
      { error: `创建项目失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
