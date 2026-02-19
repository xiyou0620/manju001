import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

/**
 * PUT /api/tasks/[taskId] — 更新任务状态
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ taskId: string }> }
) {
  try {
    const { taskId } = await params;
    const body = await request.json();

    const data: Record<string, unknown> = {};
    if (body.status !== undefined) data.status = body.status;
    if (body.progress !== undefined) data.progress = body.progress;
    if (body.errorMessage !== undefined) data.errorMessage = body.errorMessage;
    if (body.responseData !== undefined) data.responseData = typeof body.responseData === "string" ? body.responseData : JSON.stringify(body.responseData);
    if (body.status === "completed" || body.status === "failed") data.completedAt = new Date();

    const task = await prisma.task.update({
      where: { id: taskId },
      data,
    });

    return NextResponse.json({ task });
  } catch (error) {
    return NextResponse.json(
      { error: `更新任务失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
