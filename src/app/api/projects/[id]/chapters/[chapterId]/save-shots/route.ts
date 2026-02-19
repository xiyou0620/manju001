import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

/**
 * POST /api/projects/[id]/chapters/[chapterId]/save-shots
 * 
 * 确认保存分镜到数据库
 * 
 * 流程：
 * 1. 保存所有分镜到 Shot 表
 * 2. 保存对话到 Dialogue 表
 * 3. 提取角色 → 查重 → 新建/复用
 * 4. 提取场景 → 同上
 * 5. 提取道具 → 同上
 * 6. 建立关联关系
 * 7. 返回统计结果
 */

interface ShotData {
  shotNumber: number;
  camera: string;
  cameraMovement: string;
  narration: string;
  dialogues?: { speaker: string; content: string }[];
  characters?: {
    name: string;
    appearance: string;
    costume: string;
    hairStyle: string;
    personality: string;
    props?: { name: string; description: string }[];
  }[];
  scene?: { location: string; description: string };
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; chapterId: string }> }
) {
  try {
    const { id: projectId, chapterId } = await params;
    const body = await request.json();
    const { shots } = body as { shots: ShotData[] };

    if (!shots || !Array.isArray(shots) || shots.length === 0) {
      return NextResponse.json({ error: "分镜数据为空" }, { status: 400 });
    }

    // 先删除该章节的旧分镜（如果有的话）
    await prisma.shot.deleteMany({ where: { chapterId } });
    // 清除旧的章节-素材关联
    await prisma.chapterCharacter.deleteMany({ where: { chapterId } });
    await prisma.chapterScene.deleteMany({ where: { chapterId } });
    await prisma.chapterProp.deleteMany({ where: { chapterId } });

    // 获取项目中现有的角色/场景/道具编号
    const existingCharacters = await prisma.character.findMany({ where: { projectId } });
    const existingScenes = await prisma.scene.findMany({ where: { projectId } });
    const existingProps = await prisma.prop.findMany({ where: { projectId } });

    let charCodeCounter = existingCharacters.length;
    let sceneCodeCounter = existingScenes.length;
    let propCodeCounter = existingProps.length;

    // 用于追踪本次新建的素材
    const newCharacters: string[] = [];
    const reusedCharacters: string[] = [];
    const newVersionCharacters: string[] = [];
    const newScenes: string[] = [];
    const newProps: string[] = [];

    // 处理每个分镜
    for (const shotData of shots) {
      // 拼接角色描述和场景描述（用于分镜的 characterDesc / sceneDesc 字段）
      const charDescParts: string[] = [];
      if (shotData.characters) {
        for (const c of shotData.characters) {
          charDescParts.push(`${c.name}：${c.appearance}，${c.costume}，${c.hairStyle}`);
        }
      }
      const sceneDescText = shotData.scene
        ? `【${shotData.scene.location}】${shotData.scene.description}`
        : "";

      // 创建分镜
      const shot = await prisma.shot.create({
        data: {
          chapterId,
          shotNumber: shotData.shotNumber,
          camera: shotData.camera || "",
          cameraMovement: shotData.cameraMovement || "",
          narration: shotData.narration || "",
          characterDesc: charDescParts.join("\n"),
          sceneDesc: sceneDescText,
        },
      });

      // 保存对话
      if (shotData.dialogues && shotData.dialogues.length > 0) {
        for (let i = 0; i < shotData.dialogues.length; i++) {
          const d = shotData.dialogues[i];
          await prisma.dialogue.create({
            data: {
              shotId: shot.id,
              speaker: d.speaker || "",
              content: d.content || "",
              sortOrder: i,
            },
          });
        }
      }

      // 处理角色
      if (shotData.characters) {
        for (const charData of shotData.characters) {
          if (!charData.name) continue;

          // 查找同名角色
          const existing = existingCharacters.find(
            (c) => c.name === charData.name
          );

          let characterId: string;

          if (!existing) {
            // 全新角色 → 创建
            charCodeCounter++;
            const code = `C${String(charCodeCounter).padStart(3, "0")}`;
            const newChar = await prisma.character.create({
              data: {
                projectId,
                code,
                name: charData.name,
                appearance: charData.appearance || "",
                costume: charData.costume || "",
                hairStyle: charData.hairStyle || "",
                personality: charData.personality || "",
                version: 1,
              },
            });
            characterId = newChar.id;
            existingCharacters.push(newChar);
            newCharacters.push(charData.name);
          } else {
            // 同名角色已存在
            const descSame =
              existing.appearance === (charData.appearance || "") &&
              existing.costume === (charData.costume || "");

            if (descSame) {
              // 描述相同 → 复用
              characterId = existing.id;
              reusedCharacters.push(charData.name);
            } else {
              // 描述不同 → 新建版本
              const maxVersion = existingCharacters
                .filter((c) => c.name === charData.name)
                .reduce((max, c) => Math.max(max, c.version), 0);
              charCodeCounter++;
              const code = `C${String(charCodeCounter).padStart(3, "0")}`;
              const newVersion = await prisma.character.create({
                data: {
                  projectId,
                  code,
                  name: charData.name,
                  appearance: charData.appearance || "",
                  costume: charData.costume || "",
                  hairStyle: charData.hairStyle || "",
                  personality: charData.personality || "",
                  version: maxVersion + 1,
                },
              });
              characterId = newVersion.id;
              existingCharacters.push(newVersion);
              newVersionCharacters.push(`${charData.name}(v${maxVersion + 1})`);
            }
          }

          // 建立分镜-角色关联
          await prisma.shotCharacter.upsert({
            where: { shotId_characterId: { shotId: shot.id, characterId } },
            update: {},
            create: { shotId: shot.id, characterId },
          });

          // 建立章节-角色关联
          await prisma.chapterCharacter.upsert({
            where: { chapterId_characterId: { chapterId, characterId } },
            update: {},
            create: { chapterId, characterId },
          });

          // 处理角色道具
          if (charData.props) {
            for (const propData of charData.props) {
              if (!propData.name) continue;

              const existingProp = existingProps.find(
                (p) => p.name === propData.name
              );

              let propId: string;
              if (!existingProp) {
                propCodeCounter++;
                const code = `P${String(propCodeCounter).padStart(3, "0")}`;
                const newProp = await prisma.prop.create({
                  data: {
                    projectId,
                    code,
                    name: propData.name,
                    description: propData.description || "",
                    characterId,
                  },
                });
                propId = newProp.id;
                existingProps.push(newProp);
                newProps.push(propData.name);
              } else {
                propId = existingProp.id;
              }

              await prisma.shotProp.upsert({
                where: { shotId_propId: { shotId: shot.id, propId } },
                update: {},
                create: { shotId: shot.id, propId },
              });
              await prisma.chapterProp.upsert({
                where: { chapterId_propId: { chapterId, propId } },
                update: {},
                create: { chapterId, propId },
              });
            }
          }
        }
      }

      // 处理场景
      if (shotData.scene?.location) {
        const existingScene = existingScenes.find(
          (s) => s.location === shotData.scene!.location
        );

        let sceneId: string;
        if (!existingScene) {
          sceneCodeCounter++;
          const code = `S${String(sceneCodeCounter).padStart(3, "0")}`;
          const newScene = await prisma.scene.create({
            data: {
              projectId,
              code,
              location: shotData.scene.location,
              description: shotData.scene.description || "",
            },
          });
          sceneId = newScene.id;
          existingScenes.push(newScene);
          newScenes.push(shotData.scene.location);
        } else {
          sceneId = existingScene.id;
        }

        await prisma.shotScene.upsert({
          where: { shotId_sceneId: { shotId: shot.id, sceneId } },
          update: {},
          create: { shotId: shot.id, sceneId },
        });
        await prisma.chapterScene.upsert({
          where: { chapterId_sceneId: { chapterId, sceneId } },
          update: {},
          create: { chapterId, sceneId },
        });
      }
    }

    return NextResponse.json({
      success: true,
      message: `已保存 ${shots.length} 个分镜，提取 ${newCharacters.length} 个新角色${newVersionCharacters.length > 0 ? `(含 ${newVersionCharacters.length} 个新版本)` : ""}、${newScenes.length} 个新场景、${newProps.length} 个新道具到总素材库，并已关联到当前章节`,
      stats: {
        shotCount: shots.length,
        newCharacters,
        reusedCharacters,
        newVersionCharacters,
        newScenes,
        newProps,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: `保存分镜失败: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 }
    );
  }
}
