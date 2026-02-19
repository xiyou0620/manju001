import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

/**
 * GET /api/tasks — 获取任务列表
 * 
 * query params:
 *   status: "processing" | "completed" | "failed" | "all" (default: "all")
 *   limit: number (default: 50)
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "all";
    const limit = parseInt(searchParams.get("limit") || "50");

    const where = status === "all" ? {} : { status };

    const tasks = await prisma.task.findMany({
      where,
      orderBy: [
        { status: "asc" }, // processing first
        { createdAt: "desc" },
      ],
      take: limit,
    });

    // 统计数量
    const counts = await prisma.task.groupBy({
      by: ["status"],
      _count: { id: true },
    });

    const summary = {
      processing: 0,
      completed: 0,
      failed: 0,
      pending: 0,
    };
    counts.forEach((c) => {
      if (c.status in summary) {
        summary[c.status as keyof typeof summary] = c._count.id;
      }
    });

    return NextResponse.json({ tasks, summary });
  } catch (error) {
    return NextResponse.json(
      { error: `获取任务列表失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

/**
 * POST /api/tasks — 创建任务
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const task = await prisma.task.create({
      data: {
        type: body.type,
        status: "processing",
        progress: 0,
        model: body.model || null,
        projectId: body.projectId || null,
        chapterId: body.chapterId || null,
        targetId: body.targetId || null,
        targetType: body.targetType || null,
        requestParams: body.requestParams ? JSON.stringify(body.requestParams) : null,
        startedAt: new Date(),
      },
    });
    return NextResponse.json({ task });
  } catch (error) {
    return NextResponse.json(
      { error: `创建任务失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/tasks — 清除已完成和失败的任务
 * DELETE /api/tasks?taskId=xxx — 删除指定任务
 */
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const taskId = searchParams.get("taskId");

    // 如果指定了taskId，删除单个任务
    if (taskId) {
      await prisma.task.delete({ where: { id: taskId } });
      return NextResponse.json({ success: true, message: "任务已删除" });
    }

    // 否则清除已完成和失败的任务
    const result = await prisma.task.deleteMany({
      where: {
        status: { in: ["completed", "failed"] },
      },
    });
    return NextResponse.json({ deleted: result.count });
  } catch (error) {
    return NextResponse.json(
      { error: `清除任务失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
