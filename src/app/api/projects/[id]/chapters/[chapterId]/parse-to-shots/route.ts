import { NextResponse } from "next/server";

/**
 * POST /api/projects/[id]/chapters/[chapterId]/parse-to-shots
 * 
 * 将AI返回的原始文本解析为结构化分镜数据
 * 
 * 规则：
 * - JSON.parse 解析，失败直接返回错误位置和原因，不兜底
 * - 校验必要字段存在
 * - 不修改AI返回的任何数据
 */

interface ParsedDialogue {
  speaker: string;
  content: string;
}

interface ParsedCharacter {
  name: string;
  appearance: string;
  costume: string;
  hairStyle: string;
  personality: string;
}

interface ParsedScene {
  location: string;
  description: string;
}

interface ParsedShot {
  shotNumber: number;
  camera: string;
  cameraMovement: string;
  narration: string;
  dialogues?: ParsedDialogue[];
  characters?: ParsedCharacter[];
  scene?: ParsedScene;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { aiRawResponse } = body;

    if (!aiRawResponse || !aiRawResponse.trim()) {
      return NextResponse.json(
        { error: "AI原始返回文本为空，无法解析" },
        { status: 400 }
      );
    }

    // 尝试提取JSON（AI可能在JSON前后加了多余文字或```标记）
    let jsonText = aiRawResponse.trim();
    
    // 如果包含 ```json ... ```，提取中间内容
    const codeBlockMatch = jsonText.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
    if (codeBlockMatch) {
      jsonText = codeBlockMatch[1].trim();
    }
    
    // 如果不是以 { 开头，尝试找到第一个 {
    if (!jsonText.startsWith("{")) {
      const firstBrace = jsonText.indexOf("{");
      if (firstBrace === -1) {
        return NextResponse.json({
          error: "AI返回的文本中未找到JSON对象。请检查AI原文并确认提示词要求JSON格式输出。",
          rawText: aiRawResponse.substring(0, 500),
        }, { status: 400 });
      }
      jsonText = jsonText.substring(firstBrace);
    }
    
    // 截取到最后一个 }
    const lastBrace = jsonText.lastIndexOf("}");
    if (lastBrace !== -1) {
      jsonText = jsonText.substring(0, lastBrace + 1);
    }

    // JSON.parse — 失败直接报错
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (parseError) {
      const errMsg = parseError instanceof Error ? parseError.message : String(parseError);
      return NextResponse.json({
        error: `JSON解析失败: ${errMsg}`,
        hint: "请检查AI返回的原文是否为合法JSON格式。常见原因：JSON中有多余逗号、缺少引号、中文标点等。",
        rawTextPreview: jsonText.substring(0, 1000),
      }, { status: 400 });
    }

    // 校验 shots 数组存在
    if (!parsed.shots || !Array.isArray(parsed.shots)) {
      return NextResponse.json({
        error: "JSON结构不符合预期：缺少 shots 数组。",
        hint: "JSON顶层应有 { \"shots\": [...] } 结构",
        parsedKeys: Object.keys(parsed),
      }, { status: 400 });
    }

    const shots: ParsedShot[] = parsed.shots;

    // 统计
    const allCharacters = new Map<string, ParsedCharacter>();
    const allScenes = new Map<string, ParsedScene>();
    let dialogueCount = 0;

    for (const shot of shots) {
      if (shot.characters) {
        for (const char of shot.characters) {
          if (char.name && !allCharacters.has(char.name)) {
            allCharacters.set(char.name, char);
          }
        }
      }
      if (shot.scene?.location && !allScenes.has(shot.scene.location)) {
        allScenes.set(shot.scene.location, shot.scene);
      }
      if (shot.dialogues) {
        dialogueCount += shot.dialogues.length;
      }
    }

    return NextResponse.json({
      success: true,
      shots,
      summary: {
        shotCount: shots.length,
        characterCount: allCharacters.size,
        sceneCount: allScenes.size,
        dialogueCount,
        characters: Array.from(allCharacters.values()),
        scenes: Array.from(allScenes.values()),
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: `解析失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
