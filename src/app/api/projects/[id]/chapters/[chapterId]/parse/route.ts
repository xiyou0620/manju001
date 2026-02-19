import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { callVolcanoChatAPI, replacePromptVariables } from "@/lib/ai-client";

/**
 * POST /api/projects/[id]/chapters/[chapterId]/parse
 * 
 * 提交AI解析 — 核心接口
 * 
 * 流程：
 * 1. 校验文案非空
 * 2. 从DB读取剧本解析提示词模板
 * 3. 替换 {{story_text}} 和 {{aspect_ratio}}
 * 4. 从DB读取选中模型的配置 + API Key
 * 5. 组装请求调用火山引擎 chat/completions API
 * 6. 原样返回AI响应，不做任何修改
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; chapterId: string }> }
) {
  try {
    const { chapterId } = await params;
    const body = await request.json();
    const { modelId } = body; // 模型配置ID

    // 1. 读取章节
    const chapter = await prisma.chapter.findUnique({ where: { id: chapterId } });
    if (!chapter) {
      return NextResponse.json({ error: "章节不存在" }, { status: 404 });
    }
    if (!chapter.storyText || !chapter.storyText.trim()) {
      return NextResponse.json({ error: "故事文案不能为空，请先在左侧输入故事内容" }, { status: 400 });
    }

    // 2. 读取剧本解析提示词模板
    const promptTemplate = await prisma.promptTemplate.findUnique({ where: { type: "script" } });
    if (!promptTemplate) {
      return NextResponse.json(
        { error: "请先在全局设置中配置「剧本解析提示词」模板" },
        { status: 400 }
      );
    }

    // 3. 读取模型配置
    let model;
    if (modelId) {
      model = await prisma.modelConfig.findUnique({ where: { id: modelId } });
    } else {
      // 默认取第一个用途为 script_parse 的模型
      model = await prisma.modelConfig.findFirst({
        where: { purpose: "script_parse" },
        orderBy: { sortOrder: "asc" },
      });
    }
    if (!model) {
      return NextResponse.json(
        { error: "请先在全局设置中配置「用途=剧本解析」的模型" },
        { status: 400 }
      );
    }

    // 4. 读取API Key
    const settings = await prisma.globalSettings.findUnique({ where: { id: "singleton" } });
    if (!settings) {
      return NextResponse.json({ error: "请先在全局设置中配置API Key" }, { status: 400 });
    }

    let apiKey: string;
    let baseUrl: string;
    if (model.provider === "volcano") {
      apiKey = settings.volcanoApiKey;
      baseUrl = settings.volcanoBaseUrl;
      if (!apiKey) {
        return NextResponse.json({ error: "火山引擎 API Key 未配置，请在全局设置中填写" }, { status: 400 });
      }
    } else {
      apiKey = settings.relayApiKey;
      baseUrl = settings.relayBaseUrl;
      if (!apiKey) {
        return NextResponse.json({ error: "AI中转站 API Key 未配置，请在全局设置中填写" }, { status: 400 });
      }
    }

    // 5. 变量替换
    const replaceResult = replacePromptVariables(promptTemplate.content, {
      story_text: chapter.storyText,
      aspect_ratio: chapter.aspectRatio,
    });

    if (!replaceResult.success) {
      return NextResponse.json(
        { error: `提示词模板变量替换失败，缺少以下变量的数据: ${replaceResult.missingVars?.join(", ")}` },
        { status: 400 }
      );
    }

    // 6. 调用AI API
    const aiResult = await callVolcanoChatAPI({
      provider: model.provider as "volcano" | "relay",
      baseUrl,
      apiKey,
      model: model.name,
      prompt: replaceResult.result!,
    });

    // 7. 保存AI原始返回到章节
    if (aiResult.success && aiResult.data) {
      await prisma.chapter.update({
        where: { id: chapterId },
        data: {
          aiRawResponse: aiResult.data,
          aiModel: model.name,
          parsedAt: new Date(),
        },
      });
    }

    // 8. 返回完整结果（不做任何修改）
    return NextResponse.json({
      success: aiResult.success,
      aiResponse: aiResult.data || null,
      error: aiResult.error || null,
      model: model.name,
      provider: model.provider,
      requestInfo: aiResult.requestInfo,
      responseInfo: aiResult.responseInfo || null,
    });
  } catch (error) {
    return NextResponse.json(
      { error: `AI解析请求失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
