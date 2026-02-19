import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

/**
 * PUT /api/assets/[type]/[id] — 更新素材状态（锁定/解锁等）
 * 
 * type: "character" | "scene" | "prop"
 * body: { imageStatus?: string, ... }
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const { type, id } = await params;
    const body = await request.json();

    if (type === "character") {
      const updated = await prisma.character.update({
        where: { id },
        data: {
          ...(body.imageStatus !== undefined && { imageStatus: body.imageStatus }),
          ...(body.name !== undefined && { name: body.name }),
          ...(body.appearance !== undefined && { appearance: body.appearance }),
          ...(body.costume !== undefined && { costume: body.costume }),
          ...(body.hairStyle !== undefined && { hairStyle: body.hairStyle }),
          ...(body.personality !== undefined && { personality: body.personality }),
        },
      });
      return NextResponse.json({ success: true, data: updated });
    } else if (type === "scene") {
      const updated = await prisma.scene.update({
        where: { id },
        data: {
          ...(body.imageStatus !== undefined && { imageStatus: body.imageStatus }),
          ...(body.location !== undefined && { location: body.location }),
          ...(body.description !== undefined && { description: body.description }),
        },
      });
      return NextResponse.json({ success: true, data: updated });
    } else if (type === "prop") {
      const updated = await prisma.prop.update({
        where: { id },
        data: {
          ...(body.imageStatus !== undefined && { imageStatus: body.imageStatus }),
          ...(body.name !== undefined && { name: body.name }),
          ...(body.description !== undefined && { description: body.description }),
        },
      });
      return NextResponse.json({ success: true, data: updated });
    }

    return NextResponse.json({ error: `不支持的素材类型: ${type}` }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: `更新失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/assets/[type]/[id] — 永久删除素材
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const { type, id } = await params;

    if (type === "character") {
      await prisma.character.delete({ where: { id } });
    } else if (type === "scene") {
      await prisma.scene.delete({ where: { id } });
    } else if (type === "prop") {
      await prisma.prop.delete({ where: { id } });
    } else {
      return NextResponse.json({ error: `不支持的素材类型: ${type}` }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: `删除失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
