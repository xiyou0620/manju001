import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

/**
 * GET /api/projects/[id]/assets/duplicates
 * 
 * 获取项目中重复的角色/场景/道具
 * 按 name 字段分组，找出有多个版本的数据
 */

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;

    // 获取所有角色
    const characters = await prisma.character.findMany({
      where: { projectId },
      orderBy: [{ name: "asc" }, { version: "asc" }],
    });

    // 获取所有场景
    const scenes = await prisma.scene.findMany({
      where: { projectId },
      orderBy: [{ location: "asc" }, { version: "asc" }],
    });

    // 获取所有道具
    const props = await prisma.prop.findMany({
      where: { projectId },
      orderBy: [{ name: "asc" }, { version: "asc" }],
    });

    // 按 name 分组，找出重复的
    const findDuplicates = <T extends { name: string; code: string; version: number }[]>(
      items: T
    ) => {
      const map = new Map<string, typeof items>();
      for (const item of items) {
        const key = item.name;
        if (!map.has(key)) {
          map.set(key, []);
        }
        map.get(key)!.push(item);
      }
      // 只返回有多个版本的
      const duplicates: { name: string; items: typeof items }[] = [];
      for (const [name, group] of map) {
        if (group.length > 1) {
          duplicates.push({ name, items: group });
        }
      }
      return duplicates;
    };

    const duplicateCharacters = findDuplicates(characters);
    const duplicateScenes = findDuplicates(scenes);
    const duplicateProps = findDuplicates(props);

    return NextResponse.json({
      characters: duplicateCharacters,
      scenes: duplicateScenes,
      props: duplicateProps,
    });
  } catch (error) {
    return NextResponse.json(
      { error: `获取重复素材失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
