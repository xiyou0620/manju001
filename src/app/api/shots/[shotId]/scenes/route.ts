import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

/**
 * PUT /api/shots/[shotId]/scenes
 * 
 * 更新分镜中的场景关联（切换场景版本）
 * 
 * 请求体：
 * {
 *   sceneId: "新的场景ID"
 * }
 */

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ shotId: string }> }
) {
  try {
    const { shotId } = await params;
    const body = await request.json();
    const { sceneId } = body;

    if (!sceneId) {
      return NextResponse.json(
        { error: "缺少场景ID" },
        { status: 400 }
      );
    }

    // 检查分镜是否存在
    const shot = await prisma.shot.findUnique({
      where: { id: shotId },
    });

    if (!shot) {
      return NextResponse.json(
        { error: "分镜不存在" },
        { status: 404 }
      );
    }

    // 检查场景是否存在
    const scene = await prisma.scene.findUnique({
      where: { id: sceneId },
    });

    if (!scene) {
      return NextResponse.json(
        { error: "场景不存在" },
        { status: 404 }
      );
    }

    // 更新分镜中的场景关联
    const shotScene = await prisma.shotScene.findFirst({
      where: { shotId },
    });

    if (shotScene) {
      await prisma.shotScene.update({
        where: { id: shotScene.id },
        data: { sceneId },
      });
    } else {
      // 如果没有关联，创建新的关联
      await prisma.shotScene.create({
        data: { shotId, sceneId },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: `更新分镜场景失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

/**
 * GET /api/shots/[shotId]/scenes
 * 
 * 获取分镜中的所有场景及其可用版本
 */

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ shotId: string }> }
) {
  try {
    const { shotId } = await params;

    // 获取分镜信息
    const shot = await prisma.shot.findUnique({
      where: { id: shotId },
      include: {
        chapter: {
          select: { projectId: true },
        },
      },
    });

    if (!shot) {
      return NextResponse.json(
        { error: "分镜不存在" },
        { status: 404 }
      );
    }

    const projectId = shot.chapter.projectId;

    // 获取当前分镜关联的场景
    const shotScenes = await prisma.shotScene.findMany({
      where: { shotId },
      include: {
        scene: true,
      },
    });

    // 获取项目中所有同名场景（按 location 分组）
    const allScenes = await prisma.scene.findMany({
      where: { projectId },
      orderBy: [{ location: "asc" }, { version: "asc" }],
    });

    // 按 location 分组，找出每个场景的所有版本
    const sceneVersions = new Map<string, typeof allScenes>();
    for (const scene of allScenes) {
      if (!sceneVersions.has(scene.location)) {
        sceneVersions.set(scene.location, []);
      }
      sceneVersions.get(scene.location)!.push(scene);
    }

    // 构建返回数据
    const result = shotScenes.map((ss) => {
      const currentScene = ss.scene;
      const allVersions = sceneVersions.get(currentScene.location) || [];
      const hasMultipleVersions = allVersions.length > 1;

      return {
        shotSceneId: ss.id,
        currentScene: {
          id: currentScene.id,
          code: currentScene.code,
          location: currentScene.location,
          version: currentScene.version,
          description: currentScene.description,
        },
        allVersions: allVersions.map((v) => ({
          id: v.id,
          code: v.code,
          location: v.location,
          version: v.version,
          description: v.description,
        })),
        hasMultipleVersions,
      };
    });

    return NextResponse.json({ scenes: result });
  } catch (error) {
    return NextResponse.json(
      { error: `获取分镜场景失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
