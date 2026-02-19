import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("开始写入种子数据...");

  // 1. 全局设置
  await prisma.globalSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      volcanoApiKey: "5baaca12-1aa9-499e-851d-28f72b110add",
      volcanoBaseUrl: "https://ark.cn-beijing.volces.com/api/v3",
      relayApiKey: "sk-qPebyKxainX2rpouDurIw126v0LmfyQCK1WbdLJuPnOEeCHS",
      relayBaseUrl: "https://manju.chat",
      minimaxApiKey: "",
      minimaxBaseUrl: "https://api.minimaxi.com",
      defaultVideoDuration: 6,
      defaultVideoResolution: "768P",
    },
  });
  console.log("✅ 全局设置已写入");

  // 2. 模型配置
  const models = [
    { provider: "volcano", name: "doubao-seed-1-6-251015", purpose: "script_parse", apiFormat: "sora", sortOrder: 1 },
    { provider: "volcano", name: "doubao-seedream-4-5-251128", purpose: "image_generation", apiFormat: "sora", sortOrder: 2 },
    { provider: "relay", name: "gemini-3-pro-image-preview", purpose: "image_generation", apiFormat: "sora", sortOrder: 3 },
    { provider: "minimax", name: "MiniMax-Hailuo-2.3-Fast", purpose: "video_generation", apiFormat: "minimax", sortOrder: 4 },
    { provider: "relay", name: "sora-2-all", purpose: "video_generation", apiFormat: "sora", sortOrder: 5 },
  ];

  for (const m of models) {
    const existing = await prisma.modelConfig.findFirst({
      where: { provider: m.provider, name: m.name },
    });
    if (!existing) {
      await prisma.modelConfig.create({ data: m });
    }
  }
  console.log("✅ 模型配置已写入");

  // 3. 提示词模板
  const prompts = [
    {
      name: "剧本解析提示词",
      type: "script",
      content: `请根据以下要求处理小说内容：

1.首先根据小说剧情设定，为我提取下方小说内容/剧本内容/分镜内容中的角色形象标准描述与场景画面标准细节描述，只描述场景画面，不包含人物，最后按小说角色出场顺序排列，适配当前小说内容/剧本内容/分镜内容的题材，便于视觉呈现，输出格式如下：
  - 角色形象描述：
    - 姓名：XXX | 性别：X | 年龄：XX 岁 | 形象细节（包含发型 服装 瞳孔 面容描述等）：（如 "银白发际线 + 黑色风衣 + 红色瞳孔 + 面容精致"）
    - （依次列出原文中出现的所有角色，每个角色描述不低于50字不大于100字）。
    场景描述格式：如：【场景：医院病房内】
2.最后将上方小说内容调整成剧本解说模式，并且将转换好的解说内容按照剧情进行合理的剧本智能分段，每个分镜片段为12秒，进行细化拆分，内容不变。
3.根据解说剧情，要有解说和人物对话，不要旁白，分镜描述要有镜头+运镜+镜头描述。
记住！禁止修改原文的任何内容与剧情，禁止增加多余解说。

画面尺寸比例：{{aspect_ratio}}

小说原文内容如下：
{{story_text}}

【重要】请严格按以下JSON格式输出，仅输出JSON，不要输出任何其他文字、解释或markdown代码块标记：
{
  "shots": [
    {
      "shotNumber": 1,
      "camera": "镜头类型（远景/近景/特写/全景/中景）",
      "cameraMovement": "运镜方式（缓慢推进/快速拉远/跟拍/固定/环绕/平移等）",
      "narration": "该分镜的解说文案",
      "dialogues": [
        {"speaker": "说话人姓名", "content": "对话内容"}
      ],
      "characters": [
        {
          "name": "角色姓名",
          "appearance": "外貌描述，包含性别、年龄、面容特征，50-100字",
          "costume": "服装描述",
          "hairStyle": "发型发饰描述",
          "personality": "性格特征"
        }
      ],
      "scene": {
        "location": "场景地点名",
        "description": "场景画面细节描述，只描述环境不包含人物"
      }
    }
  ]
}`,
      variables: JSON.stringify(["story_text", "aspect_ratio"]),
    },
    {
      name: "角色提示词",
      type: "character",
      content: `请为以下角色生成一张高质量的角色立绘图。

角色名：{{character_name}}
外貌描述：{{appearance}}
服装描述：{{costume}}
发型发饰：{{hair_style}}
性格特征：{{personality}}
画面尺寸：{{aspect_ratio}}

要求：
- 全身立绘，角色居中
- 风格统一，适合短剧分镜使用
- 背景简洁干净`,
      variables: JSON.stringify(["character_name", "appearance", "costume", "hair_style", "personality", "aspect_ratio"]),
    },
    {
      name: "场景提示词",
      type: "scene",
      content: `请为以下场景生成一张高质量的场景图。

场景地点：{{scene_location}}
场景描述：{{scene_description}}
画面尺寸：{{aspect_ratio}}

要求：
- 无人物出现
- 画面构图完整
- 风格适合短剧分镜使用`,
      variables: JSON.stringify(["scene_location", "scene_description", "aspect_ratio"]),
    },
    {
      name: "道具提示词",
      type: "prop",
      content: `请为以下道具生成一张高质量的道具图。

道具名称：{{prop_name}}
道具描述：{{prop_description}}
关联角色：{{related_character}}
画面尺寸：{{aspect_ratio}}

要求：
- 道具居中展示
- 背景简洁
- 细节清晰`,
      variables: JSON.stringify(["prop_name", "prop_description", "related_character", "aspect_ratio"]),
    },
    {
      name: "分镜图提示词",
      type: "shot_image",
      content: `请根据以下分镜描述生成一张分镜画面。

分镜编号：{{shot_number}}
镜头类型：{{camera}}
运镜方式：{{camera_movement}}
解说文案：{{narration}}
对话内容：{{dialogue}}
角色形象描述：{{character_desc}}
场景画面描述：{{scene_desc}}
画面尺寸：{{aspect_ratio}}

参考图：
- 角色参考：{{character_image}}
- 场景参考：{{scene_image}}
- 道具参考：{{prop_image}}`,
      variables: JSON.stringify(["shot_number", "camera", "camera_movement", "narration", "dialogue", "character_desc", "scene_desc", "character_image", "scene_image", "prop_image", "aspect_ratio"]),
    },
    {
      name: "分镜视频提示词",
      type: "shot_video",
      content: `请根据以下分镜描述生成一段12秒的短视频。

分镜编号：{{shot_number}}
镜头类型：{{camera}}
运镜方式：{{camera_movement}}
解说文案：{{narration}}
对话内容：{{dialogue}}
角色形象描述：{{character_desc}}
场景画面描述：{{scene_desc}}
画面尺寸：{{aspect_ratio}}

参考拼接图：{{composite_image}}`,
      variables: JSON.stringify(["shot_number", "camera", "camera_movement", "narration", "dialogue", "character_desc", "scene_desc", "composite_image", "aspect_ratio"]),
    },
  ];

  for (const p of prompts) {
    await prisma.promptTemplate.upsert({
      where: { type: p.type },
      update: { name: p.name, content: p.content, variables: p.variables },
      create: p,
    });
  }
  console.log("✅ 提示词模板已写入");

  console.log("种子数据写入完成！");
}

main()
  .catch((e) => {
    console.error("种子数据写入失败:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
