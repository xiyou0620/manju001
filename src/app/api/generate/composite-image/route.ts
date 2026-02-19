import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { compositeImages } from "@/lib/image-composite";
import { createTask, completeTask, failTask } from "@/lib/task-helper";

/**
 * POST /api/generate/composite-image
 * 
 * 拼接图合成接口
 * 
 * body: {
 *   shotId: string,
 *   selectedAssets: Array<{
 *     type: "character" | "scene" | "prop" | "storyboard",
 *     id: string,        // 素材ID（storyboard时为shotId）
 *     code: string,      // 编号 C001/S001/P001 或 "分镜#N"
 *     name: string,      // 名称
 *     imageUrl: string,   // 本地图片路径
 *   }>
 * }
 * 
 * 流程：
 * 1. 前置检查：分镜图必须已锁定
 * 2. 校验：至少选中2张（分镜图+至少1张其他）
 * 3. 按选中的资源，使用 Sharp 进行图片拼接
 * 4. 每张子图下方添加中文标注
 * 5. 保存拼接图到本地
 * 6. 更新分镜的 compositeImageUrl 和 compositeImageStatus
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { shotId, selectedAssets } = body;

    if (!shotId) {
      return NextResponse.json({ error: "缺少 shotId" }, { status: 400 });
    }

    if (!selectedAssets || !Array.isArray(selectedAssets) || selectedAssets.length < 2) {
      return NextResponse.json({ error: "至少需要选择2张图片（分镜图 + 至少1张其他资源图）" }, { status: 400 });
    }

    // 1. 读取分镜
    const shot = await prisma.shot.findUnique({
      where: { id: shotId },
      include: { chapter: true },
    });

    if (!shot) {
      return NextResponse.json({ error: "分镜不存在" }, { status: 404 });
    }

    // 2. 前置检查：分镜图必须已锁定
    if (shot.storyboardImageStatus !== "locked") {
      return NextResponse.json({ error: "分镜图尚未锁定，请先锁定分镜图后再进行拼接" }, { status: 400 });
    }

    // 3. 校验分镜图是否在选中列表中（必选）
    const hasStoryboard = selectedAssets.some(
      (a: { type: string }) => a.type === "storyboard"
    );
    if (!hasStoryboard) {
      return NextResponse.json({ error: "分镜图为必选项，不可取消" }, { status: 400 });
    }

    // 4. 构建拼接项列表
    const typeLabels: Record<string, string> = {
      character: "角色图参考",
      scene: "场景图参考",
      prop: "道具图参考",
      storyboard: "分镜图参考",
    };

    const compositeItems = selectedAssets.map(
      (asset: { type: string; code: string; name: string; imageUrl: string }) => ({
        imagePath: asset.imageUrl,
        label: asset.type === "storyboard"
          ? `分镜#${shot.shotNumber} ${typeLabels[asset.type]}`
          : `${asset.code}-${asset.name} ${typeLabels[asset.type] || "参考"}`,
      })
    );

    // 5. 创建任务记录 + 更新状态
    const task = await createTask({
      type: "composite",
      projectId: shot.chapter.projectId,
      chapterId: shot.chapterId,
      targetId: shotId,
      targetType: "shot",
      requestParams: { selectedCount: compositeItems.length },
    });

    await prisma.shot.update({
      where: { id: shotId },
      data: { compositeImageStatus: "generating" },
    });

    // 6. 执行拼接
    const result = await compositeImages(compositeItems, "shots");

    if (result.success) {
      await prisma.shot.update({
        where: { id: shotId },
        data: { compositeImageUrl: result.localPath!, compositeImageStatus: "done" },
      });
      await completeTask(task.id, { imageUrl: result.localPath });
      return NextResponse.json({ success: true, imageUrl: result.localPath, taskId: task.id });
    } else {
      await prisma.shot.update({
        where: { id: shotId },
        data: { compositeImageStatus: "failed" },
      });
      await failTask(task.id, result.error || "拼接失败");
      return NextResponse.json({ success: false, error: result.error, taskId: task.id });
    }
  } catch (error) {
    return NextResponse.json(
      { error: `拼接图合成失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
