/**
 * 图片下载与本地存储工具
 * 
 * 将AI生成的图片从URL下载到 public/uploads/ 目录
 * 返回可通过 /uploads/... 访问的本地路径
 */

import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";

const UPLOAD_BASE = path.join(process.cwd(), "public", "uploads");

/**
 * 从URL下载图片并保存到本地
 */
export async function downloadAndSaveImage(
  imageUrl: string,
  category: "characters" | "scenes" | "props" | "shots",
  filename?: string
): Promise<{ success: boolean; localPath?: string; error?: string }> {
  try {
    const dir = path.join(UPLOAD_BASE, category);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const response = await fetch(imageUrl);
    if (!response.ok) {
      return { success: false, error: `下载图片失败: HTTP ${response.status} ${response.statusText}` };
    }

    const contentType = response.headers.get("content-type") || "";
    let ext = ".png";
    if (contentType.includes("jpeg") || contentType.includes("jpg")) ext = ".jpg";
    else if (contentType.includes("webp")) ext = ".webp";
    else if (contentType.includes("gif")) ext = ".gif";

    const finalName = filename || `${randomUUID()}${ext}`;
    const filePath = path.join(dir, finalName);

    const buffer = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(filePath, buffer);

    // 返回可通过浏览器访问的相对路径
    const localPath = `/uploads/${category}/${finalName}`;
    return { success: true, localPath };
  } catch (err) {
    return { success: false, error: `保存图片失败: ${err instanceof Error ? err.message : String(err)}` };
  }
}

/**
 * 从base64数据保存图片
 * Gemini API 可能返回 base64 图片数据
 */
export async function saveBase64Image(
  base64Data: string,
  mimeType: string,
  category: "characters" | "scenes" | "props" | "shots",
  filename?: string
): Promise<{ success: boolean; localPath?: string; error?: string }> {
  try {
    const dir = path.join(UPLOAD_BASE, category);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    let ext = ".png";
    if (mimeType.includes("jpeg") || mimeType.includes("jpg")) ext = ".jpg";
    else if (mimeType.includes("webp")) ext = ".webp";

    const finalName = filename || `${randomUUID()}${ext}`;
    const filePath = path.join(dir, finalName);

    const buffer = Buffer.from(base64Data, "base64");
    fs.writeFileSync(filePath, buffer);

    const localPath = `/uploads/${category}/${finalName}`;
    return { success: true, localPath };
  } catch (err) {
    return { success: false, error: `保存图片失败: ${err instanceof Error ? err.message : String(err)}` };
  }
}
