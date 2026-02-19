// Mock data for prototype

export interface Character {
  id: string;
  code: string;
  name: string;
  appearance: string;
  costume: string;
  hairStyle: string;
  personality: string;
  imageUrl?: string;
  imageLocked: boolean;
  version: number;
  chapterOrigin: string;
  relatedProps: string[];
  appearsInShots: number[];
}

export interface Scene {
  id: string;
  code: string;
  location: string;
  description: string;
  imageUrl?: string;
  imageLocked: boolean;
  appearsInShots: number[];
}

export interface Prop {
  id: string;
  code: string;
  name: string;
  description: string;
  relatedCharacterId: string;
  relatedCharacterName: string;
  imageUrl?: string;
  imageLocked: boolean;
}

export interface Dialogue {
  speaker: string;
  content: string;
}

export interface Shot {
  id: string;
  shotNumber: number;
  camera: string;
  cameraMovement: string;
  narration: string;
  dialogues: Dialogue[];
  characterDesc: string;
  sceneDesc: string;
  characterIds: string[];
  sceneId: string;
  propIds: string[];
  characterImageStatus: "none" | "generating" | "done" | "locked" | "failed";
  sceneImageStatus: "none" | "generating" | "done" | "locked" | "failed";
  propImageStatus: "none" | "generating" | "done" | "locked" | "failed" | "no_prop";
  storyboardImageStatus: "none" | "generating" | "done" | "locked" | "failed";
  compositeImageStatus: "none" | "generating" | "done" | "failed";
  videoStatus: "none" | "generating" | "done" | "locked" | "failed";
  videoProgress?: number;
}

export interface Chapter {
  id: string;
  title: string;
  aspectRatio: "16:9" | "9:16";
  storyText: string;
  aiRawResponse: string;
  parseStatus: "idle" | "parsing" | "done" | "failed";
  shots: Shot[];
}

export const mockCharacters: Character[] = [
  {
    id: "c1",
    code: "C001",
    name: "李三",
    appearance: "身高一米八，剑眉星目，面容冷峻，眼神锐利",
    costume: "一袭白色长袍，腰间佩玉",
    hairStyle: "黑色长发束起，银色发冠",
    personality: "沉稳内敛，行事果断",
    imageUrl: "/placeholder-char1.jpg",
    imageLocked: true,
    version: 1,
    chapterOrigin: "第一章",
    relatedProps: ["p1"],
    appearsInShots: [1, 3, 5],
  },
  {
    id: "c1v2",
    code: "C001",
    name: "李三",
    appearance: "身高一米八，剑眉星目，面容冷峻，伤疤横亘左脸",
    costume: "一身黑色劲装，背负长弓",
    hairStyle: "黑色长发散落，额缠红带",
    personality: "冷酷决绝，杀伐果断",
    imageLocked: false,
    version: 2,
    chapterOrigin: "第二章",
    relatedProps: ["p3"],
    appearsInShots: [1, 2],
  },
  {
    id: "c2",
    code: "C002",
    name: "王美",
    appearance: "身材纤细，柳眉杏眼，肤若凝脂",
    costume: "淡紫色纱裙，腰系丝带",
    hairStyle: "乌黑长发披散，簪花步摇",
    personality: "温柔聪慧，善解人意",
    imageUrl: "/placeholder-char2.jpg",
    imageLocked: true,
    version: 1,
    chapterOrigin: "第一章",
    relatedProps: ["p2"],
    appearsInShots: [2, 4, 6],
  },
];

export const mockScenes: Scene[] = [
  {
    id: "s1",
    code: "S001",
    location: "古城门前",
    description: "巍峨古城门，月光如水倾泻，城墙上火把明灭，远处山峦叠嶂，夜色深沉",
    imageUrl: "/placeholder-scene1.jpg",
    imageLocked: true,
    appearsInShots: [1, 5],
  },
  {
    id: "s2",
    code: "S002",
    location: "酒楼内",
    description: "古色古香的酒楼大厅，红木桌椅，烛光摇曳，二楼回廊可见，人声鼎沸",
    imageUrl: "/placeholder-scene2.jpg",
    imageLocked: false,
    appearsInShots: [2, 3],
  },
  {
    id: "s3",
    code: "S003",
    location: "密林深处",
    description: "参天古树遮天蔽日，薄雾缭绕，地面落叶厚积，远处隐约有光",
    imageLocked: false,
    appearsInShots: [4, 6],
  },
];

export const mockProps: Prop[] = [
  {
    id: "p1",
    code: "P001",
    name: "长剑",
    description: "三尺青锋，剑身刻有古篆，剑鞘为白玉所制",
    relatedCharacterId: "c1",
    relatedCharacterName: "李三",
    imageUrl: "/placeholder-prop1.jpg",
    imageLocked: true,
  },
  {
    id: "p2",
    code: "P002",
    name: "玉佩",
    description: "翠绿玉佩，雕有凤凰图案，系红色丝绦",
    relatedCharacterId: "c2",
    relatedCharacterName: "王美",
    imageLocked: false,
  },
];

export const mockShots: Shot[] = [
  {
    id: "shot1",
    shotNumber: 1,
    camera: "远景",
    cameraMovement: "缓慢推进",
    narration: "夜幕降临，古城门在月光下显得格外肃穆，一个白衣身影缓缓走来",
    dialogues: [],
    characterDesc: "李三，身穿白色长袍，腰间佩玉，黑色长发束起，银色发冠，面容冷峻",
    sceneDesc: "古城门前，月光如水，城墙火把明灭，远处山峦叠嶂",
    characterIds: ["c1"],
    sceneId: "s1",
    propIds: ["p1"],
    characterImageStatus: "locked",
    sceneImageStatus: "locked",
    propImageStatus: "locked",
    storyboardImageStatus: "locked",
    compositeImageStatus: "done",
    videoStatus: "locked",
  },
  {
    id: "shot2",
    shotNumber: 2,
    camera: "近景",
    cameraMovement: "跟拍",
    narration: "她缓缓转身，目光如水，嘴角带着一丝微笑",
    dialogues: [
      { speaker: "王美", content: "你终于来了，我等你很久了。" },
    ],
    characterDesc: "王美，淡紫色纱裙，柳眉杏眼，乌黑长发披散，簪花步摇",
    sceneDesc: "酒楼内，红木桌椅，烛光摇曳",
    characterIds: ["c2"],
    sceneId: "s2",
    propIds: ["p2"],
    characterImageStatus: "locked",
    sceneImageStatus: "done",
    propImageStatus: "none",
    storyboardImageStatus: "none",
    compositeImageStatus: "none",
    videoStatus: "none",
  },
  {
    id: "shot3",
    shotNumber: 3,
    camera: "特写",
    cameraMovement: "固定",
    narration: "李三的手紧握剑柄，指节发白，目光扫过酒楼每一个角落",
    dialogues: [
      { speaker: "李三", content: "这里不安全，我们走。" },
      { speaker: "王美", content: "你发现了什么？" },
    ],
    characterDesc: "李三的手部特写，白色长袍衣袖，手握青锋长剑",
    sceneDesc: "酒楼内，从下方仰拍角度",
    characterIds: ["c1"],
    sceneId: "s2",
    propIds: ["p1"],
    characterImageStatus: "locked",
    sceneImageStatus: "done",
    propImageStatus: "locked",
    storyboardImageStatus: "none",
    compositeImageStatus: "none",
    videoStatus: "none",
  },
  {
    id: "shot4",
    shotNumber: 4,
    camera: "全景",
    cameraMovement: "航拍下推",
    narration: "两人穿越密林，薄雾笼罩四周，王美紧跟在李三身后",
    dialogues: [],
    characterDesc: "李三在前持剑开路，王美在后紧随",
    sceneDesc: "密林深处，参天古树，薄雾缭绕，远处隐约有光",
    characterIds: ["c1", "c2"],
    sceneId: "s3",
    propIds: [],
    characterImageStatus: "locked",
    sceneImageStatus: "none",
    propImageStatus: "no_prop",
    storyboardImageStatus: "none",
    compositeImageStatus: "none",
    videoStatus: "none",
  },
];

export const mockChapters: Chapter[] = [
  {
    id: "ch1",
    title: "第一章 古城夜影",
    aspectRatio: "16:9",
    storyText: "夜幕低垂，古城门在月光下显得格外肃穆。一个白衣身影从远处缓缓走来，腰间长剑轻响。城门内的酒楼中，一名紫衣女子正独自等待...",
    aiRawResponse: '{"shots":[...]}',
    parseStatus: "done",
    shots: mockShots,
  },
  {
    id: "ch2",
    title: "第二章 密林追踪",
    aspectRatio: "9:16",
    storyText: "",
    aiRawResponse: "",
    parseStatus: "idle",
    shots: [],
  },
];

export const mockAiRawResponse = `\`\`\`json
{
  "shots": [
    {
      "shotNumber": 1,
      "camera": "远景",
      "cameraMovement": "缓慢推进",
      "narration": "夜幕降临，古城门在月光下显得格外肃穆，一个白衣身影缓缓走来",
      "dialogue": "",
      "characters": [
        {
          "name": "李三",
          "appearance": "身高一米八，剑眉星目，面容冷峻，眼神锐利",
          "costume": "一袭白色长袍，腰间佩玉",
          "hairStyle": "黑色长发束起，银色发冠",
          "personality": "沉稳内敛，行事果断",
          "props": [{"name":"长剑","description":"三尺青锋，剑身刻有古篆"}]
        }
      ],
      "scene": {
        "location": "古城门前",
        "description": "巍峨古城门，月光如水倾泻，城墙上火把明灭"
      }
    },
    {
      "shotNumber": 2,
      "camera": "近景",
      "cameraMovement": "跟拍",
      "narration": "她缓缓转身，目光如水，嘴角带着一丝微笑",
      "dialogue": "你终于来了，我等你很久了。",
      "characters": [
        {
          "name": "王美",
          "appearance": "身材纤细，柳眉杏眼，肤若凝脂",
          "costume": "淡紫色纱裙，腰系丝带",
          "hairStyle": "乌黑长发披散，簪花步摇",
          "personality": "温柔聪慧，善解人意",
          "props": [{"name":"玉佩","description":"翠绿玉佩，雕有凤凰图案"}]
        }
      ],
      "scene": {
        "location": "酒楼内",
        "description": "古色古香的酒楼大厅，红木桌椅，烛光摇曳"
      }
    }
  ]
}
\`\`\``;
