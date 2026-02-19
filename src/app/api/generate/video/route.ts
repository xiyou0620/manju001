import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import {
  replacePromptVariables,
  callRelayVideoCreateAPI,
  callRelayVideoStatusAPI,
  callOpenAIVideoCreateAPI,
  callOpenAIVideoStatusAPI,
  callMiniMaxVideoCreateAPI,
  callMiniMaxVideoStatusAPI,
  callMiniMaxFileRetrieveAPI,
  callSuapiVideoCreateAPI,
  callSuapiVideoStatusAPI,
} from "@/lib/ai-client";
import fs from "fs";
import path from "path";
import { createTask, updateTaskProgress, completeTask, failTask } from "@/lib/task-helper";

/**
 * POST /api/generate/video
 * 
 * 分镜视频生成接口
 * 
 * body: { shotId: string, previewOnly?: boolean }
 * 
 * previewOnly: true - 只返回预览数据，不实际生成（用于弹窗确认）
 * 
 * 支持三种服务商/格式:
 * - relay (AI中转站 Sora 格式): POST /v1/video/create → GET /v1/video/status/{task_id}
 * - relay + openai_video (AI中转站 VEO 格式): POST /v1/video/create → GET /v1/videos/{task_id}
 * - minimax (海螺): POST /v1/video_generation → GET /v1/query/video_generation → GET /v1/files/retrieve
 * 
 * 流程（实际生成）：
 * 1. 前置检查：拼接图已完成
 * 2. 读取「分镜视频提示词」模板 + 替换变量
 * 3. 将本地拼接图转 base64
 * 4. 根据模型的 provider 分发到对应 API
 * 5. 轮询任务状态 → 每10秒，最多5分钟
 * 6. 下载视频到本地 → 更新数据库
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { shotId, previewOnly } = body;

    if (!shotId) {
      return NextResponse.json({ error: "缺少 shotId" }, { status: 400 });
    }

    // 1. 读取分镜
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

    // 2. 前置检查
    if (shot.compositeImageStatus !== "done" || !shot.compositeImageUrl) {
      return NextResponse.json({ error: "拼接图尚未完成，请先完成拼接图后再生成视频" }, { status: 400 });
    }

    // 3. 读取模板
    const promptTemplate = await prisma.promptTemplate.findUnique({ where: { type: "shot_video" } });
    if (!promptTemplate || !promptTemplate.content) {
      return NextResponse.json({ error: "请先在全局设置中配置「分镜视频提示词」模板" }, { status: 400 });
    }

    // 4. 组装变量
    const dialogueText = shot.dialogues.length > 0
      ? shot.dialogues.map((d) => `${d.speaker}：${d.content}`).join("\n")
      : "（无对话）";

    const variables: Record<string, string> = {
      shot_number: String(shot.shotNumber),
      camera: shot.camera,
      camera_movement: shot.cameraMovement,
      narration: shot.narration,
      dialogue: dialogueText,
      character_desc: shot.characterDesc,
      scene_desc: shot.sceneDesc,
      composite_image: shot.compositeImageUrl,
      aspect_ratio: shot.chapter.aspectRatio,
    };

    const replaceResult = replacePromptVariables(promptTemplate.content, variables);
    if (!replaceResult.success) {
      return NextResponse.json({ error: `提示词变量替换失败，缺少: ${replaceResult.missingVars?.join(", ")}`, variables }, { status: 400 });
    }
    const finalPrompt = replaceResult.result!;

    // 5. 读取模型和API Key
    const model = await prisma.modelConfig.findFirst({ where: { purpose: "video_generation" }, orderBy: { sortOrder: "asc" } });
    if (!model) return NextResponse.json({ error: "请先在全局设置中配置「用途=视频生成」的模型" }, { status: 400 });

    const settings = await prisma.globalSettings.findUnique({ where: { id: "singleton" } });
    if (!settings) return NextResponse.json({ error: "全局设置未初始化" }, { status: 400 });

    // 根据模型 provider 确定使用哪个服务商
    const provider = model.provider; // "relay" | "minimax"

    // 6. 本地拼接图 → base64
    let imageBase64: string | undefined;
    let imageBase64Length = "无";
    if (shot.compositeImageUrl) {
      const localFilePath = path.join(process.cwd(), "public", shot.compositeImageUrl);
      if (fs.existsSync(localFilePath)) {
        const imageBuffer = fs.readFileSync(localFilePath);
        const ext = path.extname(localFilePath).toLowerCase();
        const mimeType = ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".webp" ? "image/webp" : "image/png";
        imageBase64 = `data:${mimeType};base64,${imageBuffer.toString("base64")}`;
        imageBase64Length = `${Math.round(imageBase64.length / 1024)}KB`;
      }
    }

    // 构建预览数据
    const previewData = {
      shotNumber: shot.shotNumber,
      camera: shot.camera,
      cameraMovement: shot.cameraMovement,
      narration: shot.narration,
      dialogue: dialogueText,
      characterDesc: shot.characterDesc,
      sceneDesc: shot.sceneDesc,
      compositeImageUrl: shot.compositeImageUrl,
      aspectRatio: shot.chapter.aspectRatio,
      provider,
      model: model.name,
      apiFormat: model.apiFormat,
      baseUrl: provider === "minimax" ? settings.minimaxBaseUrl : provider === "suapi" ? settings.suapiBaseUrl : settings.relayBaseUrl,
      duration: provider === "minimax" ? (settings.defaultVideoDuration || 6) : provider === "suapi" ? (settings.defaultVideoDuration || 6) : undefined,
      resolution: provider === "minimax" ? (settings.defaultVideoResolution || "768P") : undefined,
      promptTemplateName: promptTemplate.name || "shot_video",
      variables,
      finalPrompt,
      hasImageBase64: !!imageBase64,
      imageBase64Length,
    };

    // ==================== 预览模式 ====================
    if (previewOnly) {
      return NextResponse.json({
        success: true,
        previewData,
      });
    }

    // ==================== 实际生成模式 ====================

    // 7. 创建任务记录 + 更新状态
    const task = await createTask({
      type: "video_generation",
      model: model.name,
      projectId: shot.chapter.projectId,
      chapterId: shot.chapterId,
      targetId: shotId,
      targetType: "shot",
      requestParams: { compositeImageUrl: shot.compositeImageUrl, provider },
    });

    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "generating" } });

    // 8. 构建提交参数摘要（用于前端查看调试）
    const submitParams = {
      provider,
      model: model.name,
      apiFormat: model.apiFormat,
      baseUrl: provider === "minimax" ? settings.minimaxBaseUrl : provider === "suapi" ? settings.suapiBaseUrl : settings.relayBaseUrl,
      duration: provider === "minimax" ? (settings.defaultVideoDuration || 6) : provider === "suapi" ? (settings.defaultVideoDuration || 6) : undefined,
      resolution: provider === "minimax" ? (settings.defaultVideoResolution || "768P") : undefined,
      compositeImageUrl: shot.compositeImageUrl,
      hasImageBase64: !!imageBase64,
      imageBase64Length: imageBase64 ? `${Math.round(imageBase64.length / 1024)}KB` : "无",
      promptTemplateName: promptTemplate.name || "shot_video",
      variables,
      finalPrompt,
      aspectRatio: shot.chapter.aspectRatio,
    };

    // ==================== 根据 provider + apiFormat 分发 ====================

    if (provider === "minimax") {
      return await handleMiniMaxVideo({
        settings, model, shot, finalPrompt, imageBase64, task, shotId, submitParams,
      });
    } else if (provider === "suapi") {
      // 速创API
      return await handleSuapiVideo({
        settings, model, shot, finalPrompt, imageBase64, task, shotId, submitParams,
      });
    } else if (model.apiFormat === "openai_video") {
      // VEO 系列模型: 使用 OpenAI Video 格式
      return await handleOpenAIVideo({
        settings, model, shot, finalPrompt, imageBase64, task, shotId, submitParams,
      });
    } else {
      // 默认: relay (中转站 Sora 格式)
      return await handleRelayVideo({
        settings, model, shot, finalPrompt, imageBase64, task, shotId, submitParams,
      });
    }
  } catch (error) {
    return NextResponse.json(
      { error: `视频生成失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}

// ==================== MiniMax 海螺视频生成 ====================

interface VideoHandlerParams {
  settings: {
    relayApiKey: string;
    relayBaseUrl: string;
    minimaxApiKey: string;
    minimaxBaseUrl: string;
    suapiApiKey: string;
    suapiBaseUrl: string;
    defaultVideoDuration: number;
    defaultVideoResolution: string;
  };
  model: { name: string; apiFormat: string };
  shot: { shotNumber: number; chapterId: string; chapter: { projectId: string; aspectRatio: string } };
  finalPrompt: string;
  imageBase64: string | undefined;
  task: { id: string };
  shotId: string;
  submitParams: Record<string, unknown>;
}

async function handleMiniMaxVideo(params: VideoHandlerParams) {
  const { settings, model, finalPrompt, imageBase64, task, shotId, submitParams } = params;

  if (!settings.minimaxApiKey) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, "MiniMax API Key 未配置");
    return NextResponse.json({ success: false, error: "MiniMax API Key 未配置，请在全局设置中配置", submitParams });
  }

  // 第一步: 创建视频任务
  const createResult = await callMiniMaxVideoCreateAPI({
    baseUrl: settings.minimaxBaseUrl,
    apiKey: settings.minimaxApiKey,
    model: model.name,
    prompt: finalPrompt,
    firstFrameImage: imageBase64,
    duration: settings.defaultVideoDuration || 6,
    resolution: settings.defaultVideoResolution || "768P",
    promptOptimizer: true,
  });

  if (!createResult.success) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, createResult.error || "MiniMax 创建视频任务失败", createResult.responseInfo);
    return NextResponse.json({
      success: false, error: createResult.error, prompt: finalPrompt, model: model.name,
      requestInfo: createResult.requestInfo, responseInfo: createResult.responseInfo, taskId: task.id, submitParams,
    });
  }

  // 解析 task_id
  let videoTaskId: string;
  try {
    const createData = JSON.parse(createResult.data!);
    videoTaskId = createData.task_id;
    if (!videoTaskId) throw new Error(`MiniMax返回中未找到 task_id: ${createResult.data}`);
  } catch (parseErr) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, `解析 task_id 失败: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`);
    return NextResponse.json({
      success: false, error: `解析 task_id 失败: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`,
      rawResponse: createResult.data, requestInfo: createResult.requestInfo, taskId: task.id, submitParams,
    });
  }

  await prisma.shot.update({ where: { id: shotId }, data: { videoTaskId } });
  await updateTaskProgress(task.id, 10);

  // 第二步: 轮询任务状态
  const MAX_POLLS = 60; // MiniMax 可能需要更长时间，最多10分钟
  const POLL_INTERVAL = 10000;
  let fileId: string | null = null;
  let pollError: string | null = null;
  let lastStatusData: string | null = null;

  for (let i = 0; i < MAX_POLLS; i++) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));

    const progress = Math.min(10 + Math.round((i / MAX_POLLS) * 80), 90);
    await updateTaskProgress(task.id, progress);

    const statusResult = await callMiniMaxVideoStatusAPI({
      baseUrl: settings.minimaxBaseUrl,
      apiKey: settings.minimaxApiKey,
      taskId: videoTaskId,
    });

    if (!statusResult.success) {
      pollError = statusResult.error || "MiniMax 状态查询失败";
      continue;
    }

    lastStatusData = statusResult.data || null;

    try {
      const statusData = JSON.parse(statusResult.data!);
      const status = statusData.status;

      if (status === "Success") {
        fileId = statusData.file_id;
        break;
      } else if (status === "Fail") {
        const errMsg = statusData.base_resp?.status_msg || "视频生成失败";
        pollError = `MiniMax 视频生成失败: ${errMsg}`;
        break;
      }
      // "Preparing" | "Queueing" | "Processing" → 继续轮询
    } catch {
      continue;
    }
  }

  // 第三步: 通过 file_id 获取下载链接
  if (fileId) {
    const fileResult = await callMiniMaxFileRetrieveAPI({
      baseUrl: settings.minimaxBaseUrl,
      apiKey: settings.minimaxApiKey,
      fileId,
    });

    let videoUrl: string | null = null;
    if (fileResult.success && fileResult.data) {
      try {
        const fileData = JSON.parse(fileResult.data);
        videoUrl = fileData.file?.download_url;
      } catch {
        // 解析失败
      }
    }

    if (videoUrl) {
      // 下载视频到本地
      const videosDir = path.join(process.cwd(), "public", "uploads", "videos");
      if (!fs.existsSync(videosDir)) fs.mkdirSync(videosDir, { recursive: true });

      let localVideoPath: string | null = null;
      try {
        const videoRes = await fetch(videoUrl);
        if (videoRes.ok) {
          const videoBuffer = Buffer.from(await videoRes.arrayBuffer());
          const videoFilename = `video_shot${params.shot.shotNumber}_${Date.now()}.mp4`;
          fs.writeFileSync(path.join(videosDir, videoFilename), videoBuffer);
          localVideoPath = `/uploads/videos/${videoFilename}`;
        } else {
          localVideoPath = videoUrl;
        }
      } catch {
        localVideoPath = videoUrl;
      }

      await prisma.shot.update({ where: { id: shotId }, data: { videoUrl: localVideoPath, videoStatus: "done" } });
      await completeTask(task.id, { videoUrl: localVideoPath, videoTaskId, fileId });

      return NextResponse.json({ success: true, videoUrl: localVideoPath, videoTaskId, fileId, taskId: task.id, model: model.name, submitParams });
    } else {
      await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
      await failTask(task.id, "获取视频下载链接失败", { fileId, fileResult: fileResult.data });

      return NextResponse.json({
        success: false, error: "获取视频下载链接失败",
        fileId, videoTaskId, lastStatusData, taskId: task.id, submitParams,
      });
    }
  } else {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, pollError || "MiniMax 视频生成超时（已等待10分钟）", { lastStatusData, videoTaskId });

    return NextResponse.json({
      success: false, error: pollError || "MiniMax 视频生成超时（已等待10分钟）",
      videoTaskId, lastStatusData, prompt: finalPrompt, model: model.name,
      requestInfo: createResult.requestInfo, taskId: task.id, submitParams,
    });
  }
}

// ==================== 中转站 OpenAI Video / VEO 格式 ====================

async function handleOpenAIVideo(params: VideoHandlerParams) {
  const { settings, model, shot, finalPrompt, imageBase64, task, shotId, submitParams } = params;

  if (!settings.relayApiKey) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, "AI中转站 API Key 未配置");
    return NextResponse.json({ success: false, error: "AI中转站 API Key 未配置", submitParams });
  }

  // 创建视频任务 — VEO 格式
  const createResult = await callOpenAIVideoCreateAPI({
    baseUrl: settings.relayBaseUrl,
    apiKey: settings.relayApiKey,
    model: model.name,
    prompt: finalPrompt,
    images: imageBase64 ? [imageBase64] : undefined,
    enhancePrompt: true,
    enableUpsample: true,
    aspectRatio: shot.chapter.aspectRatio || "16:9",
  });

  if (!createResult.success) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, createResult.error || "VEO 创建视频任务失败", createResult.responseInfo);
    return NextResponse.json({
      success: false, error: createResult.error, prompt: finalPrompt, model: model.name,
      requestInfo: createResult.requestInfo, responseInfo: createResult.responseInfo, taskId: task.id, submitParams,
    });
  }

  // 解析 task_id — VEO 返回格式: { id: "video_xxx", ... }
  let videoTaskId: string;
  try {
    const createData = JSON.parse(createResult.data!);
    videoTaskId = createData.id || createData.task_id || createData.data?.task_id;
    if (!videoTaskId) throw new Error(`VEO返回中未找到 id/task_id: ${createResult.data}`);
  } catch (parseErr) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, `解析 task_id 失败: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`);
    return NextResponse.json({
      success: false, error: `解析 task_id 失败: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`,
      rawResponse: createResult.data, requestInfo: createResult.requestInfo, taskId: task.id, submitParams,
    });
  }

  await prisma.shot.update({ where: { id: shotId }, data: { videoTaskId } });
  await updateTaskProgress(task.id, 10);

  // 轮询 — 使用 VEO 格式的状态查询端点: GET /v1/videos/{task_id}
  const MAX_POLLS = 30;
  const POLL_INTERVAL = 10000;
  let videoUrl: string | null = null;
  let pollError: string | null = null;
  let lastStatusData: string | null = null;

  for (let i = 0; i < MAX_POLLS; i++) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));

    const progress = Math.min(10 + Math.round((i / MAX_POLLS) * 80), 90);
    await updateTaskProgress(task.id, progress);

    const statusResult = await callOpenAIVideoStatusAPI({
      baseUrl: settings.relayBaseUrl,
      apiKey: settings.relayApiKey,
      taskId: videoTaskId,
    });

    if (!statusResult.success) {
      pollError = statusResult.error || "VEO 状态查询失败";
      continue;
    }

    lastStatusData = statusResult.data || null;

    try {
      const statusData = JSON.parse(statusResult.data!);
      const status = statusData.status;

      if (status === "completed" || status === "success" || status === "done") {
        // VEO 格式视频URL可能在多个位置
        videoUrl = statusData.video_url
          || statusData.data?.video_url
          || statusData.output?.video_url
          || statusData.result?.video_url
          || statusData.video?.url
          || statusData.generations?.[0]?.video?.url;
        break;
      } else if (status === "failed" || status === "error") {
        pollError = `VEO 视频生成失败: ${statusData.error || statusData.message || JSON.stringify(statusData)}`;
        break;
      }
      // "processing" | "pending" | "queued" → 继续轮询
    } catch {
      continue;
    }
  }

  // 处理结果
  if (videoUrl) {
    const videosDir = path.join(process.cwd(), "public", "uploads", "videos");
    if (!fs.existsSync(videosDir)) fs.mkdirSync(videosDir, { recursive: true });

    let localVideoPath: string | null = null;
    try {
      const videoRes = await fetch(videoUrl);
      if (videoRes.ok) {
        const videoBuffer = Buffer.from(await videoRes.arrayBuffer());
        const videoFilename = `video_shot${params.shot.shotNumber}_${Date.now()}.mp4`;
        fs.writeFileSync(path.join(videosDir, videoFilename), videoBuffer);
        localVideoPath = `/uploads/videos/${videoFilename}`;
      } else {
        localVideoPath = videoUrl;
      }
    } catch {
      localVideoPath = videoUrl;
    }

    await prisma.shot.update({ where: { id: shotId }, data: { videoUrl: localVideoPath, videoStatus: "done" } });
    await completeTask(task.id, { videoUrl: localVideoPath, videoTaskId });

    return NextResponse.json({ success: true, videoUrl: localVideoPath, videoTaskId, taskId: task.id, model: model.name, submitParams });
  } else {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, pollError || "VEO 视频生成超时（已等待5分钟）", { lastStatusData, videoTaskId });

    return NextResponse.json({
      success: false, error: pollError || "VEO 视频生成超时（已等待5分钟）",
      videoTaskId, lastStatusData, prompt: finalPrompt, model: model.name,
      requestInfo: createResult.requestInfo, taskId: task.id, submitParams,
    });
  }
}

// ==================== 中转站 Relay 视频生成（Sora 格式） ====================

async function handleRelayVideo(params: VideoHandlerParams) {
  const { settings, model, finalPrompt, imageBase64, task, shotId, submitParams } = params;

  if (!settings.relayApiKey) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, "AI中转站 API Key 未配置");
    return NextResponse.json({ success: false, error: "AI中转站 API Key 未配置", submitParams });
  }

  // 创建视频任务
  const createResult = await callRelayVideoCreateAPI({
    provider: "relay",
    baseUrl: settings.relayBaseUrl,
    apiKey: settings.relayApiKey,
    model: model.name,
    prompt: finalPrompt,
    imageUrl: imageBase64,
  });

  if (!createResult.success) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, createResult.error || "创建视频任务失败", createResult.responseInfo);
    return NextResponse.json({
      success: false, error: createResult.error, prompt: finalPrompt, model: model.name,
      requestInfo: createResult.requestInfo, responseInfo: createResult.responseInfo, taskId: task.id, submitParams,
    });
  }

  // 解析 task_id
  let videoTaskId: string;
  try {
    const createData = JSON.parse(createResult.data!);
    videoTaskId = createData.task_id || createData.id || createData.data?.task_id;
    if (!videoTaskId) throw new Error(`返回中未找到 task_id: ${createResult.data}`);
  } catch (parseErr) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, `解析 task_id 失败: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`);
    return NextResponse.json({
      success: false, error: `解析 task_id 失败: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`,
      rawResponse: createResult.data, requestInfo: createResult.requestInfo, taskId: task.id, submitParams,
    });
  }

  await prisma.shot.update({ where: { id: shotId }, data: { videoTaskId } });
  await updateTaskProgress(task.id, 10);

  // 轮询
  const MAX_POLLS = 30;
  const POLL_INTERVAL = 10000;
  let videoUrl: string | null = null;
  let pollError: string | null = null;
  let lastStatusData: string | null = null;

  for (let i = 0; i < MAX_POLLS; i++) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));

    const progress = Math.min(10 + Math.round((i / MAX_POLLS) * 80), 90);
    await updateTaskProgress(task.id, progress);

    const statusResult = await callRelayVideoStatusAPI({
      baseUrl: settings.relayBaseUrl,
      apiKey: settings.relayApiKey,
      taskId: videoTaskId,
    });

    if (!statusResult.success) {
      pollError = statusResult.error || "状态查询失败";
      continue;
    }

    lastStatusData = statusResult.data || null;

    try {
      const statusData = JSON.parse(statusResult.data!);
      const status = statusData.status || statusData.data?.status;

      if (status === "completed" || status === "success" || status === "done") {
        videoUrl = statusData.video_url || statusData.data?.video_url
          || statusData.output?.video_url || statusData.result?.video_url;
        break;
      } else if (status === "failed" || status === "error") {
        pollError = `视频生成失败: ${statusData.error || statusData.message || JSON.stringify(statusData)}`;
        break;
      }
    } catch {
      continue;
    }
  }

  // 处理结果
  if (videoUrl) {
    const videosDir = path.join(process.cwd(), "public", "uploads", "videos");
    if (!fs.existsSync(videosDir)) fs.mkdirSync(videosDir, { recursive: true });

    let localVideoPath: string | null = null;
    try {
      const videoRes = await fetch(videoUrl);
      if (videoRes.ok) {
        const videoBuffer = Buffer.from(await videoRes.arrayBuffer());
        const videoFilename = `video_shot${params.shot.shotNumber}_${Date.now()}.mp4`;
        fs.writeFileSync(path.join(videosDir, videoFilename), videoBuffer);
        localVideoPath = `/uploads/videos/${videoFilename}`;
      } else {
        localVideoPath = videoUrl;
      }
    } catch {
      localVideoPath = videoUrl;
    }

    await prisma.shot.update({ where: { id: shotId }, data: { videoUrl: localVideoPath, videoStatus: "done" } });
    await completeTask(task.id, { videoUrl: localVideoPath, videoTaskId });

    return NextResponse.json({ success: true, videoUrl: localVideoPath, videoTaskId, taskId: task.id, model: model.name, submitParams });
  } else {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, pollError || "视频生成超时（已等待5分钟）", { lastStatusData, videoTaskId });

    return NextResponse.json({
      success: false, error: pollError || "视频生成超时（已等待5分钟）",
      videoTaskId, lastStatusData, prompt: finalPrompt, model: model.name,
      requestInfo: createResult.requestInfo, taskId: task.id, submitParams,
    });
  }
}

// ==================== 速创API 视频生成 ====================

async function handleSuapiVideo(params: VideoHandlerParams) {
  const { settings, model, shot, finalPrompt, imageBase64, task, shotId, submitParams } = params;

  if (!settings.suapiApiKey) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, "速创API Key 未配置");
    return NextResponse.json({ success: false, error: "速创API Key 未配置，请在全局设置中配置", submitParams });
  }

  if (!imageBase64) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, "速创API 需要传入首帧图片");
    return NextResponse.json({ success: false, error: "速创API 需要首帧图片，请先完成拼接图", submitParams });
  }

  // 判断是否为Grok模型（Grok支持去水印）
  const isGrokModel = model.name.toLowerCase().includes("grok");
  
  // 确定时长参数
  let duration: number | undefined;
  if (isGrokModel) {
    duration = 5; // Grok只支持5秒
  } else {
    duration = settings.defaultVideoDuration || 6; // VEO支持4s/8s
  }

  // 第一步: 创建视频任务
  console.log("[速创API] 开始创建视频任务");
  console.log("[速创API] baseUrl:", settings.suapiBaseUrl);
  console.log("[速创API] apiKey:", settings.suapiApiKey ? `已设置(${settings.suapiApiKey.length}字符)` : "未设置");
  console.log("[速创API] model:", model.name);
  
  const createResult = await callSuapiVideoCreateAPI({
    baseUrl: settings.suapiBaseUrl,
    apiKey: settings.suapiApiKey,
    model: model.name,
    prompt: finalPrompt,
    firstFrameImage: imageBase64,
    withoutWatermark: isGrokModel, // Grok模型自动去水印
    duration,
  });

  console.log("[速创API] 创建结果:", createResult);

  if (!createResult.success) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, createResult.error || "速创API 创建视频任务失败", createResult.responseInfo);
    return NextResponse.json({
      success: false, error: createResult.error, prompt: finalPrompt, model: model.name,
      requestInfo: createResult.requestInfo, responseInfo: createResult.responseInfo, taskId: task.id, submitParams,
      debug: {
        suapiBaseUrl: settings.suapiBaseUrl,
        suapiApiKey: settings.suapiApiKey,
        suapiApiKeyLength: settings.suapiApiKey?.length,
        requestUrl: createResult.requestInfo?.url,
        fullUrl: `${settings.suapiBaseUrl}?key=${settings.suapiApiKey}`,
      },
    });
  }

  // 解析 task_id
  let videoTaskId: string;
  try {
    const createData = JSON.parse(createResult.data!);
    videoTaskId = createData.id;
    if (!videoTaskId) throw new Error(`速创API返回中未找到 id: ${createResult.data}`);
  } catch (parseErr) {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, `解析 task_id 失败: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`);
    return NextResponse.json({
      success: false, error: `解析 task_id 失败: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`,
      rawResponse: createResult.data, requestInfo: createResult.requestInfo, taskId: task.id, submitParams,
      debug: {
        suapiBaseUrl: settings.suapiBaseUrl,
        suapiApiKey: settings.suapiApiKey,
        suapiApiKeyLength: settings.suapiApiKey?.length,
        requestUrl: createResult.requestInfo?.url,
        fullUrl: `${settings.suapiBaseUrl}?key=${settings.suapiApiKey}`,
      },
    });
  }

  await prisma.shot.update({ where: { id: shotId }, data: { videoTaskId } });
  await updateTaskProgress(task.id, 10);

  // 第二步: 轮询任务状态
  const MAX_POLLS = 60; // 速创API可能需要更长时间，最多10分钟
  const POLL_INTERVAL = 10000;
  let videoUrl: string | null = null;
  let pollError: string | null = null;
  let lastStatusData: string | null = null;

  for (let i = 0; i < MAX_POLLS; i++) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));

    const progress = Math.min(10 + Math.round((i / MAX_POLLS) * 80), 90);
    await updateTaskProgress(task.id, progress);

    const statusResult = await callSuapiVideoStatusAPI({
      baseUrl: settings.suapiBaseUrl,
      apiKey: settings.suapiApiKey,
      taskId: videoTaskId,
      model: model.name,
    });

    if (!statusResult.success) {
      pollError = statusResult.error || "速创API 状态查询失败";
      continue;
    }

    lastStatusData = statusResult.data || null;

    try {
      const statusData = JSON.parse(statusResult.data!);
      const status = statusData.status;

      if (status === "COMPLETED") {
        // 速创API返回的视频URL可能在 output.video_url
        videoUrl = statusData.output?.video_url || statusData.video_url;
        break;
      } else if (status === "FAILED") {
        const errMsg = statusData.error?.message || statusData.error || "视频生成失败";
        pollError = `速创API 视频生成失败: ${errMsg}`;
        break;
      }
      // "PENDING" | "PROCESSING" → 继续轮询
    } catch {
      continue;
    }
  }

  // 第三步: 处理结果
  if (videoUrl) {
    const videosDir = path.join(process.cwd(), "public", "uploads", "videos");
    if (!fs.existsSync(videosDir)) fs.mkdirSync(videosDir, { recursive: true });

    let localVideoPath: string | null = null;
    try {
      const videoRes = await fetch(videoUrl);
      if (videoRes.ok) {
        const videoBuffer = Buffer.from(await videoRes.arrayBuffer());
        const videoFilename = `video_shot${params.shot.shotNumber}_${Date.now()}.mp4`;
        fs.writeFileSync(path.join(videosDir, videoFilename), videoBuffer);
        localVideoPath = `/uploads/videos/${videoFilename}`;
      } else {
        localVideoPath = videoUrl;
      }
    } catch {
      localVideoPath = videoUrl;
    }

    await prisma.shot.update({ where: { id: shotId }, data: { videoUrl: localVideoPath, videoStatus: "done" } });
    await completeTask(task.id, { videoUrl: localVideoPath, videoTaskId });

    return NextResponse.json({ success: true, videoUrl: localVideoPath, videoTaskId, taskId: task.id, model: model.name, submitParams });
  } else {
    await prisma.shot.update({ where: { id: shotId }, data: { videoStatus: "failed" } });
    await failTask(task.id, pollError || "速创API 视频生成超时（已等待10分钟）", { lastStatusData, videoTaskId });

    return NextResponse.json({
      success: false, error: pollError || "速创API 视频生成超时（已等待10分钟）",
      videoTaskId, lastStatusData, prompt: finalPrompt, model: model.name,
      requestInfo: createResult.requestInfo, taskId: task.id, submitParams,
    });
  }
}
