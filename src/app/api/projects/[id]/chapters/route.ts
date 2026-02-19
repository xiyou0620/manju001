import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

// GET /api/projects/[id]/chapters
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const chapters = await prisma.chapter.findMany({
      where: { projectId: id },
      include: {
        _count: { select: { shots: true } },
      },
      orderBy: { sortOrder: "asc" },
    });

    return NextResponse.json(chapters);
  } catch (error) {
    return NextResponse.json(
      { error: `获取章节列表失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

// POST /api/projects/[id]/chapters
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { title, aspectRatio } = body;

    if (!title || !title.trim()) {
      return NextResponse.json({ error: "章节标题不能为空" }, { status: 400 });
    }

    const maxOrder = await prisma.chapter.aggregate({
      where: { projectId: id },
      _max: { sortOrder: true },
    });

    const chapter = await prisma.chapter.create({
      data: {
        projectId: id,
        title: title.trim(),
        aspectRatio: aspectRatio || "16:9",
        sortOrder: (maxOrder._max.sortOrder || 0) + 1,
      },
    });

    return NextResponse.json({ success: true, chapter });
  } catch (error) {
    return NextResponse.json(
      { error: `创建章节失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
