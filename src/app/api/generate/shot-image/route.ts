import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { replacePromptVariables } from "@/lib/ai-client";
import { downloadAndSaveImage, saveBase64Image } from "@/lib/image-storage";
import { createTask, completeTask, failTask } from "@/lib/task-helper";
import fs from "fs";
import path from "path";

/**
 * POST /api/generate/shot-image
 * 
 * 分镜图生成接口
 * 
 * body: { shotId: string, modelId?: string, previewOnly?: boolean }
 * 
 * previewOnly: true - 只返回预览数据，不实际生成（用于弹窗确认）
 * 
 * 流程（实际生成）：
 * 1. 前置检查：关联的角色图/场景图/道具图必须全部已锁定
 * 2. 读取分镜图提示词模板
 * 3. 替换全部变量（含已锁定的图片URL）
 * 4. 调用图片生成API
 * 5. 下载图片到本地
 * 6. 更新分镜的 storyboardImageUrl 和 storyboardImageStatus
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { shotId, modelId, previewOnly } = body;

    if (!shotId) {
      return NextResponse.json({ error: "缺少 shotId" }, { status: 400 });
    }

    // 1. 读取分镜（含关联素材）
    const shot = await prisma.shot.findUnique({
      where: { id: shotId },
      include: {
        chapter: true,
        dialogues: { orderBy: { sortOrder: "asc" } },
        characterLinks: { include: { character: true } },
        sceneLinks: { include: { scene: true } },
        propLinks: { include: { prop: true } },
      },
    });

    if (!shot) {
      return NextResponse.json({ error: "分镜不存在" }, { status: 404 });
    }

    // 2. 前置检查：关联素材图片必须已锁定
    const unlockedChars = shot.characterLinks.filter((l) => l.character.imageStatus !== "locked");
    if (unlockedChars.length > 0) {
      return NextResponse.json({
        error: `以下角色图片未锁定，请先在素材库中生成并锁定：${unlockedChars.map((l) => l.character.name).join(", ")}`,
        missingAssets: unlockedChars.map((l) => ({ type: "character", id: l.character.id, name: l.character.name, status: l.character.imageStatus })),
      }, { status: 400 });
    }

    const unlockedScenes = shot.sceneLinks.filter((l) => l.scene.imageStatus !== "locked");
    if (unlockedScenes.length > 0) {
      return NextResponse.json({
        error: `以下场景图片未锁定，请先在素材库中生成并锁定：${unlockedScenes.map((l) => l.scene.location).join(", ")}`,
        missingAssets: unlockedScenes.map((l) => ({ type: "scene", id: l.scene.id, name: l.scene.location, status: l.scene.imageStatus })),
      }, { status: 400 });
    }

    const unlockedProps = shot.propLinks.filter((l) => l.prop.imageStatus !== "locked");
    if (unlockedProps.length > 0) {
      return NextResponse.json({
        error: `以下道具图片未锁定，请先在素材库中生成并锁定：${unlockedProps.map((l) => l.prop.name).join(", ")}`,
        missingAssets: unlockedProps.map((l) => ({ type: "prop", id: l.prop.id, name: l.prop.name, status: l.prop.imageStatus })),
      }, { status: 400 });
    }

    // 3. 读取提示词模板
    const promptTemplate = await prisma.promptTemplate.findUnique({ where: { type: "shot_image" } });
    if (!promptTemplate) {
      return NextResponse.json({ error: "请先在全局设置中配置「分镜图提示词」模板" }, { status: 400 });
    }

    // 4. 组装变量
    const dialogueText = shot.dialogues.length > 0
      ? shot.dialogues.map((d) => `${d.speaker}：${d.content}`).join("\n")
      : "（无对话）";

    // 图片变量：如果有已锁定的参考图，用提示文字替代路径（实际图片通过 inlineData 传给 Gemini）
    const hasCharImg = shot.characterLinks.some((l) => l.character.imageUrl && l.character.imageStatus === "locked");
    const hasSceneImg = shot.sceneLinks.some((l) => l.scene.imageUrl && l.scene.imageStatus === "locked");
    const hasPropImg = shot.propLinks.some((l) => l.prop.imageUrl && l.prop.imageStatus === "locked");

    const variables: Record<string, string> = {
      shot_number: String(shot.shotNumber),
      camera: shot.camera,
      camera_movement: shot.cameraMovement,
      narration: shot.narration,
      dialogue: dialogueText,
      character_desc: shot.characterDesc,
      scene_desc: shot.sceneDesc,
      character_image: hasCharImg ? "（见下方参考图）" : "无",
      scene_image: hasSceneImg ? "（见下方参考图）" : "无",
      prop_image: hasPropImg ? "（见下方参考图）" : "无",
      aspect_ratio: shot.chapter.aspectRatio,
    };

    // 5. 替换变量
    const replaceResult = replacePromptVariables(promptTemplate.content, variables);
    if (!replaceResult.success) {
      return NextResponse.json({
        error: `提示词变量替换失败，缺少: ${replaceResult.missingVars?.join(", ")}`,
        variables,
      }, { status: 400 });
    }
    const finalPrompt = replaceResult.result!;

    // 6. 读取模型配置
    let model;
    if (modelId) {
      model = await prisma.modelConfig.findUnique({ where: { id: modelId } });
    } else {
      model = await prisma.modelConfig.findFirst({
        where: { purpose: "image_generation" },
        orderBy: { sortOrder: "asc" },
      });
    }
    if (!model) {
      return NextResponse.json({ error: "请先在全局设置中配置「用途=图片生成」的模型" }, { status: 400 });
    }

    // 读取API Key
    const settings = await prisma.globalSettings.findUnique({ where: { id: "singleton" } });
    if (!settings) {
      return NextResponse.json({ error: "请先在全局设置中配置API Key" }, { status: 400 });
    }

    const apiKey = model.provider === "volcano" ? settings.volcanoApiKey : settings.relayApiKey;
    const baseUrl = model.provider === "volcano" ? settings.volcanoBaseUrl : settings.relayBaseUrl;
    if (!apiKey) {
      return NextResponse.json({ error: `${model.provider === "volcano" ? "火山引擎" : "AI中转站"} API Key 未配置` }, { status: 400 });
    }

    // 火山引擎要求：image size 至少 3,686,400 像素（width * height）
    const VOLCANO_MIN_PIXELS = 3_686_400;
    const sizeMap: Record<string, string> = {
      "16:9": "2560x1440",
      "9:16": "1440x2560",
    };
    const defaultSize = "2560x1440";
    const rawSize = sizeMap[shot.chapter.aspectRatio] || defaultSize;
    const imageSize = (() => {
      const m = /^(\d+)x(\d+)$/i.exec(rawSize);
      if (!m) return defaultSize;
      const w = Number(m[1]);
      const h = Number(m[2]);
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return defaultSize;
      if (w * h < VOLCANO_MIN_PIXELS) return defaultSize;
      return `${w}x${h}`;
    })();

    // ==================== 预览模式 ====================
    if (previewOnly) {
      // 构建参考图片列表
      const referenceImages: { type: string; name: string; url: string }[] = [];
      shot.characterLinks.forEach((l) => {
        if (l.character.imageUrl && l.character.imageStatus === "locked") {
          referenceImages.push({ type: "角色图", name: l.character.name, url: l.character.imageUrl });
        }
      });
      shot.sceneLinks.forEach((l) => {
        if (l.scene.imageUrl && l.scene.imageStatus === "locked") {
          referenceImages.push({ type: "场景图", name: l.scene.location, url: l.scene.imageUrl });
        }
      });
      shot.propLinks.forEach((l) => {
        if (l.prop.imageUrl && l.prop.imageStatus === "locked") {
          referenceImages.push({ type: "道具图", name: l.prop.name, url: l.prop.imageUrl });
        }
      });

      return NextResponse.json({
        success: true,
        previewData: {
          shotNumber: shot.shotNumber,
          camera: shot.camera,
          cameraMovement: shot.cameraMovement,
          narration: shot.narration,
          dialogue: dialogueText,
          characterDesc: shot.characterDesc,
          sceneDesc: shot.sceneDesc,
          aspectRatio: shot.chapter.aspectRatio,
          imageSize,
          model: model.name,
          provider: model.provider,
          promptTemplateName: promptTemplate.name,
          variables,
          finalPrompt,
          referenceImages,
        },
      });
    }

    // ==================== 实际生成模式 ====================
    const task = await createTask({
      type: "image_generation",
      model: model.name,
      projectId: shot.chapter.projectId,
      chapterId: shot.chapterId,
      targetId: shotId,
      targetType: "shot",
      requestParams: { promptType: "shot_image", variables, provider: model.provider },
    });

    await prisma.shot.update({ where: { id: shotId }, data: { storyboardImageStatus: "generating" } });

    // 9. 调用API
    let imageLocalPath: string | null = null;
    let apiError: string | null = null;
    const fullRequestInfo: Record<string, unknown> = {};

    if (model.provider === "volcano") {
      const url = `${baseUrl}/images/generations`;
      const headers = { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" };
      const reqBody = { model: model.name, prompt: finalPrompt, response_format: "url", size: imageSize, stream: false };
      fullRequestInfo.url = url;
      fullRequestInfo.headers = { ...headers, Authorization: "Bearer ***" };
      fullRequestInfo.body = reqBody;

      try {
        const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(reqBody) });
        const resText = await res.text();
        fullRequestInfo.response = { status: res.status, body: resText.substring(0, 1000) };

        if (!res.ok) {
          apiError = `火山引擎API错误 HTTP ${res.status}: ${resText}`;
        } else {
          const parsed = JSON.parse(resText);
          const imgUrl = parsed?.data?.[0]?.url;
          if (!imgUrl) {
            apiError = `火山引擎返回格式不符合预期: ${resText.substring(0, 500)}`;
          } else {
            const saveResult = await downloadAndSaveImage(imgUrl, "shots");
            if (saveResult.success) imageLocalPath = saveResult.localPath!;
            else apiError = saveResult.error!;
          }
        }
      } catch (err) {
        apiError = `网络请求失败: ${err instanceof Error ? err.message : String(err)}`;
      }
    } else {
      const url = `${baseUrl}/v1beta/models/${model.name}:generateContent`;
      const headers = { "x-goog-api-key": apiKey, "Content-Type": "application/json" };

      // 构建 parts：先放参考图片，最后放文本提示（约束指令在末尾，遵循度最高）
      const parts: Record<string, unknown>[] = [];

      // 先加入参考图片（不附带文字标签，避免 Gemini 在输出中也添加文字）
      const refImages = [
        ...shot.characterLinks.filter((l) => l.character.imageUrl && l.character.imageStatus === "locked").map((l) => l.character.imageUrl!),
        ...shot.sceneLinks.filter((l) => l.scene.imageUrl && l.scene.imageStatus === "locked").map((l) => l.scene.imageUrl!),
        ...shot.propLinks.filter((l) => l.prop.imageUrl && l.prop.imageStatus === "locked").map((l) => l.prop.imageUrl!),
      ];

      for (const imgUrl of refImages) {
        const filePath = path.join(process.cwd(), "public", imgUrl);
        if (!fs.existsSync(filePath)) continue;
        try {
          const buf = fs.readFileSync(filePath);
          const ext = path.extname(filePath).toLowerCase();
          const mime = ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".webp" ? "image/webp" : "image/png";
          parts.push({ inlineData: { mimeType: mime, data: buf.toString("base64") } });
        } catch {
          // 读取失败则跳过
        }
      }

      // 最后放文本提示词（约束指令在最末尾）
      parts.push({ text: `${finalPrompt}\n\n【重要】严格按照上方参考图中的角色外观和场景风格生成，画面中不要出现任何文字、编号、标注、气泡框。Image size: ${imageSize}` });

      const reqBody = {
        contents: [{ parts }],
        generationConfig: { responseModalities: ["IMAGE"] },
      };
      fullRequestInfo.url = url;
      fullRequestInfo.headers = { ...headers, "x-goog-api-key": "***" };
      fullRequestInfo.body = { ...reqBody, contents: [{ parts: parts.map((p) => ("inlineData" in p ? { inlineData: { mimeType: (p.inlineData as Record<string,string>).mimeType, data: "[base64 omitted]" } } : p)) }] };

      try {
        const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(reqBody) });
        const resText = await res.text();
        fullRequestInfo.response = { status: res.status, bodyPreview: resText.substring(0, 500) };

        if (!res.ok) {
          apiError = `中转站API错误 HTTP ${res.status}: ${resText}`;
        } else {
          const parsed = JSON.parse(resText);
          const parts = parsed?.candidates?.[0]?.content?.parts;
          if (!parts || parts.length === 0) {
            apiError = `中转站返回格式不符合预期: ${resText.substring(0, 500)}`;
          } else {
            const imagePart = parts.find((p: Record<string, unknown>) => p.inlineData || p.fileData);
            if (imagePart?.inlineData) {
              const saveResult = await saveBase64Image(imagePart.inlineData.data, imagePart.inlineData.mimeType || "image/png", "shots");
              if (saveResult.success) imageLocalPath = saveResult.localPath!;
              else apiError = saveResult.error!;
            } else if (imagePart?.fileData?.fileUri) {
              const saveResult = await downloadAndSaveImage(imagePart.fileData.fileUri, "shots");
              if (saveResult.success) imageLocalPath = saveResult.localPath!;
              else apiError = saveResult.error!;
            } else {
              apiError = `中转站返回中未找到图片数据: ${JSON.stringify(parts).substring(0, 500)}`;
            }
          }
        }
      } catch (err) {
        apiError = `网络请求失败: ${err instanceof Error ? err.message : String(err)}`;
      }
    }

    // 10. 更新分镜状态
    if (imageLocalPath) {
      await prisma.shot.update({
        where: { id: shotId },
        data: { storyboardImageUrl: imageLocalPath, storyboardImageStatus: "done" },
      });
    } else {
      await prisma.shot.update({
        where: { id: shotId },
        data: { storyboardImageStatus: "failed" },
      });
    }

    // 更新任务状态
    if (imageLocalPath) {
      await completeTask(task.id, { imageUrl: imageLocalPath });
    } else {
      await failTask(task.id, apiError || "未知错误", fullRequestInfo);
    }

    return NextResponse.json({
      success: !!imageLocalPath,
      imageUrl: imageLocalPath,
      error: apiError,
      prompt: finalPrompt,
      model: model.name,
      provider: model.provider,
      requestInfo: fullRequestInfo,
      taskId: task.id,
    });
  } catch (error) {
    return NextResponse.json(
      { error: `分镜图生成失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
