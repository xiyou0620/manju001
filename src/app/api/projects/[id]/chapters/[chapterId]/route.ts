import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

// GET /api/projects/[id]/chapters/[chapterId]
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; chapterId: string }> }
) {
  try {
    const { chapterId } = await params;
    const chapter = await prisma.chapter.findUnique({
      where: { id: chapterId },
      include: {
        shots: {
          orderBy: { shotNumber: "asc" },
          include: {
            dialogues: { orderBy: { sortOrder: "asc" } },
            characterLinks: { include: { character: true } },
            sceneLinks: { include: { scene: true } },
            propLinks: { include: { prop: true } },
          },
        },
      },
    });

    if (!chapter) {
      return NextResponse.json({ error: "章节不存在" }, { status: 404 });
    }

    return NextResponse.json(chapter);
  } catch (error) {
    return NextResponse.json(
      { error: `获取章节详情失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

// PUT /api/projects/[id]/chapters/[chapterId]
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string; chapterId: string }> }
) {
  try {
    const { chapterId } = await params;
    const body = await request.json();
    const { title, aspectRatio, storyText } = body;

    const chapter = await prisma.chapter.update({
      where: { id: chapterId },
      data: {
        ...(title !== undefined && { title: title.trim() }),
        ...(aspectRatio !== undefined && { aspectRatio }),
        ...(storyText !== undefined && { storyText }),
      },
    });

    return NextResponse.json({ success: true, chapter });
  } catch (error) {
    return NextResponse.json(
      { error: `更新章节失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

// DELETE /api/projects/[id]/chapters/[chapterId]
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; chapterId: string }> }
) {
  try {
    const { chapterId } = await params;
    await prisma.chapter.delete({ where: { id: chapterId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: `删除章节失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
