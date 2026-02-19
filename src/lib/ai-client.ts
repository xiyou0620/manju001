/**
 * AI 模型调用工具库
 * 
 * 支持三个服务商:
 * - 火山引擎 (Volcano Engine): 剧本解析 + 图片生成
 * - AI中转站 (Relay Station): 图片生成 + 视频生成
 * - MiniMax 海螺 (MiniMax Hailuo): 视频生成
 * - 速创API (Suapi): 视频生成
 * 
 * 所有调用严格按PRD参数组装，不做任何兜底。
 */

// ==================== 类型定义 ====================

export interface AICallParams {
  provider: "volcano" | "relay" | "minimax" | "suapi";
  baseUrl: string;
  apiKey: string;
  model: string;
  prompt: string;
}

export interface AICallResult {
  success: boolean;
  data?: string; // AI返回的原始文本内容
  error?: string;
  requestInfo: {
    url: string;
    method: string;
    headers: Record<string, string>;
    body: string;
  };
  responseInfo?: {
    status: number;
    statusText: string;
    body: string;
  };
}

// ==================== 变量替换 ====================

/**
 * 替换提示词模板中的变量
 * 严格模式：如果变量未提供，直接报错
 */
export function replacePromptVariables(
  template: string,
  variables: Record<string, string>
): { success: boolean; result?: string; missingVars?: string[] } {
  const missingVars: string[] = [];
  
  // 找到模板中所有 {{变量名}}
  const varPattern = /\{\{(\w+)\}\}/g;
  let match;
  while ((match = varPattern.exec(template)) !== null) {
    const varName = match[1];
    if (!(varName in variables) || variables[varName] === undefined || variables[varName] === "") {
      missingVars.push(varName);
    }
  }
  
  if (missingVars.length > 0) {
    return { success: false, missingVars };
  }
  
  const result = template.replace(varPattern, (_, varName) => variables[varName]);
  return { success: true, result };
}

// ==================== 火山引擎 - 剧本解析 ====================

/**
 * 调用火山引擎 chat/completions API (OpenAI兼容格式)
 * 用于剧本解析
 */
export async function callVolcanoChatAPI(params: AICallParams): Promise<AICallResult> {
  const url = `${params.baseUrl}/chat/completions`;
  const headers: Record<string, string> = {
    "Authorization": `Bearer ${params.apiKey}`,
    "Content-Type": "application/json",
  };
  const body = JSON.stringify({
    model: params.model,
    messages: [
      {
        role: "user",
        content: params.prompt,
      },
    ],
  });
  
  const requestInfo = { url, method: "POST", headers: { ...headers, Authorization: "Bearer ***" }, body };
  
  try {
    const response = await fetch(url, { method: "POST", headers, body });
    const responseText = await response.text();
    
    if (!response.ok) {
      return {
        success: false,
        error: `API返回错误 HTTP ${response.status}: ${responseText}`,
        requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
        responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
      };
    }
    
    // 解析OpenAI格式的响应
    let parsed;
    try {
      parsed = JSON.parse(responseText);
    } catch {
      return {
        success: false,
        error: `API返回的JSON无法解析: ${responseText.substring(0, 500)}`,
        requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
        responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
      };
    }
    
    const content = parsed?.choices?.[0]?.message?.content;
    if (!content) {
      return {
        success: false,
        error: `API返回格式不符合预期，缺少 choices[0].message.content，完整响应: ${responseText.substring(0, 1000)}`,
        requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
        responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
      };
    }
    
    return {
      success: true,
      data: content,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
      responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
    };
  } catch (err) {
    return {
      success: false,
      error: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
    };
  }
}

// ==================== 火山引擎 - 图片生成 ====================

export async function callVolcanoImageAPI(params: AICallParams & { size: string }): Promise<AICallResult> {
  const url = `${params.baseUrl}/images/generations`;
  const headers: Record<string, string> = {
    "Authorization": `Bearer ${params.apiKey}`,
    "Content-Type": "application/json",
  };
  const body = JSON.stringify({
    model: params.model,
    prompt: params.prompt,
    response_format: "url",
    size: params.size,
    stream: false,
  });
  
  const requestInfo = { url, method: "POST", headers: { ...headers, Authorization: "Bearer ***" }, body };
  
  try {
    const response = await fetch(url, { method: "POST", headers, body });
    const responseText = await response.text();
    
    if (!response.ok) {
      return {
        success: false,
        error: `API返回错误 HTTP ${response.status}: ${responseText}`,
        requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
        responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
      };
    }
    
    return {
      success: true,
      data: responseText,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
      responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
    };
  } catch (err) {
    return {
      success: false,
      error: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
    };
  }
}

// ==================== AI中转站 - 图片生成 (Gemini) ====================

export async function callRelayImageAPI(params: AICallParams & { size: string }): Promise<AICallResult> {
  const url = `${params.baseUrl}/v1beta/models/${params.model}:generateContent`;
  const headers: Record<string, string> = {
    "x-goog-api-key": params.apiKey,
    "Content-Type": "application/json",
  };
  const body = JSON.stringify({
    contents: [
      {
        parts: [
          {
            text: `${params.prompt} Image size: ${params.size}`,
          },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ["IMAGE"],
    },
  });
  
  const requestInfo = { url, method: "POST", headers: { ...headers, "x-goog-api-key": "***" }, body };
  
  try {
    const response = await fetch(url, { method: "POST", headers, body });
    const responseText = await response.text();
    
    if (!response.ok) {
      return {
        success: false,
        error: `API返回错误 HTTP ${response.status}: ${responseText}`,
        requestInfo: { ...requestInfo, headers: { ...headers, "x-goog-api-key": params.apiKey } },
        responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
      };
    }
    
    return {
      success: true,
      data: responseText,
      requestInfo: { ...requestInfo, headers: { ...headers, "x-goog-api-key": params.apiKey } },
      responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
    };
  } catch (err) {
    return {
      success: false,
      error: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
      requestInfo: { ...requestInfo, headers: { ...headers, "x-goog-api-key": params.apiKey } },
    };
  }
}

// ==================== AI中转站 - 视频生成 (Sora 格式) ====================

export async function callRelayVideoCreateAPI(params: AICallParams & { imageUrl?: string }): Promise<AICallResult> {
  const url = `${params.baseUrl}/v1/video/create`;
  const headers: Record<string, string> = {
    "Authorization": `Bearer ${params.apiKey}`,
    "Content-Type": "application/json",
  };
  
  const bodyObj: Record<string, unknown> = {
    model: params.model,
    prompt: params.prompt,
  };
  if (params.imageUrl) {
    bodyObj.image_url = params.imageUrl;
  }
  
  const body = JSON.stringify(bodyObj);
  const requestInfo = { url, method: "POST", headers: { ...headers, Authorization: "Bearer ***" }, body };
  
  try {
    const response = await fetch(url, { method: "POST", headers, body });
    const responseText = await response.text();
    
    if (!response.ok) {
      return {
        success: false,
        error: `API返回错误 HTTP ${response.status}: ${responseText}`,
        requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
        responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
      };
    }
    
    return {
      success: true,
      data: responseText,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
      responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
    };
  } catch (err) {
    return {
      success: false,
      error: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
    };
  }
}

export async function callRelayVideoStatusAPI(params: { baseUrl: string; apiKey: string; taskId: string }): Promise<AICallResult> {
  const url = `${params.baseUrl}/v1/video/status/${params.taskId}`;
  const headers: Record<string, string> = {
    "Authorization": `Bearer ${params.apiKey}`,
  };
  
  const requestInfo = { url, method: "GET", headers: { ...headers, Authorization: "Bearer ***" }, body: "" };
  
  try {
    const response = await fetch(url, { method: "GET", headers });
    const responseText = await response.text();
    
    return {
      success: response.ok,
      data: response.ok ? responseText : undefined,
      error: response.ok ? undefined : `API返回错误 HTTP ${response.status}: ${responseText}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
      responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
    };
  } catch (err) {
    return {
      success: false,
      error: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
    };
  }
}

// ==================== AI中转站 - 视频生成 (OpenAI Video / VEO 格式) ====================

export interface OpenAIVideoCreateParams {
  baseUrl: string;
  apiKey: string;
  model: string;
  prompt: string;
  images?: string[];
  enhancePrompt?: boolean;
  enableUpsample?: boolean;
  aspectRatio?: string;
}

/**
 * 创建视频任务 — OpenAI Video 格式 (veo 系列模型)
 * POST /v1/video/create
 * 请求体: { model, prompt, images[], enhance_prompt, enable_upsample, aspect_ratio }
 */
export async function callOpenAIVideoCreateAPI(params: OpenAIVideoCreateParams): Promise<AICallResult> {
  const url = `${params.baseUrl}/v1/video/create`;
  const headers: Record<string, string> = {
    "Authorization": `Bearer ${params.apiKey}`,
    "Content-Type": "application/json",
    "Accept": "application/json",
  };

  const bodyObj: Record<string, unknown> = {
    model: params.model,
    prompt: params.prompt,
    enhance_prompt: params.enhancePrompt ?? true,
    enable_upsample: params.enableUpsample ?? true,
    aspect_ratio: params.aspectRatio || "16:9",
  };
  if (params.images && params.images.length > 0) {
    bodyObj.images = params.images;
  }

  const body = JSON.stringify(bodyObj);
  const requestInfo = { url, method: "POST", headers: { ...headers, Authorization: "Bearer ***" }, body };

  try {
    const response = await fetch(url, { method: "POST", headers, body });
    const responseText = await response.text();

    if (!response.ok) {
      return {
        success: false,
        error: `API返回错误 HTTP ${response.status}: ${responseText}`,
        requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
        responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
      };
    }

    return {
      success: true,
      data: responseText,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
      responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
    };
  } catch (err) {
    return {
      success: false,
      error: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
    };
  }
}

/**
 * 查询视频任务状态 — OpenAI Video 格式 (veo 系列模型)
 * GET /v1/videos/{task_id}
 */
export async function callOpenAIVideoStatusAPI(params: { baseUrl: string; apiKey: string; taskId: string }): Promise<AICallResult> {
  const url = `${params.baseUrl}/v1/videos/${params.taskId}`;
  const headers: Record<string, string> = {
    "Authorization": `Bearer ${params.apiKey}`,
  };

  const requestInfo = { url, method: "GET", headers: { ...headers, Authorization: "Bearer ***" }, body: "" };

  try {
    const response = await fetch(url, { method: "GET", headers });
    const responseText = await response.text();

    return {
      success: response.ok,
      data: response.ok ? responseText : undefined,
      error: response.ok ? undefined : `API返回错误 HTTP ${response.status}: ${responseText}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
      responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
    };
  } catch (err) {
    return {
      success: false,
      error: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
    };
  }
}

// ==================== MiniMax 海螺 - 视频生成 ====================

export interface MiniMaxVideoCreateParams {
  baseUrl: string;
  apiKey: string;
  model: string;
  prompt: string;
  firstFrameImage?: string; // 图片URL 或 base64 Data URL
  duration?: number;        // 6 | 10，默认6
  resolution?: string;      // "512P" | "768P" | "1080P"，默认768P
  promptOptimizer?: boolean; // 是否自动优化提示词，默认true
}

/**
 * 创建视频任务 — MiniMax 海螺格式 (图生视频)
 * POST /v1/video_generation
 * 
 * 官方API文档: https://platform.minimaxi.com/docs/api-reference/video-generation-i2v
 * 国内Base URL: https://api.minimaxi.com
 * 
 * 支持模型:
 * - MiniMax-Hailuo-2.3-Fast (图生视频，性价比高，推荐)
 * - MiniMax-Hailuo-2.3 (图生视频+文生视频，效果最好)
 * - MiniMax-Hailuo-02 (支持512P低分辨率，最便宜)
 * 
 * 返回: { task_id: "xxx", base_resp: { status_code: 0, status_msg: "success" } }
 */
export async function callMiniMaxVideoCreateAPI(params: MiniMaxVideoCreateParams): Promise<AICallResult> {
  const url = `${params.baseUrl}/v1/video_generation`;
  const headers: Record<string, string> = {
    "Authorization": `Bearer ${params.apiKey}`,
    "Content-Type": "application/json",
  };

  const bodyObj: Record<string, unknown> = {
    model: params.model,
    prompt: params.prompt,
    duration: params.duration || 6,
    resolution: params.resolution || "768P",
    prompt_optimizer: params.promptOptimizer ?? true,
  };

  // 图生视频: 通过 first_frame_image 传入参考图
  if (params.firstFrameImage) {
    bodyObj.first_frame_image = params.firstFrameImage;
  }

  const body = JSON.stringify(bodyObj);
  const requestInfo = { url, method: "POST", headers: { ...headers, Authorization: "Bearer ***" }, body };

  try {
    const response = await fetch(url, { method: "POST", headers, body });
    const responseText = await response.text();

    if (!response.ok) {
      return {
        success: false,
        error: `MiniMax API返回错误 HTTP ${response.status}: ${responseText}`,
        requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
        responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
      };
    }

    // 检查 base_resp 中的错误
    try {
      const parsed = JSON.parse(responseText);
      if (parsed.base_resp && parsed.base_resp.status_code !== 0) {
        return {
          success: false,
          error: `MiniMax API业务错误: ${parsed.base_resp.status_msg || "未知错误"} (code: ${parsed.base_resp.status_code})`,
          requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
          responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
        };
      }
    } catch {
      // JSON解析失败时不做额外处理，让上层处理
    }

    return {
      success: true,
      data: responseText,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
      responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
    };
  } catch (err) {
    return {
      success: false,
      error: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
    };
  }
}

/**
 * 查询视频任务状态 — MiniMax 海螺格式
 * GET /v1/query/video_generation?task_id=xxx
 * 
 * 返回状态: "Preparing" | "Queueing" | "Processing" | "Success" | "Fail"
 * 成功时返回 file_id，用于下载视频
 */
export async function callMiniMaxVideoStatusAPI(params: { baseUrl: string; apiKey: string; taskId: string }): Promise<AICallResult> {
  const url = `${params.baseUrl}/v1/query/video_generation?task_id=${params.taskId}`;
  const headers: Record<string, string> = {
    "Authorization": `Bearer ${params.apiKey}`,
  };

  const requestInfo = { url, method: "GET", headers: { ...headers, Authorization: "Bearer ***" }, body: "" };

  try {
    const response = await fetch(url, { method: "GET", headers });
    const responseText = await response.text();

    return {
      success: response.ok,
      data: response.ok ? responseText : undefined,
      error: response.ok ? undefined : `MiniMax API返回错误 HTTP ${response.status}: ${responseText}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
      responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
    };
  } catch (err) {
    return {
      success: false,
      error: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
    };
  }
}

/**
 * 下载视频文件 — MiniMax 海螺格式
 * GET /v1/files/retrieve?file_id=xxx
 * 
 * 返回: { file: { file_id, download_url, ... }, base_resp: {...} }
 */
export async function callMiniMaxFileRetrieveAPI(params: { baseUrl: string; apiKey: string; fileId: string }): Promise<AICallResult> {
  const url = `${params.baseUrl}/v1/files/retrieve?file_id=${params.fileId}`;
  const headers: Record<string, string> = {
    "Authorization": `Bearer ${params.apiKey}`,
  };

  const requestInfo = { url, method: "GET", headers: { ...headers, Authorization: "Bearer ***" }, body: "" };

  try {
    const response = await fetch(url, { method: "GET", headers });
    const responseText = await response.text();

    return {
      success: response.ok,
      data: response.ok ? responseText : undefined,
      error: response.ok ? undefined : `MiniMax API返回错误 HTTP ${response.status}: ${responseText}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
      responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
    };
  } catch (err) {
    return {
      success: false,
      error: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
      requestInfo: { ...requestInfo, headers: { ...headers, Authorization: `Bearer ${params.apiKey}` } },
    };
  }
}

// ==================== 速创API - 视频生成 ====================

export interface SuapiVideoCreateParams {
  baseUrl: string;
  apiKey: string;
  model: string;
  prompt: string;
  firstFrameImage: string; // base64或URL
  withoutWatermark?: boolean; // 是否去水印（Grok模型支持）
  duration?: number; // 4 | 8（VEO）/ 5（Grok）
}

/**
 * 创建视频任务 — 速创API格式
 * POST /api/async/{model}?key=API_KEY
 * 
 * 支持模型:
 * - veo3.1_pro
 * - veo3.1_fast
 * - grok_imagine
 * 
 * 请求体: JSON 格式
 * 返回: { id: "xxx", status: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED" }
 */
export async function callSuapiVideoCreateAPI(params: SuapiVideoCreateParams): Promise<AICallResult> {
  // 根据模型名映射到接口路径
  const modelPath = getSuapiModelPath(params.model, params.baseUrl);
  // 速创API使用 URL参数鉴权
  const fullUrl = `${params.baseUrl}${modelPath}?key=${params.apiKey}`;
  console.log("[速创API客户端] 完整URL:", fullUrl);
  console.log("[速创API客户端] baseUrl:", params.baseUrl);
  console.log("[速创API客户端] modelPath:", modelPath);
  console.log("[速创API客户端] apiKey长度:", params.apiKey?.length);
  
  const url = fullUrl;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  const bodyObj: Record<string, unknown> = {
    model: params.model,
    prompt: params.prompt,
    first_frame_image: params.firstFrameImage,
  };

  // 可选参数
  if (params.withoutWatermark) {
    bodyObj.without_watermark = true;
  }
  if (params.duration) {
    bodyObj.duration = params.duration;
  }

  const body = JSON.stringify(bodyObj);
  const requestInfo = { url: url.replace(params.apiKey, "***"), method: "POST", headers, body };

  try {
    const response = await fetch(url, { method: "POST", headers, body });
    const responseText = await response.text();

    if (!response.ok) {
      return {
        success: false,
        error: `速创API返回错误 HTTP ${response.status}: ${responseText}`,
        requestInfo,
        responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
      };
    }

    return {
      success: true,
      data: responseText,
      requestInfo,
      responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
    };
  } catch (err) {
    return {
      success: false,
      error: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
      requestInfo,
    };
  }
}

/**
 * 根据模型名获取速创API的接口路径
 * 如果 baseUrl 已经包含完整路径，则返回空字符串
 */
function getSuapiModelPath(model: string, baseUrl: string): string {
  // 如果 baseUrl 已经包含 /api/async/，说明用户填的是完整地址，不再添加路径
  if (baseUrl.includes("/api/async/")) {
    return "";
  }
  
  const modelLower = model.toLowerCase();
  if (modelLower.includes("veo3.1_pro") || modelLower === "veo3.1_pro") {
    return "/api/async/video_veo3.1_pro";
  } else if (modelLower.includes("veo3.1_fast") || modelLower === "veo3.1_fast") {
    return "/api/async/video_veo3.1_fast";
  } else if (modelLower.includes("grok")) {
    return "/api/async/video_grok_imagine";
  }
  // 默认使用 veo3.1_pro
  return "/api/async/video_veo3.1_pro";
}

/**
 * 查询视频任务状态 — 速创API格式
 * GET /api/async/video_veo3.1_pro/{task_id}?key=API_KEY
 * 
 * 返回: { id, status, output?: { video_url }, error?: { message } }
 * 状态: PENDING → PROCESSING → COMPLETED | FAILED
 */
export async function callSuapiVideoStatusAPI(params: { baseUrl: string; apiKey: string; taskId: string; model?: string }): Promise<AICallResult> {
  // 根据模型名映射到接口路径
  const modelPath = getSuapiModelPath(params.model || "veo3.1_pro", params.baseUrl);
  
  // 构建状态查询URL
  let statusUrl: string;
  if (params.baseUrl.includes("/api/async/")) {
    // baseUrl 已经是完整路径，直接追加 taskId
    // 去掉末尾可能存在的斜杠
    const base = params.baseUrl.replace(/\/$/, "");
    statusUrl = `${base}/${params.taskId}?key=${params.apiKey}`;
  } else {
    // 去掉 /api/async/ 前缀，只取 video_xxx 部分
    const videoPart = modelPath.replace("/api/async/", "");
    statusUrl = `${params.baseUrl}/api/async/${videoPart}/${params.taskId}?key=${params.apiKey}`;
  }
  
  const headers: Record<string, string> = {};
  const requestInfo = { url: statusUrl.replace(params.apiKey, "***"), method: "GET", headers, body: "" };

  try {
    const response = await fetch(statusUrl, { method: "GET", headers });
    const responseText = await response.text();

    return {
      success: response.ok,
      data: response.ok ? responseText : undefined,
      error: response.ok ? undefined : `速创API返回错误 HTTP ${response.status}: ${responseText}`,
      requestInfo,
      responseInfo: { status: response.status, statusText: response.statusText, body: responseText },
    };
  } catch (err) {
    return {
      success: false,
      error: `网络请求失败: ${err instanceof Error ? err.message : String(err)}`,
      requestInfo,
    };
  }
}
