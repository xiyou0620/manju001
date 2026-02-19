import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

// PUT /api/shots/[shotId] — 更新分镜字段
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ shotId: string }> }
) {
  try {
    const { shotId } = await params;
    const body = await request.json();
    
    const shot = await prisma.shot.update({
      where: { id: shotId },
      data: {
        ...(body.camera !== undefined && { camera: body.camera }),
        ...(body.cameraMovement !== undefined && { cameraMovement: body.cameraMovement }),
        ...(body.narration !== undefined && { narration: body.narration }),
        ...(body.characterDesc !== undefined && { characterDesc: body.characterDesc }),
        ...(body.sceneDesc !== undefined && { sceneDesc: body.sceneDesc }),
        ...(body.storyboardImageStatus !== undefined && { storyboardImageStatus: body.storyboardImageStatus }),
        ...(body.compositeImageStatus !== undefined && { compositeImageStatus: body.compositeImageStatus }),
        ...(body.videoStatus !== undefined && { videoStatus: body.videoStatus }),
      },
    });

    return NextResponse.json({ success: true, shot });
  } catch (error) {
    return NextResponse.json(
      { error: `更新分镜失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
