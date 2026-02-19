import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

// GET /api/projects/[id]/assets — 获取剧本总素材库
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;

    const [characters, scenes, props] = await Promise.all([
      prisma.character.findMany({
        where: { projectId },
        include: {
          chapterLinks: { include: { chapter: { select: { id: true, title: true } } } },
        },
        orderBy: { code: "asc" },
      }),
      prisma.scene.findMany({
        where: { projectId },
        include: {
          chapterLinks: { include: { chapter: { select: { id: true, title: true } } } },
        },
        orderBy: { code: "asc" },
      }),
      prisma.prop.findMany({
        where: { projectId },
        include: {
          chapterLinks: { include: { chapter: { select: { id: true, title: true } } } },
        },
        orderBy: { code: "asc" },
      }),
    ]);

    return NextResponse.json({ characters, scenes, props });
  } catch (error) {
    return NextResponse.json(
      { error: `获取素材库失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

// POST /api/projects/[id]/assets — 添加素材到本章或创建新素材
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const body = await request.json();
    const { action, type, assetIds, chapterId, data } = body;

    // action: "link" - 从总素材库关联到本章
    // action: "create" - 创建新素材
    if (action === "link") {
      // 将素材关联到本章
      if (!chapterId || !assetIds || !Array.isArray(assetIds) || assetIds.length === 0) {
        return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
      }

      const results = { characters: 0, scenes: 0, props: 0 };

      for (const assetId of assetIds) {
        if (type === "character") {
          // 检查是否已关联
          const existing = await prisma.chapterCharacter.findUnique({
            where: { chapterId_chapterId: { chapterId, characterId: assetId } },
          });
          if (!existing) {
            await prisma.chapterCharacter.create({
              data: { chapterId, characterId: assetId },
            });
            results.characters++;
          }
        } else if (type === "scene") {
          const existing = await prisma.chapterScene.findUnique({
            where: { chapterId_sceneId: { chapterId, sceneId: assetId } },
          });
          if (!existing) {
            await prisma.chapterScene.create({
              data: { chapterId, sceneId: assetId },
            });
            results.scenes++;
          }
        } else if (type === "prop") {
          const existing = await prisma.chapterProp.findUnique({
            where: { chapterId_propId: { chapterId, propId: assetId } },
          });
          if (!existing) {
            await prisma.chapterProp.create({
              data: { chapterId, propId: assetId },
            });
            results.props++;
          }
        }
      }

      return NextResponse.json({ success: true, message: `已关联 ${results.characters + results.scenes + results.props} 个素材到本章`, results });
    }

    if (action === "create") {
      // 创建新素材
      if (!type || !data) {
        return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
      }

      // 获取当前最大的编号
      let maxCode = "";
      if (type === "character") {
        const chars = await prisma.character.findMany({
          where: { projectId },
          orderBy: { code: "desc" },
          take: 1,
        });
        maxCode = chars.length > 0 ? chars[0].code : "C000";
      } else if (type === "scene") {
        const scenes = await prisma.scene.findMany({
          where: { projectId },
          orderBy: { code: "desc" },
          take: 1,
        });
        maxCode = scenes.length > 0 ? scenes[0].code : "S000";
      } else if (type === "prop") {
        const props = await prisma.prop.findMany({
          where: { projectId },
          orderBy: { code: "desc" },
          take: 1,
        });
        maxCode = props.length > 0 ? props[0].code : "P000";
      }

      const prefix = maxCode.replace(/\d+/, "");
      const num = parseInt(maxCode.replace(/\D/g, "")) || 0;
      const newCode = `${prefix}${String(num + 1).padStart(3, "0")}`;

      let newAsset;
      if (type === "character") {
        newAsset = await prisma.character.create({
          data: {
            projectId,
            code: newCode,
            name: data.name || "新角色",
            appearance: data.appearance || "",
            costume: data.costume || "",
            hairStyle: data.hairStyle || "",
            personality: data.personality || "",
            version: 1,
            imageStatus: "none",
          },
        });

        // 如果指定了章节，同时关联到本章
        if (chapterId) {
          await prisma.chapterCharacter.create({
            data: { chapterId, characterId: newAsset.id },
          });
        }
      } else if (type === "scene") {
        newAsset = await prisma.scene.create({
          data: {
            projectId,
            code: newCode,
            location: data.location || "新场景",
            description: data.description || "",
            version: 1,
            imageStatus: "none",
          },
        });

        if (chapterId) {
          await prisma.chapterScene.create({
            data: { chapterId, sceneId: newAsset.id },
          });
        }
      } else if (type === "prop") {
        newAsset = await prisma.prop.create({
          data: {
            projectId,
            code: newCode,
            name: data.name || "新道具",
            description: data.description || "",
            characterId: data.characterId || null,
            version: 1,
            imageStatus: "none",
          },
        });

        if (chapterId) {
          await prisma.chapterProp.create({
            data: { chapterId, propId: newAsset.id },
          });
        }
      } else {
        return NextResponse.json({ error: "无效的素材类型" }, { status: 400 });
      }

      return NextResponse.json({ success: true, message: "素材已创建", asset: newAsset });
    }

    return NextResponse.json({ error: "无效的操作" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: `操作失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}