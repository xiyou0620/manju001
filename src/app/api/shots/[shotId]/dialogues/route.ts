import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

// POST /api/shots/[shotId]/dialogues — 添加对话
export async function POST(
  request: Request,
  { params }: { params: Promise<{ shotId: string }> }
) {
  try {
    const { shotId } = await params;
    const body = await request.json();
    const { speaker, content } = body;

    const maxOrder = await prisma.dialogue.aggregate({
      where: { shotId },
      _max: { sortOrder: true },
    });

    const dialogue = await prisma.dialogue.create({
      data: {
        shotId,
        speaker: speaker || "",
        content: content || "",
        sortOrder: (maxOrder._max.sortOrder || 0) + 1,
      },
    });

    return NextResponse.json({ success: true, dialogue });
  } catch (error) {
    return NextResponse.json(
      { error: `添加对话失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

// PUT /api/shots/[shotId]/dialogues — 更新对话
export async function PUT(
  request: Request,
) {
  try {
    const body = await request.json();
    const { dialogueId, speaker, content } = body;

    if (!dialogueId) {
      return NextResponse.json({ error: "缺少 dialogueId" }, { status: 400 });
    }

    const dialogue = await prisma.dialogue.update({
      where: { id: dialogueId },
      data: {
        ...(speaker !== undefined && { speaker }),
        ...(content !== undefined && { content }),
      },
    });

    return NextResponse.json({ success: true, dialogue });
  } catch (error) {
    return NextResponse.json(
      { error: `更新对话失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

// DELETE /api/shots/[shotId]/dialogues
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const dialogueId = searchParams.get("dialogueId");
    
    if (!dialogueId) {
      return NextResponse.json({ error: "缺少 dialogueId" }, { status: 400 });
    }

    await prisma.dialogue.delete({ where: { id: dialogueId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: `删除对话失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
