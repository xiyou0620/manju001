import { prisma } from "@/lib/prisma";

/**
 * 任务管理辅助工具
 * 
 * 在各生成API中使用，统一管理任务记录
 */

export async function createTask(params: {
  type: string;
  model?: string;
  projectId?: string;
  chapterId?: string;
  targetId?: string;
  targetType?: string;
  requestParams?: Record<string, unknown>;
}) {
  return prisma.task.create({
    data: {
      type: params.type,
      status: "processing",
      progress: 0,
      model: params.model || null,
      projectId: params.projectId || null,
      chapterId: params.chapterId || null,
      targetId: params.targetId || null,
      targetType: params.targetType || null,
      requestParams: params.requestParams ? JSON.stringify(params.requestParams) : null,
      startedAt: new Date(),
    },
  });
}

export async function updateTaskProgress(taskId: string, progress: number) {
  return prisma.task.update({
    where: { id: taskId },
    data: { progress },
  });
}

export async function completeTask(taskId: string, responseData?: unknown) {
  return prisma.task.update({
    where: { id: taskId },
    data: {
      status: "completed",
      progress: 100,
      completedAt: new Date(),
      responseData: responseData ? JSON.stringify(responseData) : null,
    },
  });
}

export async function failTask(taskId: string, errorMessage: string, responseData?: unknown) {
  return prisma.task.update({
    where: { id: taskId },
    data: {
      status: "failed",
      completedAt: new Date(),
      errorMessage,
      responseData: responseData ? JSON.stringify(responseData) : null,
    },
  });
}
