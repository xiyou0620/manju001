import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

// DELETE /api/settings/models/[id] — 删除模型
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await prisma.modelConfig.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: `删除模型失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
