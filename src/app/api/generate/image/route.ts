import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { replacePromptVariables } from "@/lib/ai-client";
import { downloadAndSaveImage, saveBase64Image } from "@/lib/image-storage";
import { createTask, completeTask, failTask } from "@/lib/task-helper";

/**
 * POST /api/generate/image
 * 
 * 统一图片生成接口
 * 
 * body: {
 *   targetType: "character" | "scene" | "prop",
 *   targetId: string,       // 素材ID
 *   modelId?: string,       // 指定模型（可选，默认取第一个图片生成模型）
 *   chapterId: string,      // 用于获取 aspect_ratio
 * }
 * 
 * 流程：
 * 1. 读取目标素材数据
 * 2. 读取对应提示词模板
 * 3. 替换变量
 * 4. 读取模型配置 + API Key
 * 5. 调用对应 API（火山引擎 or 中转站Gemini）
 * 6. 下载图片到本地
 * 7. 更新素材的 imageUrl 和 imageStatus
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { targetType, targetId, modelId, chapterId } = body;

    if (!targetType || !targetId || !chapterId) {
      return NextResponse.json({ error: "缺少必填参数: targetType, targetId, chapterId" }, { status: 400 });
    }

    // 1. 读取章节（获取 aspect_ratio）
    const chapter = await prisma.chapter.findUnique({ where: { id: chapterId } });
    if (!chapter) {
      return NextResponse.json({ error: "章节不存在" }, { status: 404 });
    }

    // 2. 读取目标素材
    let promptType: string;
    let variables: Record<string, string> = {};
    let storageCategory: "characters" | "scenes" | "props";

    if (targetType === "character") {
      const character = await prisma.character.findUnique({ where: { id: targetId } });
      if (!character) return NextResponse.json({ error: "角色不存在" }, { status: 404 });
      
      promptType = "character";
      storageCategory = "characters";
      variables = {
        character_name: character.name,
        appearance: character.appearance,
        costume: character.costume,
        hair_style: character.hairStyle,
        personality: character.personality,
        aspect_ratio: chapter.aspectRatio,
      };
    } else if (targetType === "scene") {
      const scene = await prisma.scene.findUnique({ where: { id: targetId } });
      if (!scene) return NextResponse.json({ error: "场景不存在" }, { status: 404 });
      
      promptType = "scene";
      storageCategory = "scenes";
      variables = {
        scene_location: scene.location,
        scene_description: scene.description,
        aspect_ratio: chapter.aspectRatio,
      };
    } else if (targetType === "prop") {
      const prop = await prisma.prop.findUnique({ where: { id: targetId } });
      if (!prop) return NextResponse.json({ error: "道具不存在" }, { status: 404 });
      
      // 获取关联角色名
      let relatedCharName = "无";
      if (prop.characterId) {
        const relChar = await prisma.character.findUnique({ where: { id: prop.characterId } });
        if (relChar) relatedCharName = relChar.name;
      }
      
      promptType = "prop";
      storageCategory = "props";
      variables = {
        prop_name: prop.name,
        prop_description: prop.description,
        related_character: relatedCharName,
        aspect_ratio: chapter.aspectRatio,
      };
    } else {
      return NextResponse.json({ error: `不支持的目标类型: ${targetType}` }, { status: 400 });
    }

    // 3. 读取提示词模板
    const promptTemplate = await prisma.promptTemplate.findUnique({ where: { type: promptType } });
    if (!promptTemplate) {
      return NextResponse.json({ error: `请先在全局设置中配置「${promptType}」提示词模板` }, { status: 400 });
    }

    // 4. 替换变量
    const replaceResult = replacePromptVariables(promptTemplate.content, variables);
    if (!replaceResult.success) {
      return NextResponse.json({
        error: `提示词变量替换失败，缺少: ${replaceResult.missingVars?.join(", ")}`,
        variables,
      }, { status: 400 });
    }
    const finalPrompt = replaceResult.result!;

    // 5. 读取模型配置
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

    // 6. 读取API Key
    const settings = await prisma.globalSettings.findUnique({ where: { id: "singleton" } });
    if (!settings) {
      return NextResponse.json({ error: "请先在全局设置中配置API Key" }, { status: 400 });
    }

    const apiKey = model.provider === "volcano" ? settings.volcanoApiKey : settings.relayApiKey;
    const baseUrl = model.provider === "volcano" ? settings.volcanoBaseUrl : settings.relayBaseUrl;
    if (!apiKey) {
      return NextResponse.json({ error: `${model.provider === "volcano" ? "火山引擎" : "AI中转站"} API Key 未配置` }, { status: 400 });
    }

    // 尺寸映射
    // 火山引擎要求：image size 至少 3,686,400 像素（width * height）
    // 2560x1440 = 3,686,400（刚好达标）
    const VOLCANO_MIN_PIXELS = 3_686_400;
    const sizeMap: Record<string, string> = {
      "16:9": "2560x1440",
      "9:16": "1440x2560",
    };
    const defaultSize = "2560x1440";
    const imageSizeRaw = sizeMap[chapter.aspectRatio] || defaultSize;
    const imageSize = (() => {
      const m = /^(\d+)x(\d+)$/i.exec(imageSizeRaw);
      if (!m) return defaultSize;
      const w = Number(m[1]);
      const h = Number(m[2]);
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return defaultSize;
      if (w * h < VOLCANO_MIN_PIXELS) return defaultSize;
      return `${w}x${h}`;
    })();

    // 7. 创建任务记录 + 更新状态为 generating
    const task = await createTask({
      type: "image_generation",
      model: model.name,
      projectId: chapter.projectId,
      chapterId,
      targetId,
      targetType,
      requestParams: { promptType, variables, provider: model.provider },
    });

    if (targetType === "character") {
      await prisma.character.update({ where: { id: targetId }, data: { imageStatus: "generating" } });
    } else if (targetType === "scene") {
      await prisma.scene.update({ where: { id: targetId }, data: { imageStatus: "generating" } });
    } else {
      await prisma.prop.update({ where: { id: targetId }, data: { imageStatus: "generating" } });
    }

    // 8. 调用API
    let imageLocalPath: string | null = null;
    let apiError: string | null = null;
    const fullRequestInfo: Record<string, unknown> = {};

    if (model.provider === "volcano") {
      // 火山引擎 images/generations API
      const url = `${baseUrl}/images/generations`;
      const headers = {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      };
      const reqBody = {
        model: model.name,
        prompt: finalPrompt,
        response_format: "url",
        size: imageSize,
        stream: false,
      };
      fullRequestInfo.url = url;
      fullRequestInfo.headers = { ...headers, Authorization: "Bearer ***" };
      fullRequestInfo.body = reqBody;

      try {
        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(reqBody),
        });
        const resText = await res.text();
        fullRequestInfo.response = { status: res.status, body: resText };

        if (!res.ok) {
          apiError = `火山引擎API错误 HTTP ${res.status}: ${resText}`;
        } else {
          const parsed = JSON.parse(resText);
          const imgUrl = parsed?.data?.[0]?.url;
          if (!imgUrl) {
            apiError = `火山引擎返回格式不符合预期，缺少 data[0].url: ${resText.substring(0, 500)}`;
          } else {
            const saveResult = await downloadAndSaveImage(imgUrl, storageCategory);
            if (saveResult.success) {
              imageLocalPath = saveResult.localPath!;
            } else {
              apiError = saveResult.error!;
            }
          }
        }
      } catch (err) {
        apiError = `网络请求失败: ${err instanceof Error ? err.message : String(err)}`;
      }
    } else {
      // AI中转站 Gemini API
      const url = `${baseUrl}/v1beta/models/${model.name}:generateContent`;
      const headers = {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json",
      };
      const reqBody = {
        contents: [{
          parts: [{ text: `${finalPrompt} Image size: ${imageSize}` }],
        }],
        generationConfig: {
          responseModalities: ["IMAGE"],
        },
      };
      fullRequestInfo.url = url;
      fullRequestInfo.headers = { ...headers, "x-goog-api-key": "***" };
      fullRequestInfo.body = reqBody;

      try {
        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(reqBody),
        });
        const resText = await res.text();
        fullRequestInfo.response = { status: res.status, bodyPreview: resText.substring(0, 500) };

        if (!res.ok) {
          apiError = `中转站API错误 HTTP ${res.status}: ${resText}`;
        } else {
          const parsed = JSON.parse(resText);
          // Gemini 返回的图片可能是 base64 或 URL
          const parts = parsed?.candidates?.[0]?.content?.parts;
          if (!parts || parts.length === 0) {
            apiError = `中转站返回格式不符合预期: ${resText.substring(0, 500)}`;
          } else {
            // 找到图片part
            const imagePart = parts.find((p: Record<string, unknown>) => p.inlineData || p.fileData);
            if (imagePart?.inlineData) {
              // base64 图片
              const saveResult = await saveBase64Image(
                imagePart.inlineData.data,
                imagePart.inlineData.mimeType || "image/png",
                storageCategory
              );
              if (saveResult.success) {
                imageLocalPath = saveResult.localPath!;
              } else {
                apiError = saveResult.error!;
              }
            } else if (imagePart?.fileData?.fileUri) {
              // URL 图片
              const saveResult = await downloadAndSaveImage(imagePart.fileData.fileUri, storageCategory);
              if (saveResult.success) {
                imageLocalPath = saveResult.localPath!;
              } else {
                apiError = saveResult.error!;
              }
            } else {
              // 可能是文本回复中有图片url
              apiError = `中转站返回中未找到图片数据。返回内容: ${JSON.stringify(parts).substring(0, 500)}`;
            }
          }
        }
      } catch (err) {
        apiError = `网络请求失败: ${err instanceof Error ? err.message : String(err)}`;
      }
    }

    // 9. 更新素材状态
    if (imageLocalPath) {
      if (targetType === "character") {
        await prisma.character.update({ where: { id: targetId }, data: { imageUrl: imageLocalPath, imageStatus: "done" } });
      } else if (targetType === "scene") {
        await prisma.scene.update({ where: { id: targetId }, data: { imageUrl: imageLocalPath, imageStatus: "done" } });
      } else {
        await prisma.prop.update({ where: { id: targetId }, data: { imageUrl: imageLocalPath, imageStatus: "done" } });
      }
    } else {
      // 失败 → 回退状态
      if (targetType === "character") {
        await prisma.character.update({ where: { id: targetId }, data: { imageStatus: "failed" } });
      } else if (targetType === "scene") {
        await prisma.scene.update({ where: { id: targetId }, data: { imageStatus: "failed" } });
      } else {
        await prisma.prop.update({ where: { id: targetId }, data: { imageStatus: "failed" } });
      }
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
      { error: `图片生成失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
