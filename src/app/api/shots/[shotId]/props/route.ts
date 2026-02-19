import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

/**
 * PUT /api/shots/[shotId]/props
 * 
 * 更新分镜中的道具关联（切换道具版本）
 * 
 * 请求体：
 * {
 *   propId: "新的道具ID"
 * }
 */

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ shotId: string }> }
) {
  try {
    const { shotId } = await params;
    const body = await request.json();
    const { propId } = body;

    if (!propId) {
      return NextResponse.json(
        { error: "缺少道具ID" },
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

    // 检查道具是否存在
    const prop = await prisma.prop.findUnique({
      where: { id: propId },
    });

    if (!prop) {
      return NextResponse.json(
        { error: "道具不存在" },
        { status: 404 }
      );
    }

    // 更新分镜中的道具关联
    const shotProp = await prisma.shotProp.findFirst({
      where: { shotId },
    });

    if (shotProp) {
      await prisma.shotProp.update({
        where: { id: shotProp.id },
        data: { propId },
      });
    } else {
      // 如果没有关联，创建新的关联
      await prisma.shotProp.create({
        data: { shotId, propId },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: `更新分镜道具失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

/**
 * GET /api/shots/[shotId]/props
 * 
 * 获取分镜中的所有道具及其可用版本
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

    // 获取当前分镜关联的道具
    const shotProps = await prisma.shotProp.findMany({
      where: { shotId },
      include: {
        prop: true,
      },
    });

    // 获取项目中所有同名道具（按 name 分组）
    const allProps = await prisma.prop.findMany({
      where: { projectId },
      orderBy: [{ name: "asc" }, { version: "asc" }],
    });

    // 按 name 分组，找出每个道具的所有版本
    const propVersions = new Map<string, typeof allProps>();
    for (const prop of allProps) {
      if (!propVersions.has(prop.name)) {
        propVersions.set(prop.name, []);
      }
      propVersions.get(prop.name)!.push(prop);
    }

    // 构建返回数据
    const result = shotProps.map((sp) => {
      const currentProp = sp.prop;
      const allVersions = propVersions.get(currentProp.name) || [];
      const hasMultipleVersions = allVersions.length > 1;

      return {
        shotPropId: sp.id,
        currentProp: {
          id: currentProp.id,
          code: currentProp.code,
          name: currentProp.name,
          version: currentProp.version,
          description: currentProp.description,
        },
        allVersions: allVersions.map((v) => ({
          id: v.id,
          code: v.code,
          name: v.name,
          version: v.version,
          description: v.description,
        })),
        hasMultipleVersions,
      };
    });

    return NextResponse.json({ props: result });
  } catch (error) {
    return NextResponse.json(
      { error: `获取分镜道具失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
