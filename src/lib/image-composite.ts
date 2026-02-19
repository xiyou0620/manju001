import sharp from "sharp";
import path from "path";
import fs from "fs";

/**
 * 拼接图合成工具
 * 
 * 将多张图片按网格布局拼接为一张合成图，每张子图下方带中文标注
 * 
 * 布局规则（PRD定义）：
 * - 2张 = 1行2列
 * - 3张 = 第1行2张 + 第2行1张居中
 * - 4张 = 2行2列
 * - 5张 = 第1行3张 + 第2行2张
 * - 6张及以上 = 每行3张，超出换行
 */

interface CompositeItem {
  imagePath: string;  // 本地图片路径（相对于public或绝对路径）
  label: string;      // 中文标注文字
}

interface CompositeResult {
  success: boolean;
  localPath?: string;
  error?: string;
}

// 布局计算
function calculateLayout(count: number): number[][] {
  switch (count) {
    case 2: return [[0, 1]];
    case 3: return [[0, 1], [2]];
    case 4: return [[0, 1], [2, 3]];
    case 5: return [[0, 1, 2], [3, 4]];
    default: {
      // 6+: 每行3张
      const rows: number[][] = [];
      for (let i = 0; i < count; i += 3) {
        const row: number[] = [];
        for (let j = i; j < Math.min(i + 3, count); j++) {
          row.push(j);
        }
        rows.push(row);
      }
      return rows;
    }
  }
}

// 生成带标注的SVG文字图层
function createLabelSvg(text: string, width: number, height: number): Buffer {
  // 对 SVG 中的特殊字符进行转义
  const escapedText = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${width}" height="${height}" fill="rgba(0,0,0,0.65)"/>
    <text x="${width / 2}" y="${height / 2 + 6}" 
          text-anchor="middle" 
          font-family="SimHei, Microsoft YaHei, sans-serif" 
          font-size="16" 
          fill="white"
          font-weight="bold">
      ${escapedText}
    </text>
  </svg>`;
  return Buffer.from(svg);
}

export async function compositeImages(
  items: CompositeItem[],
  outputCategory: string = "shots"
): Promise<CompositeResult> {
  if (items.length < 2) {
    return { success: false, error: "拼接图至少需要2张图片" };
  }

  try {
    const CELL_WIDTH = 512;
    const CELL_HEIGHT = 384;  // 图片区域高度
    const LABEL_HEIGHT = 32;  // 标注区域高度
    const TOTAL_CELL_HEIGHT = CELL_HEIGHT + LABEL_HEIGHT;
    const PADDING = 4;

    const layout = calculateLayout(items.length);
    const maxCols = Math.max(...layout.map((r) => r.length));
    const totalRows = layout.length;

    const canvasWidth = maxCols * CELL_WIDTH + (maxCols + 1) * PADDING;
    const canvasHeight = totalRows * TOTAL_CELL_HEIGHT + (totalRows + 1) * PADDING;

    // 创建白色画布
    const canvas = sharp({
      create: {
        width: canvasWidth,
        height: canvasHeight,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    });

    // 构建 composite 参数
    const composites: sharp.OverlayOptions[] = [];

    for (let rowIdx = 0; rowIdx < layout.length; rowIdx++) {
      const row = layout[rowIdx];
      const rowCols = row.length;
      // 居中偏移
      const rowOffset = Math.floor((canvasWidth - (rowCols * CELL_WIDTH + (rowCols - 1) * PADDING)) / 2);

      for (let colIdx = 0; colIdx < row.length; colIdx++) {
        const itemIdx = row[colIdx];
        const item = items[itemIdx];

        const x = rowOffset + colIdx * (CELL_WIDTH + PADDING);
        const y = PADDING + rowIdx * (TOTAL_CELL_HEIGHT + PADDING);

        // 解析图片路径
        let imgFullPath = item.imagePath;
        if (imgFullPath.startsWith("/uploads/")) {
          imgFullPath = path.join(process.cwd(), "public", imgFullPath);
        } else if (!path.isAbsolute(imgFullPath)) {
          imgFullPath = path.join(process.cwd(), "public", imgFullPath);
        }

        if (!fs.existsSync(imgFullPath)) {
          return { success: false, error: `图片文件不存在: ${item.imagePath}` };
        }

        // 将图片缩放到单元格尺寸
        const resizedImg = await sharp(imgFullPath)
          .resize(CELL_WIDTH, CELL_HEIGHT, { fit: "cover", position: "centre" })
          .png()
          .toBuffer();

        composites.push({
          input: resizedImg,
          top: y,
          left: x,
        });

        // 添加标注
        const labelSvg = createLabelSvg(item.label, CELL_WIDTH, LABEL_HEIGHT);
        composites.push({
          input: labelSvg,
          top: y + CELL_HEIGHT,
          left: x,
        });
      }
    }

    // 合成最终图片
    const outputBuffer = await canvas.composite(composites).png().toBuffer();

    // 保存到本地
    const outputDir = path.join(process.cwd(), "public", "uploads", outputCategory);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const filename = `composite_${Date.now()}_${Math.random().toString(36).substring(2, 8)}.png`;
    const outputPath = path.join(outputDir, filename);
    fs.writeFileSync(outputPath, outputBuffer);

    const localUrl = `/uploads/${outputCategory}/${filename}`;
    return { success: true, localPath: localUrl };
  } catch (error) {
    return { success: false, error: `拼接图合成失败: ${error instanceof Error ? error.message : String(error)}` };
  }
}
