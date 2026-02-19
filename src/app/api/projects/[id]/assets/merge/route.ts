import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

/**
 * POST /api/projects/[id]/assets/merge
 * 
 * 合并重复素材
 * 
 * 请求体：
 * {
 *   type: "character" | "scene" | "prop",
 *   masterId: "要保留的主版本ID",
 *   deleteIds: ["要删除的版本ID列表"]
 * }
 * 
 * 行为：
 * 1. 保留 masterId 对应的记录（第一个版本的所有字段）
 * 2. 将所有分镜中关联到 deleteIds 的记录更新为 masterId
 * 3. 删除 deleteIds 对应的记录
 */

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const body = await request.json();
    const { type, masterId, deleteIds } = body as {
      type: "character" | "scene" | "prop";
      masterId: string;
      deleteIds: string[];
    };

    if (!type || !masterId || !Array.isArray(deleteIds) || deleteIds.length === 0) {
      return NextResponse.json(
        { error: "缺少必要参数" },
        { status: 400 }
      );
    }

    // 验证 masterId 存在
    let masterRecord;
    if (type === "character") {
      masterRecord = await prisma.character.findUnique({ where: { id: masterId } });
    } else if (type === "scene") {
      masterRecord = await prisma.scene.findUnique({ where: { id: masterId } });
    } else {
      masterRecord = await prisma.prop.findUnique({ where: { id: masterId } });
    }

    if (!masterRecord) {
      return NextResponse.json(
        { error: "主版本不存在" },
        { status: 400 }
      );
    }

    // 更新分镜关联
    let updatedShotsCount = 0;
    if (type === "character") {
      // 查找所有使用到这些角色的分镜
      const shotCharacters = await prisma.shotCharacter.findMany({
        where: { characterId: { in: deleteIds } },
      });
      
      for (const sc of shotCharacters) {
        // 更新为 masterId
        await prisma.shotCharacter.update({
          where: { id: sc.id },
          data: { characterId: masterId },
        });
      }
      updatedShotsCount = shotCharacters.length;

      // 查找所有使用到这些角色的章节
      const chapterCharacters = await prisma.chapterCharacter.findMany({
        where: { characterId: { in: deleteIds } },
      });
      
      // 删除旧的章节关联
      await prisma.chapterCharacter.deleteMany({
        where: { characterId: { in: deleteIds } },
      });
      
      // 确保主版本的章节关联存在
      for (const cc of chapterCharacters) {
        await prisma.chapterCharacter.upsert({
          where: {
            chapterId_characterId: {
              chapterId: cc.chapterId,
              characterId: masterId,
            },
          },
          update: {},
          create: {
            chapterId: cc.chapterId,
            characterId: masterId,
          },
        });
      }

    } else if (type === "scene") {
      // 查找所有使用到这些场景的分镜
      const shotScenes = await prisma.shotScene.findMany({
        where: { sceneId: { in: deleteIds } },
      });
      
      for (const ss of shotScenes) {
        await prisma.shotScene.update({
          where: { id: ss.id },
          data: { sceneId: masterId },
        });
      }
      updatedShotsCount = shotScenes.length;

      // 处理章节关联
      const chapterScenes = await prisma.chapterScene.findMany({
        where: { sceneId: { in: deleteIds } },
      });
      
      await prisma.chapterScene.deleteMany({
        where: { sceneId: { in: deleteIds } },
      });
      
      for (const cs of chapterScenes) {
        await prisma.chapterScene.upsert({
          where: {
            chapterId_sceneId: {
              chapterId: cs.chapterId,
              sceneId: masterId,
            },
          },
          update: {},
          create: {
            chapterId: cs.chapterId,
            sceneId: masterId,
          },
        });
      }

    } else {
      // prop
      const shotProps = await prisma.shotProp.findMany({
        where: { propId: { in: deleteIds } },
      });
      
      for (const sp of shotProps) {
        await prisma.shotProp.update({
          where: { id: sp.id },
          data: { propId: masterId },
        });
      }
      updatedShotsCount = shotProps.length;

      // 处理章节关联
      const chapterProps = await prisma.chapterProp.findMany({
        where: { propId: { in: deleteIds } },
      });
      
      await prisma.chapterProp.deleteMany({
        where: { propId: { in: deleteIds } },
      });
      
      for (const cp of chapterProps) {
        await prisma.chapterProp.upsert({
          where: {
            chapterId_propId: {
              chapterId: cp.chapterId,
              propId: masterId,
            },
          },
          update: {},
          create: {
            chapterId: cp.chapterId,
            propId: masterId,
          },
        });
      }
    }

    // 删除重复的记录
    if (type === "character") {
      await prisma.character.deleteMany({ where: { id: { in: deleteIds } } });
    } else if (type === "scene") {
      await prisma.scene.deleteMany({ where: { id: { in: deleteIds } } });
    } else {
      await prisma.prop.deleteMany({ where: { id: { in: deleteIds } } });
    }

    return NextResponse.json({
      success: true,
      message: `已合并素材，更新了 ${updatedShotsCount} 个分镜的关联`,
    });
  } catch (error) {
    return NextResponse.json(
      { error: `合并素材失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
