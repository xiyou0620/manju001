import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

/**
 * PUT /api/shots/[shotId]/characters
 * 
 * 更新分镜中的角色关联（切换角色版本）
 * 
 * 请求体：
 * {
 *   characterId: "新的角色ID"
 * }
 */

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ shotId: string }> }
) {
  try {
    const { shotId } = await params;
    const body = await request.json();
    const { characterId } = body;

    if (!characterId) {
      return NextResponse.json(
        { error: "缺少角色ID" },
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

    // 检查角色是否存在
    const character = await prisma.character.findUnique({
      where: { id: characterId },
    });

    if (!character) {
      return NextResponse.json(
        { error: "角色不存在" },
        { status: 404 }
      );
    }

    // 更新分镜中的角色关联
    const shotCharacter = await prisma.shotCharacter.findFirst({
      where: { shotId },
    });

    if (shotCharacter) {
      await prisma.shotCharacter.update({
        where: { id: shotCharacter.id },
        data: { characterId },
      });
    } else {
      // 如果没有关联，创建新的关联
      await prisma.shotCharacter.create({
        data: { shotId, characterId },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: `更新分镜角色失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

/**
 * GET /api/shots/[shotId]/characters
 * 
 * 获取分镜中的所有角色及其可用版本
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

    // 获取当前分镜关联的角色
    const shotCharacters = await prisma.shotCharacter.findMany({
      where: { shotId },
      include: {
        character: true,
      },
    });

    // 获取项目中所有同名角色（按名字分组）
    const allCharacters = await prisma.character.findMany({
      where: { projectId },
      orderBy: [{ name: "asc" }, { version: "asc" }],
    });

    // 按名字分组，找出每个角色的所有版本
    const characterVersions = new Map<string, typeof allCharacters>();
    for (const char of allCharacters) {
      if (!characterVersions.has(char.name)) {
        characterVersions.set(char.name, []);
      }
      characterVersions.get(char.name)!.push(char);
    }

    // 构建返回数据
    const result = shotCharacters.map((sc) => {
      const currentChar = sc.character;
      const allVersions = characterVersions.get(currentChar.name) || [];
      const hasMultipleVersions = allVersions.length > 1;

      return {
        shotCharacterId: sc.id,
        currentCharacter: {
          id: currentChar.id,
          code: currentChar.code,
          name: currentChar.name,
          version: currentChar.version,
          appearance: currentChar.appearance,
          costume: currentChar.costume,
          hairStyle: currentChar.hairStyle,
          personality: currentChar.personality,
        },
        allVersions: allVersions.map((v) => ({
          id: v.id,
          code: v.code,
          name: v.name,
          version: v.version,
          appearance: v.appearance,
          costume: v.costume,
          hairStyle: v.hairStyle,
          personality: v.personality,
        })),
        hasMultipleVersions,
      };
    });

    return NextResponse.json({ characters: result });
  } catch (error) {
    return NextResponse.json(
      { error: `获取分镜角色失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
