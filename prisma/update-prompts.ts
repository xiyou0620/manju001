import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("开始更新提示词模板...");

  // 1. 角色生图提示词
  await prisma.promptTemplate.upsert({
    where: { type: "character" },
    update: {
      name: "角色生图提示词",
      content: `【现代都市2D人物风格】
（{{character_name}}显示在图片左上方，中文字体，竖向排列）

姓名：{{character_name}}
外貌描述：{{appearance}}
服装描述：{{costume}}
发型发饰：{{hair_style}}
性格特征：{{personality}}

画面质量：8K超清，细节清晰，色彩准确，纹理锐利，光影均匀，材质质感真实。纯白色背景，（生成全身三视图以及一张面部特写(最左边三分之一的位置是超大面部特写)，右边三分之二放全身正视图、侧视图、后视图)`,
      variables: JSON.stringify(["character_name", "appearance", "costume", "hair_style", "personality", "aspect_ratio"]),
    },
    create: {
      name: "角色生图提示词",
      type: "character",
      content: "",
      variables: "[]",
    },
  });
  console.log("✅ 角色生图提示词已更新");

  // 2. 场景生图提示词
  await prisma.promptTemplate.upsert({
    where: { type: "scene" },
    update: {
      name: "场景生图提示词",
      content: `根据以下设定，生成1张场景图。
美术风格：现代都市2D风格
场景地点：{{scene_location}}
场景描述：{{scene_description}}
其他要求：画面中不要出现人物。
输出结果为1张图片，禁止分析、解释，仅输出结果。`,
      variables: JSON.stringify(["scene_location", "scene_description", "aspect_ratio"]),
    },
    create: {
      name: "场景生图提示词",
      type: "scene",
      content: "",
      variables: "[]",
    },
  });
  console.log("✅ 场景生图提示词已更新");

  // 3. 道具生图提示词
  await prisma.promptTemplate.upsert({
    where: { type: "prop" },
    update: {
      name: "道具生图提示词",
      content: `根据以下设定，生成1张道具图。
美术风格：现代都市2D风格
道具名称：{{prop_name}}
道具描述：{{prop_description}}
关联角色：{{related_character}}
其他要求：画面中不要出现人物。
输出结果为1张图片，禁止分析、解释，仅输出结果。`,
      variables: JSON.stringify(["prop_name", "prop_description", "related_character", "aspect_ratio"]),
    },
    create: {
      name: "道具生图提示词",
      type: "prop",
      content: "",
      variables: "[]",
    },
  });
  console.log("✅ 道具生图提示词已更新");

  // 4. 分镜图生成提示词
  await prisma.promptTemplate.upsert({
    where: { type: "shot_image" },
    update: {
      name: "分镜图生成提示词",
      content: `根据剧本和美术设定生成分镜图，要求输出1张2*3的6宫格彩色分镜。

分镜剧本：
分镜编号：{{shot_number}}
镜头类型：{{camera}}
运镜方式：{{camera_movement}}
解说文案：{{narration}}
对话内容：{{dialogue}}
角色形象描述：{{character_desc}}
场景画面描述：{{scene_desc}}

角色参考图：{{character_image}}
场景参考图：{{scene_image}}
道具参考图：{{prop_image}}

其他要求：不要显示镜头号，不要显示文字备注，不要气泡框。
输出结果为1张图片，禁止分析、解释，仅输出结果。`,
      variables: JSON.stringify(["shot_number", "camera", "camera_movement", "narration", "dialogue", "character_desc", "scene_desc", "character_image", "scene_image", "prop_image", "aspect_ratio"]),
    },
    create: {
      name: "分镜图生成提示词",
      type: "shot_image",
      content: "",
      variables: "[]",
    },
  });
  console.log("✅ 分镜图生成提示词已更新");

  // 5. 分镜视频生成提示词
  await prisma.promptTemplate.upsert({
    where: { type: "shot_video" },
    update: {
      name: "分镜视频生成提示词",
      content: `【重要】严格遵循参考图中的角色外观、场景布局、道具细节！

分镜剧本：
分镜编号：{{shot_number}}
镜头类型：{{camera}}
运镜方式：{{camera_movement}}
解说文案：{{narration}}
对话内容：{{dialogue}}

角色设定：{{character_desc}}
场景设定：{{scene_desc}}
道具设定：（关联道具描述）

风格：现代都市2D风格
分镜图：{{composite_image}}

要求：
1. 角色外观必须与参考图完全一致（发型、服装、面部特征、身材比例）
2. 场景布局严格按照参考图中的环境和光影氛围
3. 道具造型和颜色参考图中展示的样子
4. 保持参考图的整体美术风格和色调
5. 镜头切换明确、画面有冲击力
6. 运动自然流畅，符合剧本节奏
7. 不要生成音频和旁边声音，需要背景音乐和特效声音。
8. 生成视频的画面要和分镜剧本一一对应上`,
      variables: JSON.stringify(["shot_number", "camera", "camera_movement", "narration", "dialogue", "character_desc", "scene_desc", "composite_image", "aspect_ratio"]),
    },
    create: {
      name: "分镜视频生成提示词",
      type: "shot_video",
      content: "",
      variables: "[]",
    },
  });
  console.log("✅ 分镜视频生成提示词已更新");

  console.log("全部提示词模板更新完成！");
}

main()
  .catch((e) => {
    console.error("更新失败:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
