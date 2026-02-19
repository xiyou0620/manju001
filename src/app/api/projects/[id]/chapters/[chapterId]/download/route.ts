import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import archiver from "archiver";
import fs from "fs";
import path from "path";
import { Readable } from "stream";

/**
 * GET /api/projects/[id]/chapters/[chapterId]/download
 * 
 * 批量下载章节视频/描述（ZIP包）
 * 
 * Query参数:
 * - type: "video" (默认) - 视频+描述, "desc" - 仅描述文件
 * 
 * ZIP结构（视频+描述）：
 * {章节名}/
 *   分镜01_视频.mp4
 *   分镜01_描述.txt
 *   分镜02_视频.mp4
 *   分镜02_描述.txt
 *   ...
 * 
 * 分镜描述.txt 内容：
 *   【分镜 #N】
 *   镜头: xxx
 *   运镜: xxx
 *   ----
 *   【解说】
 *   xxx
 *   ----
 *   【对话】
 *   角色A：对话内容
 *   ----
 *   【角色描述】
 *   xxx
 *   ----
 *   【场景描述】
 *   xxx
 *   ----
 *   【道具】
 *   xxx
 * 
 * 仅描述文件ZIP结构：
 * {章节名}_描述/
 *   分镜01_描述.txt
 *   分镜02_描述.txt
 *   ...
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; chapterId: string }> }
) {
  try {
    const { id: projectId, chapterId } = await params;
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "video"; // "video" or "desc"

    const chapter = await prisma.chapter.findUnique({
      where: { id: chapterId },
      include: {
        shots: {
          orderBy: { shotNumber: "asc" },
          include: {
            dialogues: { orderBy: { sortOrder: "asc" } },
            characterLinks: { include: { character: true } },
            sceneLinks: { include: { scene: true } },
            propLinks: { include: { prop: true } },
          },
        },
      },
    });

    if (!chapter) {
      return NextResponse.json({ error: "章节不存在" }, { status: 404 });
    }

    // 筛选有视频的分镜（仅视频模式）
    let targetShots = chapter.shots;
    if (type === "video") {
      targetShots = chapter.shots.filter(
        (s) => s.videoUrl && (s.videoStatus === "done" || s.videoStatus === "locked")
      );
      if (targetShots.length === 0) {
        return NextResponse.json({ error: "该章节暂无已生成的视频可下载" }, { status: 400 });
      }
    }

    const chapterName = chapter.title ? `第${chapter.title}章` : `chapter_${chapterId.slice(0, 8)}`;

    // 创建 ZIP 流
    const archive = archiver("zip", { zlib: { level: 5 } });

    // 添加每个分镜的视频和描述
    for (const shot of targetShots) {
      const shotNum = String(shot.shotNumber).padStart(2, "0");
      const prefix = type === "video" 
        ? `${chapterName}/分镜${shotNum}` 
        : `${chapterName}_描述/分镜${shotNum}`;

      // 添加视频文件（仅视频模式）
      if (type === "video" && shot.videoUrl) {
        if (shot.videoUrl.startsWith("/uploads/")) {
          const videoPath = path.join(process.cwd(), "public", shot.videoUrl);
          if (fs.existsSync(videoPath)) {
            archive.file(videoPath, { name: `${prefix}_视频.mp4` });
          }
        } else if (shot.videoUrl.startsWith("http")) {
          // 远程URL，尝试下载
          try {
            const res = await fetch(shot.videoUrl);
            if (res.ok) {
              const buffer = Buffer.from(await res.arrayBuffer());
              archive.append(buffer, { name: `${prefix}_视频.mp4` });
            }
          } catch {
            // 跳过无法下载的视频
          }
        }
      }

      // 生成分镜描述文本（增强格式，更适合剪映导入）
      const dialogueLines = shot.dialogues.length > 0
        ? shot.dialogues.map((d) => `${d.speaker}：${d.content}`).join("\n")
        : "（无对话）";

      // 收集角色、场景、道具信息
      const characterNames = shot.characterLinks.map(l => l.character.name).filter(Boolean).join("、");
      const sceneLocations = shot.sceneLinks.map(l => l.scene.location).filter(Boolean).join("、");
      const propNames = shot.propLinks.map(l => l.prop.name).filter(Boolean).join("、");

      const descText = [
        `【分镜 #${shot.shotNumber}】`,
        `【镜头】${shot.camera || "—"}`,
        `【运镜】${shot.cameraMovement || "—"}`,
        `----`,
        `【解说】${shot.narration || "—"}`,
        `----`,
        `【对话】${dialogueLines}`,
        `----`,
        `【角色】${characterNames || "—"}`,
        `【角色描述】${shot.characterDesc || "—"}`,
        `----`,
        `【场景】${sceneLocations || "—"}`,
        `【场景描述】${shot.sceneDesc || "—"}`,
        `----`,
        `【道具】${propNames || "—"}`,
      ].join("\n");

      archive.append(descText, { name: `${prefix}_描述.txt` });
    }

    archive.finalize();

    // 将 archiver 流转换为 Web ReadableStream
    const nodeStream = Readable.from(archive);
    const webStream = new ReadableStream({
      start(controller) {
        nodeStream.on("data", (chunk) => controller.enqueue(chunk));
        nodeStream.on("end", () => controller.close());
        nodeStream.on("error", (err) => controller.error(err));
      },
    });

    const filename = type === "video"
      ? encodeURIComponent(`${chapterName}_视频合集.zip`)
      : encodeURIComponent(`${chapterName}_描述文件.zip`);

    return new Response(webStream, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${filename}`,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: `打包下载失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
