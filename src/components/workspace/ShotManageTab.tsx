"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Loader2, Pencil, Check, X, Film, ImageIcon, Lock, RotateCcw,
  Layers, Eye, AlertCircle, Combine, LockOpen, Video, Download, FileText,
  ArrowRight, ChevronDown, Search, Trash2, Copy,
} from "lucide-react";
import { cn } from "@/lib/utils";

/* ══════════════════ Types ══════════════════ */
interface Dialogue { id: string; speaker: string; content: string; sortOrder: number; }
interface CharacterLink { character: { id: string; code: string; name: string; version: number; appearance: string; costume: string; hairStyle: string; personality: string; imageStatus: string; imageUrl: string | null }; }
interface SceneLink { scene: { id: string; code: string; location: string; description: string; version: number; imageStatus: string; imageUrl: string | null }; }
interface PropLink { prop: { id: string; code: string; name: string; description: string; version: number; imageStatus: string; imageUrl: string | null }; }

interface Shot {
  id: string; shotNumber: number; camera: string; cameraMovement: string;
  narration: string; characterDesc: string; sceneDesc: string;
  dialogues: Dialogue[];
  characterLinks: CharacterLink[]; sceneLinks: SceneLink[]; propLinks: PropLink[];
  storyboardImageStatus: string; storyboardImageUrl: string | null;
  compositeImageStatus: string; compositeImageUrl: string | null;
  videoStatus: string; videoUrl: string | null; videoTaskId?: string | null;
}

interface AssetOption {
  type: "character" | "scene" | "prop" | "storyboard";
  id: string; code: string; name: string; imageUrl: string;
  locked: boolean; required: boolean;
}

interface Props { projectId: string; chapterId: string; }

/* ══════════════════ Component ══════════════════ */
export function ShotManageTab({ projectId, chapterId }: Props) {
  const [shots, setShots] = useState<Shot[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingField, setEditingField] = useState<{ shotId: string; field: string } | null>(null);
  const [editValue, setEditValue] = useState("");

  // ─── 选中状态 ───
  const [selectedShots, setSelectedShots] = useState<Set<string>>(new Set());
  const [openMenuShotId, setOpenMenuShotId] = useState<string | null>(null);

  // ─── 详情面板 ───
  const [detailShot, setDetailShot] = useState<Shot | null>(null);

  // ─── 分镜图 state ───
  const [genShotImgIds, setGenShotImgIds] = useState<Set<string>>(new Set());
  const [genErrors, setGenErrors] = useState<Record<string, string>>({});
  const [detailInfo, setDetailInfo] = useState<Record<string, unknown> | null>(null);
  const [showDetailDialog, setShowDetailDialog] = useState(false);

  // ─── 分镜图预览弹窗 ───
  const [showShotImgPreviewDialog, setShowShotImgPreviewDialog] = useState(false);
  const [shotImgPreviewData, setShotImgPreviewData] = useState<Record<string, unknown> | null>(null);
  const [previewShotId, setPreviewShotId] = useState<string | null>(null);

  // ─── 批量分镜图 ───
  const [showBatchShotImgDialog, setShowBatchShotImgDialog] = useState(false);
  const [batchShotImgSel, setBatchShotImgSel] = useState<Set<string>>(new Set());
  const [batchShotImgRunning, setBatchShotImgRunning] = useState(false);
  const [batchShotImgProg, setBatchShotImgProg] = useState({ done: 0, total: 0, cur: "" });

  // ─── 批量锁定/解锁分镜图 ───
  const [showBatchLockDialog, setShowBatchLockDialog] = useState(false);
  const [showBatchUnlockDialog, setShowBatchUnlockDialog] = useState(false);
  const [batchLockSel, setBatchLockSel] = useState<Set<string>>(new Set());
  const [batchLockRunning, setBatchLockRunning] = useState(false);

  // ─── 拼接图 state ───
  const [compTargetShot, setCompTargetShot] = useState<Shot | null>(null);
  const [compOptions, setCompOptions] = useState<AssetOption[]>([]);
  const [compSelected, setCompSelected] = useState<Set<string>>(new Set());
  const [compositing, setCompositing] = useState(false);
  const [compError, setCompError] = useState("");

  // ─── 批量拼接 ───
  const [showBatchCompDialog, setShowBatchCompDialog] = useState(false);
  const [batchCompSel, setBatchCompSel] = useState<Set<string>>(new Set());
  const [batchCompRunning, setBatchCompRunning] = useState(false);
  const [batchCompProg, setBatchCompProg] = useState({ done: 0, total: 0, cur: "" });

  // ─── 图片放大预览 ───
  const [previewImage, setPreviewImage] = useState<{ url: string; shotNumber: number; label: string } | null>(null);

  // ─── 视频 state ───
  const [genVideoIds, setGenVideoIds] = useState<Set<string>>(new Set());
  const [videoErrors, setVideoErrors] = useState<Record<string, string>>({});
  const [videoSubmitParams, setVideoSubmitParams] = useState<Record<string, Record<string, unknown>>>({});
  const [showVideoParamsDialog, setShowVideoParamsDialog] = useState(false);
  const [viewingVideoParams, setViewingVideoParams] = useState<Record<string, unknown> | null>(null);

  // ─── 视频预览弹窗 ───
  const [showVideoPreviewDialog, setShowVideoPreviewDialog] = useState(false);
  const [videoPreviewData, setVideoPreviewData] = useState<Record<string, unknown> | null>(null);
  const [previewVideoShotId, setPreviewVideoShotId] = useState<string | null>(null);

  // ─── 批量视频 ───
  const [showBatchVideoDialog, setShowBatchVideoDialog] = useState(false);
  const [batchVideoSel, setBatchVideoSel] = useState<Set<string>>(new Set());
  const [batchVideoRunning, setBatchVideoRunning] = useState(false);
  const [batchVideoProg, setBatchVideoProg] = useState({ done: 0, total: 0, cur: "" });

  // ─── 素材版本选择 ───
  const [showVersionSelector, setShowVersionSelector] = useState(false);
  const [versionSelectorType, setVersionSelectorType] = useState<"character" | "scene" | "prop" | null>(null);
  const [versionSelectorData, setVersionSelectorData] = useState<{
    shotId: string;
    currentId: string;
    name: string;
    versions: { id: string; code: string; version: number; description: string }[];
  } | null>(null);
  const [loadingVersions, setLoadingVersions] = useState(false);

  /* ════════════ Data loading ════════════ */
  const fetchShots = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/chapters/${chapterId}`);
      const data = await res.json();
      if (data.shots) setShots(data.shots);
    } catch (err) { console.error("加载分镜失败:", err); }
    finally { setLoading(false); }
  }, [projectId, chapterId]);

  useEffect(() => { fetchShots(); }, [fetchShots]);

  /* ════════════ Field editing ════════════ */
  const saveField = async (shotId: string, field: string, value: string) => {
    try {
      await fetch(`/api/shots/${shotId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [field]: value }) });
      setShots(shots.map((s) => (s.id === shotId ? { ...s, [field]: value } : s)));
    } catch (err) { console.error("保存失败:", err); }
    setEditingField(null);
  };

  const saveDialogue = async (shotId: string, dialogueId: string, field: string, value: string) => {
    try {
      await fetch(`/api/shots/${shotId}/dialogues`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dialogueId, [field]: value }) });
      fetchShots();
    } catch (err) { console.error("保存对话失败:", err); }
    setEditingField(null);
  };

  /* ════════════ 分镜图 ══════════════════ */
  const canGenShotImg = (s: Shot) =>
    s.characterLinks.every((l) => l.character.imageStatus === "locked")
    && s.sceneLinks.every((l) => l.scene.imageStatus === "locked")
    && s.propLinks.every((l) => l.prop.imageStatus === "locked");

  const getMissing = (s: Shot) => {
    const m: string[] = [];
    s.characterLinks.filter((l) => l.character.imageStatus !== "locked").forEach((l) => m.push(`角色「${l.character.name}」`));
    s.sceneLinks.filter((l) => l.scene.imageStatus !== "locked").forEach((l) => m.push(`场景「${l.scene.location}」`));
    s.propLinks.filter((l) => l.prop.imageStatus !== "locked").forEach((l) => m.push(`道具「${l.prop.name}」`));
    return m;
  };

  const genShotImage = async (shotId: string) => {
    try {
      const res = await fetch("/api/generate/shot-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shotId, previewOnly: true }),
      });
      const data = await res.json();
      if (!data.success) {
        setGenShotImgIds((p) => new Set(p).add(shotId));
        setGenErrors((p) => { const n = { ...p }; delete n[shotId]; return n; });
        try {
          const genRes = await fetch("/api/generate/shot-image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shotId }) });
          const genData = await genRes.json();
          if (!genData.success) { setGenErrors((p) => ({ ...p, [shotId]: genData.error || "生成失败" })); setDetailInfo(genData.requestInfo || null); }
          fetchShots();
        } catch (err) { setGenErrors((p) => ({ ...p, [shotId]: `网络错误: ${err instanceof Error ? err.message : String(err)}` })); }
        finally { setGenShotImgIds((p) => { const n = new Set(p); n.delete(shotId); return n; }); }
        return;
      }
      setShotImgPreviewData(data.previewData);
      setPreviewShotId(shotId);
      setShowShotImgPreviewDialog(true);
    } catch (err) {
      console.error("获取预览数据失败:", err);
      setGenShotImgIds((p) => new Set(p).add(shotId));
      setGenErrors((p) => { const n = { ...p }; delete n[shotId]; return n; });
      try {
        const genRes = await fetch("/api/generate/shot-image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shotId }) });
        const genData = await genRes.json();
        if (!genData.success) { setGenErrors((p) => ({ ...p, [shotId]: genData.error || "生成失败" })); setDetailInfo(genData.requestInfo || null); }
        fetchShots();
      } catch (e) { setGenErrors((p) => ({ ...p, [shotId]: `网络错误: ${e instanceof Error ? e.message : String(e)}` })); }
      finally { setGenShotImgIds((p) => { const n = new Set(p); n.delete(shotId); return n; }); }
    }
  };

  const confirmGenShotImage = async () => {
    if (!previewShotId) return;
    setShowShotImgPreviewDialog(false);
    setGenShotImgIds((p) => new Set(p).add(previewShotId));
    setGenErrors((p) => { const n = { ...p }; delete n[previewShotId]; return n; });
    try {
      const res = await fetch("/api/generate/shot-image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shotId: previewShotId }) });
      const data = await res.json();
      if (!data.success) { setGenErrors((p) => ({ ...p, [previewShotId]: data.error || "生成失败" })); setDetailInfo(data.requestInfo || null); }
      fetchShots();
    } catch (err) { setGenErrors((p) => ({ ...p, [previewShotId]: `网络错误: ${err instanceof Error ? err.message : String(err)}` })); }
    finally { setGenShotImgIds((p) => { const n = new Set(p); n.delete(previewShotId); return n; }); setPreviewShotId(null); }
  };

  const toggleShotImgLock = async (shotId: string, cur: string) => {
    try { await fetch(`/api/shots/${shotId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ storyboardImageStatus: cur === "locked" ? "done" : "locked" }) }); fetchShots(); }
    catch (err) { console.error("更新失败:", err); }
  };

  // 批量锁定分镜图
  const openBatchLock = () => {
    const e = shots.filter((s) => s.storyboardImageUrl && s.storyboardImageStatus !== "locked");
    setBatchLockSel(new Set(e.map((s) => s.id)));
    setShowBatchLockDialog(true);
  };

  // 批量解锁分镜图
  const openBatchUnlock = () => {
    const e = shots.filter((s) => s.storyboardImageStatus === "locked");
    setBatchLockSel(new Set(e.map((s) => s.id)));
    setShowBatchUnlockDialog(true);
  };

  const runBatchLock = async () => {
    const ids = Array.from(batchLockSel);
    if (!ids.length) return;
    setBatchLockRunning(true);
    try {
      for (const shotId of ids) {
        await fetch(`/api/shots/${shotId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ storyboardImageStatus: "locked" })
        });
      }
      fetchShots();
    } catch (err) {
      console.error("批量锁定失败:", err);
    } finally {
      setBatchLockRunning(false);
      setShowBatchLockDialog(false);
    }
  };

  const runBatchUnlock = async () => {
    const ids = Array.from(batchLockSel);
    if (!ids.length) return;
    setBatchLockRunning(true);
    try {
      for (const shotId of ids) {
        await fetch(`/api/shots/${shotId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ storyboardImageStatus: "done" })
        });
      }
      fetchShots();
    } catch (err) {
      console.error("批量解锁失败:", err);
    } finally {
      setBatchLockRunning(false);
      setShowBatchUnlockDialog(false);
    }
  };

  // 批量分镜图
  const openBatchShotImg = () => { const e = shots.filter((s) => canGenShotImg(s) && s.storyboardImageStatus !== "locked"); setBatchShotImgSel(new Set(e.map((s) => s.id))); setBatchShotImgProg({ done: 0, total: 0, cur: "" }); setShowBatchShotImgDialog(true); };
  const runBatchShotImg = async () => {
    const ids = Array.from(batchShotImgSel); if (!ids.length) return;
    setBatchShotImgRunning(true); setBatchShotImgProg({ done: 0, total: ids.length, cur: "" });
    for (let i = 0; i < ids.length; i++) {
      const s = shots.find((x) => x.id === ids[i]);
      setBatchShotImgProg({ done: i, total: ids.length, cur: `分镜#${s?.shotNumber || "?"}` });
      try { const r = await fetch("/api/generate/shot-image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shotId: ids[i] }) }); const d = await r.json(); if (!d.success) setGenErrors((p) => ({ ...p, [ids[i]]: d.error || "失败" })); }
      catch (err) { setGenErrors((p) => ({ ...p, [ids[i]]: String(err) })); }
    }
    setBatchShotImgProg({ done: ids.length, total: ids.length, cur: "完成" }); setBatchShotImgRunning(false); fetchShots();
  };

  /* ════════════ 拼接图 ══════════════════ */
  const canComp = (s: Shot) => s.storyboardImageStatus === "locked";

  const openCompDialog = (shot: Shot) => {
    const opts: AssetOption[] = [];
    shot.characterLinks.forEach((l) => opts.push({ type: "character", id: l.character.id, code: l.character.code, name: l.character.name, imageUrl: l.character.imageUrl || "", locked: l.character.imageStatus === "locked", required: false }));
    shot.sceneLinks.forEach((l) => opts.push({ type: "scene", id: l.scene.id, code: l.scene.code, name: l.scene.location, imageUrl: l.scene.imageUrl || "", locked: l.scene.imageStatus === "locked", required: false }));
    shot.propLinks.forEach((l) => opts.push({ type: "prop", id: l.prop.id, code: l.prop.code, name: l.prop.name, imageUrl: l.prop.imageUrl || "", locked: l.prop.imageStatus === "locked", required: false }));
    opts.push({ type: "storyboard", id: shot.id, code: `分镜#${shot.shotNumber}`, name: `分镜#${shot.shotNumber}`, imageUrl: shot.storyboardImageUrl || "", locked: true, required: true });
    setCompOptions(opts);
    setCompSelected(new Set(opts.filter((o) => o.locked).map((o) => `${o.type}:${o.id}`)));
    setCompTargetShot(shot); setCompError("");
  };

  const doComp = async () => {
    if (!compTargetShot) return;
    const sel = compOptions.filter((o) => compSelected.has(`${o.type}:${o.id}`));
    if (sel.length < 2) { setCompError("至少需要选择2张图片"); return; }
    setCompositing(true); setCompError("");
    try {
      const r = await fetch("/api/generate/composite-image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shotId: compTargetShot.id, selectedAssets: sel.map((o) => ({ type: o.type, id: o.id, code: o.code, name: o.name, imageUrl: o.imageUrl })) }) });
      const d = await r.json();
      if (!d.success) setCompError(d.error || "拼接失败");
      else { setCompTargetShot(null); fetchShots(); }
    } catch (err) { setCompError(`错误: ${err instanceof Error ? err.message : String(err)}`); }
    finally { setCompositing(false); }
  };

  // 批量拼接
  const openBatchComp = () => { const e = shots.filter((s) => canComp(s) && s.compositeImageStatus !== "done"); setBatchCompSel(new Set(e.map((s) => s.id))); setBatchCompProg({ done: 0, total: 0, cur: "" }); setShowBatchCompDialog(true); };
  const runBatchComp = async () => {
    const ids = Array.from(batchCompSel); if (!ids.length) return;
    setBatchCompRunning(true); setBatchCompProg({ done: 0, total: ids.length, cur: "" });
    for (let i = 0; i < ids.length; i++) {
      const shot = shots.find((s) => s.id === ids[i]); if (!shot) continue;
      setBatchCompProg({ done: i, total: ids.length, cur: `分镜#${shot.shotNumber}` });
      const assets: { type: string; id: string; code: string; name: string; imageUrl: string }[] = [];
      shot.characterLinks.forEach((l) => { if (l.character.imageStatus === "locked" && l.character.imageUrl) assets.push({ type: "character", id: l.character.id, code: l.character.code, name: l.character.name, imageUrl: l.character.imageUrl }); });
      shot.sceneLinks.forEach((l) => { if (l.scene.imageStatus === "locked" && l.scene.imageUrl) assets.push({ type: "scene", id: l.scene.id, code: l.scene.code, name: l.scene.location, imageUrl: l.scene.imageUrl }); });
      shot.propLinks.forEach((l) => { if (l.prop.imageStatus === "locked" && l.prop.imageUrl) assets.push({ type: "prop", id: l.prop.id, code: l.prop.code, name: l.prop.name, imageUrl: l.prop.imageUrl }); });
      assets.push({ type: "storyboard", id: shot.id, code: `分镜#${shot.shotNumber}`, name: `分镜#${shot.shotNumber}`, imageUrl: shot.storyboardImageUrl || "" });
      try { await fetch("/api/generate/composite-image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shotId: shot.id, selectedAssets: assets }) }); }
      catch (err) { console.error(`分镜#${shot.shotNumber} 拼接错误:`, err); }
    }
    setBatchCompProg({ done: ids.length, total: ids.length, cur: "完成" }); setBatchCompRunning(false); fetchShots();
  };

  /* ════════════ 视频生成 ══════════════════ */
  const canGenVideo = (s: Shot) => s.compositeImageStatus === "done" && !!s.compositeImageUrl;

  const genVideo = async (shotId: string) => {
    try {
      const r = await fetch("/api/generate/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shotId, previewOnly: true }),
      });
      const d = await r.json();
      if (!d.success) {
        setGenVideoIds((p) => new Set(p).add(shotId));
        setVideoErrors((p) => { const n = { ...p }; delete n[shotId]; return n; });
        try {
          const genRes = await fetch("/api/generate/video", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shotId }) });
          const genData = await genRes.json();
          if (genData.submitParams) setVideoSubmitParams((p) => ({ ...p, [shotId]: genData.submitParams }));
          if (!genData.success) { setVideoErrors((p) => ({ ...p, [shotId]: genData.error || "生成失败" })); if (genData.requestInfo) setDetailInfo(genData.requestInfo); }
          fetchShots();
        } catch (err) { setVideoErrors((p) => ({ ...p, [shotId]: `网络错误: ${err instanceof Error ? err.message : String(err)}` })); }
        finally { setGenVideoIds((p) => { const n = new Set(p); n.delete(shotId); return n; }); }
        return;
      }
      setVideoPreviewData(d.previewData);
      setPreviewVideoShotId(shotId);
      setShowVideoPreviewDialog(true);
    } catch (err) {
      console.error("获取预览数据失败:", err);
      setGenVideoIds((p) => new Set(p).add(shotId));
      setVideoErrors((p) => { const n = { ...p }; delete n[shotId]; return n; });
      try {
        const genRes = await fetch("/api/generate/video", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shotId }) });
        const genData = await genRes.json();
        if (genData.submitParams) setVideoSubmitParams((p) => ({ ...p, [shotId]: genData.submitParams }));
        if (!genData.success) { setVideoErrors((p) => ({ ...p, [shotId]: genData.error || "生成失败" })); if (genData.requestInfo) setDetailInfo(genData.requestInfo); }
        fetchShots();
      } catch (e) { setVideoErrors((p) => ({ ...p, [shotId]: `网络错误: ${e instanceof Error ? e.message : String(e)}` })); }
      finally { setGenVideoIds((p) => { const n = new Set(p); n.delete(shotId); return n; }); }
    }
  };

  const confirmGenVideo = async () => {
    if (!previewVideoShotId) return;
    setShowVideoPreviewDialog(false);
    setGenVideoIds((p) => new Set(p).add(previewVideoShotId));
    setVideoErrors((p) => { const n = { ...p }; delete n[previewVideoShotId]; return n; });
    try {
      const res = await fetch("/api/generate/video", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shotId: previewVideoShotId }) });
      const data = await res.json();
      if (data.submitParams) setVideoSubmitParams((p) => ({ ...p, [previewVideoShotId]: data.submitParams }));
      if (!data.success) { setVideoErrors((p) => ({ ...p, [previewVideoShotId]: data.error || "生成失败" })); if (data.requestInfo) setDetailInfo(data.requestInfo); }
      fetchShots();
    } catch (err) { setVideoErrors((p) => ({ ...p, [previewVideoShotId]: `网络错误: ${err instanceof Error ? err.message : String(err)}` })); }
    finally { setGenVideoIds((p) => { const n = new Set(p); n.delete(previewVideoShotId); return n; }); setPreviewVideoShotId(null); }
  };

  const toggleVideoLock = async (shotId: string, cur: string) => {
    try { await fetch(`/api/shots/${shotId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ videoStatus: cur === "locked" ? "done" : "locked" }) }); fetchShots(); }
    catch (err) { console.error("更新失败:", err); }
  };

  // 批量视频
  const openBatchVideo = () => { const e = shots.filter((s) => canGenVideo(s) && s.videoStatus !== "locked"); setBatchVideoSel(new Set(e.map((s) => s.id))); setBatchVideoProg({ done: 0, total: 0, cur: "" }); setShowBatchVideoDialog(true); };
  const runBatchVideo = async () => {
    const ids = Array.from(batchVideoSel); if (!ids.length) return;
    setBatchVideoRunning(true); setBatchVideoProg({ done: 0, total: ids.length, cur: "" });
    for (let i = 0; i < ids.length; i++) {
      const s = shots.find((x) => x.id === ids[i]);
      setBatchVideoProg({ done: i, total: ids.length, cur: `分镜#${s?.shotNumber || "?"}` });
      try { const r = await fetch("/api/generate/video", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shotId: ids[i] }) }); const d = await r.json(); if (!d.success) setVideoErrors((p) => ({ ...p, [ids[i]]: d.error || "失败" })); }
      catch (err) { setVideoErrors((p) => ({ ...p, [ids[i]]: String(err) })); }
    }
    setBatchVideoProg({ done: ids.length, total: ids.length, cur: "完成" }); setBatchVideoRunning(false); fetchShots();
  };

  /* ════════════ 批量下载 ══════════════════ */
  const downloadChapterVideos = () => {
    window.open(`/api/projects/${projectId}/chapters/${chapterId}/download?type=video`, "_blank");
  };

  const downloadChapterDescs = () => {
    window.open(`/api/projects/${projectId}/chapters/${chapterId}/download?type=desc`, "_blank");
  };

  const hasAnyVideo = shots.some((s) => s.videoUrl && (s.videoStatus === "done" || s.videoStatus === "locked"));

  /* ════════════ 素材版本选择 ══════════════════ */
  const openVersionSelector = async (shotId: string, type: "character" | "scene" | "prop", currentId: string, name: string) => {
    setVersionSelectorType(type);
    setLoadingVersions(true);
    setShowVersionSelector(true);

    try {
      let url = "";
      let data: { characters?: { allVersions: { id: string; code: string; version: number; description?: string }[] }[]; scenes?: { allVersions: { id: string; code: string; version: number; description?: string }[] }[]; props?: { allVersions: { id: string; code: string; version: number; description?: string }[] }[] } = { characters: [], scenes: [], props: [] };

      if (type === "character") {
        url = `/api/shots/${shotId}/characters`;
      } else if (type === "scene") {
        url = `/api/shots/${shotId}/scenes`;
      } else {
        url = `/api/shots/${shotId}/props`;
      }

      const res = await fetch(url);
      data = await res.json();

      let versions: { id: string; code: string; version: number; description: string }[] = [];

      if (type === "character" && data.characters) {
        const charData = data.characters.find((c: { currentCharacter: { id: string } }) => c.currentCharacter.id === currentId);
        if (charData) {
          versions = charData.allVersions.map((v: { id: string; code: string; version: number; appearance: string; costume: string }) => ({
            id: v.id,
            code: v.code,
            version: v.version,
            description: `${v.appearance || ''} ${v.costume || ''}`.trim() || '无描述',
          }));
        }
      } else if (type === "scene" && data.scenes) {
        const sceneData = data.scenes.find((s: { currentScene: { id: string } }) => s.currentScene.id === currentId);
        if (sceneData) {
          versions = sceneData.allVersions.map((v: { id: string; code: string; version: number; description: string }) => ({
            id: v.id,
            code: v.code,
            version: v.version,
            description: v.description || '无描述',
          }));
        }
      } else if (type === "prop" && data.props) {
        const propData = data.props.find((p: { currentProp: { id: string } }) => p.currentProp.id === currentId);
        if (propData) {
          versions = propData.allVersions.map((v: { id: string; code: string; version: number; description: string }) => ({
            id: v.id,
            code: v.code,
            version: v.version,
            description: v.description || '无描述',
          }));
        }
      }

      setVersionSelectorData({
        shotId,
        currentId,
        name,
        versions,
      });
    } catch (err) {
      console.error("获取版本列表失败:", err);
    } finally {
      setLoadingVersions(false);
    }
  };

  const changeVersion = async (newId: string) => {
    if (!versionSelectorData || !versionSelectorType) return;

    try {
      let url = "";
      if (versionSelectorType === "character") {
        url = `/api/shots/${versionSelectorData.shotId}/characters`;
      } else if (versionSelectorType === "scene") {
        url = `/api/shots/${versionSelectorData.shotId}/scenes`;
      } else {
        url = `/api/shots/${versionSelectorData.shotId}/props`;
      }

      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          [versionSelectorType === "character" ? "characterId" : versionSelectorType === "scene" ? "sceneId" : "propId"]: newId,
        }),
      });

      if (res.ok) {
        setShowVersionSelector(false);
        fetchShots();
      } else {
        const data = await res.json();
        alert(data.error || "切换版本失败");
      }
    } catch (err) {
      alert(`切换版本失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  /* ════════════ 批量选择操作 ══════════════════ */
  const toggleSelectAll = () => {
    if (selectedShots.size === shots.length) {
      setSelectedShots(new Set());
    } else {
      setSelectedShots(new Set(shots.map(s => s.id)));
    }
  };

  const toggleSelectShot = (shotId: string) => {
    const newSelected = new Set(selectedShots);
    if (newSelected.has(shotId)) {
      newSelected.delete(shotId);
    } else {
      newSelected.add(shotId);
    }
    setSelectedShots(newSelected);
  };

  const handleBatchDelete = async () => {
    if (selectedShots.size === 0) return;
    if (!confirm(`确定要删除选中的 ${selectedShots.size} 个分镜吗？`)) return;

    try {
      for (const shotId of selectedShots) {
        await fetch(`/api/shots/${shotId}`, { method: "DELETE" });
      }
      setSelectedShots(new Set());
      fetchShots();
    } catch (err) {
      console.error("批量删除失败:", err);
    }
  };

  const handleBatchLock = async () => {
    if (selectedShots.size === 0) return;

    try {
      for (const shotId of selectedShots) {
        const shot = shots.find(s => s.id === shotId);
        if (shot && shot.storyboardImageUrl) {
          await fetch(`/api/shots/${shotId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ storyboardImageStatus: "locked", videoStatus: "locked" })
          });
        }
      }
      fetchShots();
    } catch (err) {
      console.error("批量锁定失败:", err);
    }
  };

  /* ════════════ Render helpers ══════════════════ */
  const renderEditField = (shotId: string, field: string, value: string, label: string) => {
    const editing = editingField?.shotId === shotId && editingField?.field === field;
    return (
      <div className="flex items-start gap-2">
        <span className="text-xs text-gray-400 w-16 shrink-0 pt-0.5">{label}:</span>
        {editing ? (
          <div className="flex-1 flex gap-1">
            <Input className="h-7 text-xs" value={editValue} onChange={(e) => setEditValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") saveField(shotId, field, editValue); if (e.key === "Escape") setEditingField(null); }} autoFocus />
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => saveField(shotId, field, editValue)}><Check className="h-3 w-3 text-green-500" /></Button>
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setEditingField(null)}><X className="h-3 w-3 text-gray-400" /></Button>
          </div>
        ) : (
          <div className="flex-1 flex items-start gap-1 group">
            <span className="text-sm flex-1">{value || "—"}</span>
            <Button variant="ghost" size="sm" className="h-5 w-5 p-0 opacity-0 group-hover:opacity-100"
              onClick={() => { setEditingField({ shotId, field }); setEditValue(value); }}><Pencil className="h-3 w-3" /></Button>
          </div>
        )}
      </div>
    );
  };

  // 状态图标渲染
  const StatusIcon = ({ status, locked }: { status: string; locked?: boolean }) => {
    if (locked || status === "locked") {
      return <span className="text-green-600">✓</span>;
    } else if (status === "done") {
      return <span className="text-blue-600">✓</span>;
    } else if (status === "generating" || status === "pending") {
      return <Loader2 className="h-3 w-3 animate-spin text-orange-500" />;
    } else if (status === "failed") {
      return <span className="text-red-500">✗</span>;
    } else {
      return <span className="text-gray-300">○</span>;
    }
  };

  // 操作菜单组件
  const OperationMenu = ({ shot, onClose }: { shot: Shot; onClose: () => void }) => {
    const canImg = canGenShotImg(shot);
    const missing = getMissing(shot);
    const canCp = canComp(shot);
    const canVid = canGenVideo(shot);
    const isGenImg = genShotImgIds.has(shot.id);
    const isGenVid = genVideoIds.has(shot.id);

    return (
      <div className="absolute right-0 top-full mt-1 z-50 bg-white border rounded-lg shadow-lg py-1 min-w-[160px]">
        <button
          className="w-full px-3 py-1.5 text-left text-sm hover:bg-gray-50 flex items-center gap-2"
          onClick={() => { genShotImage(shot.id); onClose(); }}
          disabled={!canImg || isGenImg}
        >
          {isGenImg && <Loader2 className="h-3 w-3 animate-spin" />}
          生成分镜图
        </button>
        <button
          className="w-full px-3 py-1.5 text-left text-sm hover:bg-gray-50 flex items-center gap-2"
          onClick={() => { openCompDialog(shot); onClose(); }}
          disabled={!canCp}
        >
          <Combine className="h-3 w-3" />
          {shot.compositeImageUrl ? "重新拼接" : "选择资源并拼接"}
        </button>
        <button
          className="w-full px-3 py-1.5 text-left text-sm hover:bg-gray-50 flex items-center gap-2"
          onClick={() => { genVideo(shot.id); onClose(); }}
          disabled={!canVid || isGenVid}
        >
          {isGenVid && <Loader2 className="h-3 w-3 animate-spin" />}
          {shot.videoUrl ? "重新生成" : "生成分镜视频"}
        </button>
        <div className="border-t my-1" />
        <button
          className="w-full px-3 py-1.5 text-left text-sm hover:bg-gray-50 flex items-center gap-2"
          onClick={() => { toggleShotImgLock(shot.id, shot.storyboardImageStatus); onClose(); }}
        >
          {shot.storyboardImageStatus === "locked" ? <LockOpen className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
          {shot.storyboardImageStatus === "locked" ? "解锁分镜图" : "锁定分镜图"}
        </button>
        <button
          className="w-full px-3 py-1.5 text-left text-sm hover:bg-gray-50 flex items-center gap-2 text-red-600"
          onClick={async () => {
            if (confirm(`确定要删除分镜 #${shot.shotNumber} 吗？`)) {
              await fetch(`/api/shots/${shot.id}`, { method: "DELETE" });
              fetchShots();
            }
            onClose();
          }}
        >
          <Trash2 className="h-3 w-3" />
          删除分镜
        </button>
      </div>
    );
  };

  /* ════════════ Main ══════════════════ */
  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /><span className="ml-2 text-gray-500">加载分镜...</span></div>;
  if (shots.length === 0) return <div className="flex flex-col items-center justify-center py-20 text-gray-400"><Film className="h-12 w-12 mb-3 opacity-30" /><p>暂无分镜数据</p><p className="text-sm">请先在「文案与解析」Tab中完成AI解析并保存分镜</p></div>;

  return (
    <div className="p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="font-semibold">分镜列表 ({shots.length} 个分镜)</h3>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" size="sm" className="gap-1" onClick={openBatchLock} title="批量锁定分镜图"><Lock className="h-3 w-3" /> 批量锁定</Button>
          <Button variant="outline" size="sm" className="gap-1" onClick={openBatchUnlock} title="批量解锁分镜图"><LockOpen className="h-3 w-3" /> 批量解锁</Button>
          <Button variant="outline" size="sm" className="gap-1" onClick={openBatchShotImg}><Layers className="h-3 w-3" /> 批量生成分镜图</Button>
          <Button variant="outline" size="sm" className="gap-1" onClick={openBatchComp}><Combine className="h-3 w-3" /> 批量拼接</Button>
          <Button variant="outline" size="sm" className="gap-1" onClick={openBatchVideo}><Video className="h-3 w-3" /> 批量生成视频</Button>
          <Button variant="outline" size="sm" className="gap-1" disabled={!hasAnyVideo} onClick={downloadChapterVideos}><Download className="h-3 w-3" /> 批量下载视频</Button>
          <Button variant="outline" size="sm" className="gap-1" onClick={downloadChapterDescs}><Download className="h-3 w-3" /> 下载描述文件</Button>
        </div>
      </div>

      {/* 紧凑网格布局 */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3">
        {shots.map((shot) => {
          const isSelected = selectedShots.has(shot.id);
          const isMenuOpen = openMenuShotId === shot.id;
          const canImg = canGenShotImg(shot);
          const canCp = canComp(shot);
          const canVid = canGenVideo(shot);
          const isGenImg = genShotImgIds.has(shot.id);
          const isGenVid = genVideoIds.has(shot.id);

          return (
            <div
              key={shot.id}
              className={cn(
                "border rounded-lg overflow-hidden bg-white hover:shadow-md transition-shadow cursor-pointer relative",
                isSelected && "ring-2 ring-blue-500"
              )}
              onClick={() => setDetailShot(shot)}
            >
              {/* 选中状态 */}
              <div
                className="absolute top-2 left-2 z-10"
                onClick={(e) => e.stopPropagation()}
              >
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={() => toggleSelectShot(shot.id)}
                  className="bg-white/90"
                />
              </div>

              {/* 操作菜单按钮 */}
              <div className="absolute top-2 right-2 z-10" onClick={(e) => e.stopPropagation()}>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 w-6 p-0 bg-white/90"
                  onClick={() => setOpenMenuShotId(isMenuOpen ? null : shot.id)}
                >
                  <ChevronDown className="h-3 w-3" />
                </Button>
                {isMenuOpen && (
                  <OperationMenu shot={shot} onClose={() => setOpenMenuShotId(null)} />
                )}
              </div>

              {/* 缩略图 */}
              <div className="aspect-video bg-gray-100 relative">
                {shot.storyboardImageUrl ? (
                  <img src={shot.storyboardImageUrl} alt={`分镜#${shot.shotNumber}`} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-gray-300">
                    <ImageIcon className="h-6 w-6 mb-1" />
                    <span className="text-xs">无图</span>
                  </div>
                )}
                {isGenImg && (
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <Loader2 className="h-5 w-5 animate-spin text-white" />
                  </div>
                )}
                {shot.storyboardImageStatus === "locked" && (
                  <div className="absolute top-1 right-1">
                    <Badge className="bg-green-600 text-white text-[10px] gap-0.5 px-1">
                      <Lock className="h-2 w-2" />
                    </Badge>
                  </div>
                )}
              </div>

              {/* 分镜信息 */}
              <div className="p-2 space-y-1">
                <div className="flex items-center gap-1">
                  <Badge className="bg-blue-100 text-blue-700 font-mono text-xs">#{shot.shotNumber}</Badge>
                </div>
                <div className="text-xs text-gray-600 truncate">
                  {shot.camera} · {shot.cameraMovement}
                </div>

                {/* 状态列表 */}
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px]">
                  <div className="flex items-center gap-1">
                    <StatusIcon status={shot.characterLinks.length > 0 ? shot.characterLinks[0].character.imageStatus : "none"} />
                    <span className="text-gray-500">角色</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <StatusIcon status={shot.sceneLinks.length > 0 ? shot.sceneLinks[0].scene.imageStatus : "none"} />
                    <span className="text-gray-500">场景</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <StatusIcon status={shot.storyboardImageStatus} locked={shot.storyboardImageStatus === "locked"} />
                    <span className="text-gray-500">分镜</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <StatusIcon status={shot.compositeImageStatus} />
                    <span className="text-gray-500">拼接</span>
                  </div>
                  <div className="flex items-center gap-1 col-span-2">
                    <StatusIcon status={shot.videoStatus} locked={shot.videoStatus === "locked"} />
                    <span className="text-gray-500">视频</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 底部批量操作栏 */}
      <div className="flex items-center justify-between pt-2 border-t">
        <div className="flex items-center gap-2">
          <Checkbox
            checked={selectedShots.size === shots.length && shots.length > 0}
            onCheckedChange={toggleSelectAll}
          />
          <span className="text-sm text-gray-600">全选</span>
          <span className="text-sm text-gray-400">已选 {selectedShots.size}/{shots.length}</span>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-1 text-red-600"
            onClick={handleBatchDelete}
            disabled={selectedShots.size === 0}
          >
            <Trash2 className="h-3 w-3" />
            批量删除
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1"
            onClick={handleBatchLock}
            disabled={selectedShots.size === 0}
          >
            <Lock className="h-3 w-3" />
            批量锁定
          </Button>
        </div>
      </div>

      {/* ════ 详情面板（右侧滑出） ════ */}
      {detailShot && (
        <div className="fixed inset-y-0 right-0 w-[600px] bg-white shadow-2xl z-50 overflow-y-auto transform transition-transform">
          <div className="p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">分镜#{detailShot.shotNumber} 详情</h3>
              <Button variant="ghost" size="sm" onClick={() => setDetailShot(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* 分镜图 */}
            <div className="border rounded-lg overflow-hidden mb-4">
              <div className="relative">
                <div className="aspect-video bg-gray-100">
                  {detailShot.storyboardImageUrl ? (
                    <button type="button" className="w-full h-full block cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-inset rounded"
                      onClick={() => setPreviewImage({ url: detailShot.storyboardImageUrl!, shotNumber: detailShot.shotNumber, label: "分镜图" })} title="点击放大查看">
                      <img src={detailShot.storyboardImageUrl} alt={`分镜#${detailShot.shotNumber}`} className="w-full h-full object-cover pointer-events-none" />
                    </button>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-gray-300"><ImageIcon className="h-6 w-6 mb-1" /><span className="text-xs">分镜图</span></div>
                  )}
                  {genShotImgIds.has(detailShot.id) && <div className="absolute inset-0 bg-black/40 flex items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-white" /><span className="ml-2 text-white text-sm">生成中</span></div>}
                  {detailShot.storyboardImageStatus === "locked" && <div className="absolute top-1 right-1"><Badge className="bg-green-600 text-white text-xs gap-0.5"><Lock className="h-2.5 w-2.5" />锁定</Badge></div>}
                </div>
                <div className="p-1.5 space-y-1 bg-white border-t">
                  {detailShot.storyboardImageStatus !== "locked" && <Button variant="outline" size="sm" className="w-full gap-1 text-xs h-6" disabled={!canGenShotImg(detailShot) || genShotImgIds.has(detailShot.id)} onClick={() => genShotImage(detailShot.id)}>{genShotImgIds.has(detailShot.id) ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImageIcon className="h-3 w-3" />}{detailShot.storyboardImageUrl ? "重新生成" : "生成分镜图"}</Button>}
                  {(detailShot.storyboardImageStatus === "done" || detailShot.storyboardImageStatus === "locked") && <Button variant={detailShot.storyboardImageStatus === "locked" ? "default" : "outline"} size="sm" className="w-full gap-1 text-xs h-6" onClick={() => toggleShotImgLock(detailShot.id, detailShot.storyboardImageStatus)}>{detailShot.storyboardImageStatus === "locked" ? <LockOpen className="h-3 w-3" /> : <Lock className="h-3 w-3" />}{detailShot.storyboardImageStatus === "locked" ? "解锁" : "锁定"}</Button>}
                </div>
              </div>
            </div>

            {/* 基本信息 */}
            <div className="space-y-2 mb-4">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline">{detailShot.camera}</Badge>
                <Badge variant="outline">{detailShot.cameraMovement}</Badge>
              </div>
              {renderEditField(detailShot.id, "camera", detailShot.camera, "镜头")}
              {renderEditField(detailShot.id, "cameraMovement", detailShot.cameraMovement, "运镜")}
              {renderEditField(detailShot.id, "narration", detailShot.narration, "解说")}
            </div>

            {/* 对话 */}
            <div className="space-y-1 mb-4">
              <span className="text-xs text-gray-400">对话:</span>
              {detailShot.dialogues.length === 0 ? <span className="text-xs text-gray-300 ml-2">（无对话）</span> :
                detailShot.dialogues.map((d) => (
                  <div key={d.id} className="flex items-center gap-2 text-sm pl-4">
                    <Badge className="bg-blue-50 text-blue-600 cursor-pointer text-xs">{d.speaker}</Badge>
                    <span className="text-gray-400">:</span>
                    <span className="text-sm">「{d.content}」</span>
                  </div>
                ))}
            </div>

            {/* 关联素材 */}
            <div className="flex gap-4 text-xs flex-wrap mb-4">
              <span className="text-gray-400">角色: {detailShot.characterLinks.map((l) => (
                <button key={l.character.id} className="hover:text-blue-600 hover:underline ml-1" onClick={() => openVersionSelector(detailShot.id, "character", l.character.id, l.character.name)}>
                  {l.character.code}-{l.character.name}{l.character.version > 1 ? `(v${l.character.version})` : ""}
                  {l.character.imageStatus === "locked" ? " [锁定]" : ""}
                </button>
              )) || "—"}</span>
              <span className="text-gray-400">场景: {detailShot.sceneLinks.map((l) => (
                <button key={l.scene.id} className="hover:text-blue-600 hover:underline ml-1" onClick={() => openVersionSelector(detailShot.id, "scene", l.scene.id, l.scene.location)}>
                  {l.scene.code}-{l.scene.location}{l.scene.version > 1 ? `(v${l.scene.version})` : ""}
                  {l.scene.imageStatus === "locked" ? " [锁定]" : ""}
                </button>
              )) || "—"}</span>
            </div>

            {/* 描述 */}
            <div className="text-xs text-gray-500 bg-gray-50 rounded p-2 space-y-1 mb-4">
              <div><strong>角色描述:</strong> {detailShot.characterDesc || "—"}</div>
              <div><strong>场景描述:</strong> {detailShot.sceneDesc || "—"}</div>
            </div>

            {/* 拼接图 */}
            <div className="border rounded-lg overflow-hidden mb-4">
              <div className="text-xs text-gray-400 text-center py-0.5 bg-gray-50 font-medium">拼接图</div>
              <div className="aspect-video bg-gray-100">
                {detailShot.compositeImageUrl ? (
                  <button type="button" className="w-full h-full block cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-inset rounded"
                    onClick={() => setPreviewImage({ url: detailShot.compositeImageUrl!, shotNumber: detailShot.shotNumber, label: "拼接图" })} title="点击放大查看">
                    <img src={detailShot.compositeImageUrl} alt={`拼接#${detailShot.shotNumber}`} className="w-full h-full object-cover pointer-events-none" />
                  </button>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-gray-300"><Combine className="h-5 w-5 mb-1" /><span className="text-xs">未拼接</span></div>
                )}
              </div>
              <div className="p-1.5 bg-white border-t">
                <Button variant="outline" size="sm" className="w-full gap-1 text-xs h-6" disabled={!canComp(detailShot)} onClick={() => openCompDialog(detailShot)}>
                  <Combine className="h-3 w-3" />{detailShot.compositeImageUrl ? "重新拼接" : "选择资源并拼接"}
                </Button>
              </div>
            </div>

            {/* 视频 */}
            <div className="border rounded-lg overflow-hidden">
              <div className="text-xs text-gray-400 text-center py-0.5 bg-gray-50 font-medium">分镜视频</div>
              <div className="aspect-video bg-gray-900">
                {detailShot.videoUrl ? (
                  <video src={detailShot.videoUrl} controls className="w-full h-full" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-gray-500">
                    <Video className="h-5 w-5 mb-1" /><span className="text-xs">未生成</span>
                  </div>
                )}
                {genVideoIds.has(detailShot.id) && <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center" style={{ top: "20px" }}><Loader2 className="h-6 w-6 animate-spin text-white" /><span className="text-white text-sm mt-1">视频生成中...</span></div>}
                {detailShot.videoStatus === "locked" && <div className="absolute top-6 right-1"><Badge className="bg-green-600 text-white text-xs gap-0.5"><Lock className="h-2.5 w-2.5" />锁定</Badge></div>}
              </div>
              <div className="p-1.5 space-y-1 bg-white border-t">
                {detailShot.videoStatus !== "locked" && (
                  <Button variant="outline" size="sm" className="w-full gap-1 text-xs h-6" disabled={!canGenVideo(detailShot) || genVideoIds.has(detailShot.id)} onClick={() => genVideo(detailShot.id)}>
                    {genVideoIds.has(detailShot.id) ? <Loader2 className="h-3 w-3 animate-spin" /> : <Video className="h-3 w-3" />}
                    {detailShot.videoUrl ? "重新生成" : "生成视频"}
                  </Button>
                )}
                {(detailShot.videoStatus === "done" || detailShot.videoStatus === "locked") && (
                  <Button variant={detailShot.videoStatus === "locked" ? "default" : "outline"} size="sm" className="w-full gap-1 text-xs h-6" onClick={() => toggleVideoLock(detailShot.id, detailShot.videoStatus)}>
                    {detailShot.videoStatus === "locked" ? <LockOpen className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                    {detailShot.videoStatus === "locked" ? "解锁" : "锁定"}
                  </Button>
                )}
              </div>
            </div>

            {/* 锁定全部按钮 */}
            <div className="mt-4 flex justify-end">
              <Button onClick={() => {
                toggleShotImgLock(detailShot.id, detailShot.storyboardImageStatus);
                if (detailShot.compositeImageStatus === "done") {
                  toggleVideoLock(detailShot.id, detailShot.videoStatus);
                }
                fetchShots();
              }}>
                <Lock className="h-4 w-4 mr-2" />
                锁定全部
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 详情面板遮罩 */}
      {detailShot && (
        <div className="fixed inset-0 bg-black/20 z-40" onClick={() => setDetailShot(null)} />
      )}

      {/* ════ 所有弹窗（保持不变） ════ */}
      {/* 拼接资源选择弹窗 */}
      <Dialog open={!!compTargetShot} onOpenChange={(o) => { if (!o) setCompTargetShot(null); }}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>拼接图资源选择 — 分镜#{compTargetShot?.shotNumber}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">请选择需要拼接的图片资源：</p>
            {(["character", "scene", "prop", "storyboard"] as const).map((type) => {
              const items = compOptions.filter((o) => o.type === type);
              if (items.length === 0) return null;
              const label = { character: "角色图", scene: "场景图", prop: "道具图", storyboard: "分镜图（必选）" }[type];
              return (
                <div key={type} className="space-y-2">
                  <h4 className="text-sm font-medium">{label}</h4>
                  <div className="flex gap-3 flex-wrap">
                    {items.map((item) => {
                      const k = `${item.type}:${item.id}`; const sel = compSelected.has(k);
                      return (
                        <div key={k} className={`border rounded-lg p-2 w-28 text-center space-y-1 ${!item.locked ? "opacity-40" : sel ? "ring-2 ring-blue-400" : ""}`}>
                          <div className="w-full aspect-square bg-gray-100 rounded overflow-hidden">
                            {item.imageUrl ? <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-gray-300 text-xs">无图</div>}
                          </div>
                          <p className="text-xs font-medium truncate">{item.code}</p>
                          <p className="text-xs text-gray-500 truncate">{item.name}</p>
                          {item.locked ? <Checkbox checked={sel} disabled={item.required} onCheckedChange={(c) => { if (item.required) return; const n = new Set(compSelected); c ? n.add(k) : n.delete(k); setCompSelected(n); }} /> : <span className="text-xs text-orange-500">请先锁定</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            <p className="text-sm text-muted-foreground">已选择 {compSelected.size} 张图片</p>
            {compSelected.size >= 2 && <div className="text-xs text-gray-500 bg-gray-50 rounded p-2">布局：{compSelected.size === 2 ? "1行2列" : compSelected.size === 3 ? "第1行2张+第2行1张居中" : compSelected.size === 4 ? "2行2列" : compSelected.size === 5 ? "第1行3张+第2行2张" : `每行3张，共${Math.ceil(compSelected.size / 3)}行`}</div>}
            {compError && <div className="text-sm text-red-600 bg-red-50 rounded p-2">{compError}</div>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCompTargetShot(null)} disabled={compositing}>取消</Button>
            <Button onClick={doComp} disabled={compositing || compSelected.size < 2}>{compositing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Combine className="h-4 w-4 mr-2" />}{compositing ? "拼接中..." : "确认拼接"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 批量分镜图弹窗 */}
      <Dialog open={showBatchShotImgDialog} onOpenChange={setShowBatchShotImgDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>批量生成分镜图</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="border rounded-md overflow-hidden max-h-60 overflow-y-auto"><table className="w-full text-sm"><thead className="bg-gray-50 border-b sticky top-0"><tr><th className="px-3 py-2 w-8"></th><th className="text-left px-3 py-2">分镜#</th><th className="text-left px-3 py-2">素材</th><th className="text-left px-3 py-2">状态</th></tr></thead><tbody>
              {shots.map((s) => { const r = canGenShotImg(s); const lk = s.storyboardImageStatus === "locked"; const d = !r || lk;
                return <tr key={s.id} className={`border-b ${d ? "opacity-40" : ""}`}><td className="px-3 py-2"><Checkbox disabled={d} checked={batchShotImgSel.has(s.id)} onCheckedChange={(c) => { const n = new Set(batchShotImgSel); c ? n.add(s.id) : n.delete(s.id); setBatchShotImgSel(n); }} /></td><td className="px-3 py-2 font-mono">#{s.shotNumber}</td><td className="px-3 py-2">{r ? <Badge className="bg-green-100 text-green-700 text-xs">就绪</Badge> : <Badge variant="outline" className="text-xs text-orange-500">未就绪</Badge>}</td><td className="px-3 py-2"><Badge variant="secondary" className="text-xs">{lk ? "已锁定" : s.storyboardImageStatus === "done" ? "已生成" : "未生成"}</Badge></td></tr>; })}
            </tbody></table></div>
            {batchShotImgRunning && <div className="space-y-2"><div className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /><span className="text-sm">{batchShotImgProg.cur} ({batchShotImgProg.done}/{batchShotImgProg.total})</span></div><div className="w-full bg-gray-200 rounded-full h-2"><div className="bg-blue-500 h-2 rounded-full transition-all" style={{ width: `${batchShotImgProg.total > 0 ? (batchShotImgProg.done / batchShotImgProg.total) * 100 : 0}%` }} /></div></div>}
            {!batchShotImgRunning && <p className="text-sm text-muted-foreground">选中 {batchShotImgSel.size} 个</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBatchShotImgDialog(false)} disabled={batchShotImgRunning}>取消</Button>
            <Button onClick={runBatchShotImg} disabled={batchShotImgRunning || batchShotImgSel.size === 0}>{batchShotImgRunning ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />{batchShotImgProg.done}/{batchShotImgProg.total}</> : "开始批量生成"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 批量锁定分镜图弹窗 */}
      <Dialog open={showBatchLockDialog} onOpenChange={setShowBatchLockDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>批量锁定分镜图</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">选择要锁定的分镜图。锁定后可进行拼接操作。</p>
            <div className="border rounded-md overflow-hidden max-h-60 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b sticky top-0">
                  <tr>
                    <th className="px-3 py-2 w-8"></th>
                    <th className="text-left px-3 py-2">分镜#</th>
                    <th className="text-left px-3 py-2">分镜图</th>
                    <th className="text-left px-3 py-2">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {shots.map((s) => {
                    const hasImg = !!s.storyboardImageUrl;
                    const isLocked = s.storyboardImageStatus === "locked";
                    const disabled = !hasImg || isLocked;
                    return (
                      <tr key={s.id} className={`border-b ${disabled ? "opacity-40" : ""}`}>
                        <td className="px-3 py-2">
                          <Checkbox disabled={disabled} checked={batchLockSel.has(s.id)} onCheckedChange={(c) => { const n = new Set(batchLockSel); c ? n.add(s.id) : n.delete(s.id); setBatchLockSel(n); }} />
                        </td>
                        <td className="px-3 py-2 font-mono">#{s.shotNumber}</td>
                        <td className="px-3 py-2">
                          {hasImg ? <div className="w-12 h-8 bg-gray-100 rounded overflow-hidden"><img src={s.storyboardImageUrl!} alt={`分镜#${s.shotNumber}`} className="w-full h-full object-cover" /></div> : <span className="text-xs text-gray-400">无图</span>}
                        </td>
                        <td className="px-3 py-2">
                          {isLocked ? <Badge className="bg-green-100 text-green-700 text-xs">已锁定</Badge> : <Badge variant="secondary" className="text-xs">{s.storyboardImageStatus === "done" ? "已生成" : "未生成"}</Badge>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-muted-foreground">选中 {batchLockSel.size} 个分镜图</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBatchLockDialog(false)} disabled={batchLockRunning}>取消</Button>
            <Button onClick={runBatchLock} disabled={batchLockRunning || batchLockSel.size === 0}>{batchLockRunning ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />锁定中...</> : <><Lock className="h-4 w-4 mr-2" />确认锁定</>}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 批量解锁分镜图弹窗 */}
      <Dialog open={showBatchUnlockDialog} onOpenChange={setShowBatchUnlockDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>批量解锁分镜图</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">选择要解锁的分镜图。解锁后可重新生成。</p>
            <div className="border rounded-md overflow-hidden max-h-60 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b sticky top-0">
                  <tr>
                    <th className="px-3 py-2 w-8"></th>
                    <th className="text-left px-3 py-2">分镜#</th>
                    <th className="text-left px-3 py-2">分镜图</th>
                    <th className="text-left px-3 py-2">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {shots.map((s) => {
                    const isLocked = s.storyboardImageStatus === "locked";
                    return (
                      <tr key={s.id} className="border-b">
                        <td className="px-3 py-2">
                          <Checkbox checked={batchLockSel.has(s.id)} onCheckedChange={(c) => { const n = new Set(batchLockSel); c ? n.add(s.id) : n.delete(s.id); setBatchLockSel(n); }} />
                        </td>
                        <td className="px-3 py-2 font-mono">#{s.shotNumber}</td>
                        <td className="px-3 py-2">
                          {s.storyboardImageUrl ? <div className="w-12 h-8 bg-gray-100 rounded overflow-hidden"><img src={s.storyboardImageUrl!} alt={`分镜#${s.shotNumber}`} className="w-full h-full object-cover" /></div> : <span className="text-xs text-gray-400">无图</span>}
                        </td>
                        <td className="px-3 py-2">
                          {isLocked ? <Badge className="bg-green-100 text-green-700 text-xs">已锁定</Badge> : <Badge variant="secondary" className="text-xs">{s.storyboardImageStatus === "done" ? "已生成" : "未生成"}</Badge>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-muted-foreground">选中 {batchLockSel.size} 个分镜图</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBatchUnlockDialog(false)} disabled={batchLockRunning}>取消</Button>
            <Button onClick={runBatchUnlock} disabled={batchLockRunning || batchLockSel.size === 0}>{batchLockRunning ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />解锁中...</> : <><LockOpen className="h-4 w-4 mr-2" />确认解锁</>}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 批量拼接弹窗 */}
      <Dialog open={showBatchCompDialog} onOpenChange={setShowBatchCompDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>批量拼接</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">批量拼接将使用每个分镜的全部已锁定资源。</p>
            <div className="border rounded-md overflow-hidden max-h-60 overflow-y-auto"><table className="w-full text-sm"><thead className="bg-gray-50 border-b sticky top-0"><tr><th className="px-3 py-2 w-8"></th><th className="text-left px-3 py-2">分镜#</th><th className="text-left px-3 py-2">分镜图</th><th className="text-left px-3 py-2">拼接</th><th className="text-left px-3 py-2">资源</th></tr></thead><tbody>
              {shots.map((s) => { const cp = canComp(s); const dn = s.compositeImageStatus === "done"; const d = !cp || dn; const cnt = s.characterLinks.filter((l) => l.character.imageStatus === "locked").length + s.sceneLinks.filter((l) => l.scene.imageStatus === "locked").length + s.propLinks.filter((l) => l.prop.imageStatus === "locked").length + 1;
                return <tr key={s.id} className={`border-b ${d ? "opacity-40" : ""}`}><td className="px-3 py-2"><Checkbox disabled={d} checked={batchCompSel.has(s.id)} onCheckedChange={(c) => { const n = new Set(batchCompSel); c ? n.add(s.id) : n.delete(s.id); setBatchCompSel(n); }} /></td><td className="px-3 py-2 font-mono">#{s.shotNumber}</td><td className="px-3 py-2">{cp ? <Badge className="bg-green-100 text-green-700 text-xs">锁定</Badge> : <Badge variant="outline" className="text-xs text-orange-500">未锁</Badge>}</td><td className="px-3 py-2"><Badge variant="secondary" className="text-xs">{dn ? "完成" : "未拼"}</Badge></td><td className="px-3 py-2 text-xs">{cp ? `${cnt}张` : "—"}</td></tr>; })}
            </tbody></table></div>
            {batchCompRunning && <div className="space-y-2"><div className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /><span className="text-sm">{batchCompProg.cur} ({batchCompProg.done}/{batchCompProg.total})</span></div><div className="w-full bg-gray-200 rounded-full h-2"><div className="bg-blue-500 h-2 rounded-full transition-all" style={{ width: `${batchCompProg.total > 0 ? (batchCompProg.done / batchCompProg.total) * 100 : 0}%` }} /></div></div>}
            {!batchCompRunning && <p className="text-sm text-muted-foreground">选中 {batchCompSel.size} 个</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBatchCompDialog(false)} disabled={batchCompRunning}>取消</Button>
            <Button onClick={runBatchComp} disabled={batchCompRunning || batchCompSel.size === 0}>{batchCompRunning ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />{batchCompProg.done}/{batchCompProg.total}</> : <><Combine className="h-4 w-4 mr-2" />开始批量拼接</>}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 批量生成视频弹窗 */}
      <Dialog open={showBatchVideoDialog} onOpenChange={setShowBatchVideoDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>批量生成视频</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">每个视频生成需要数分钟，批量操作将依次执行。</p>
            <div className="border rounded-md overflow-hidden max-h-60 overflow-y-auto"><table className="w-full text-sm"><thead className="bg-gray-50 border-b sticky top-0"><tr><th className="px-3 py-2 w-8"></th><th className="text-left px-3 py-2">分镜#</th><th className="text-left px-3 py-2">拼接图</th><th className="text-left px-3 py-2">视频</th></tr></thead><tbody>
              {shots.map((s) => { const cv = canGenVideo(s); const lk = s.videoStatus === "locked"; const d = !cv || lk;
                return <tr key={s.id} className={`border-b ${d ? "opacity-40" : ""}`}><td className="px-3 py-2"><Checkbox disabled={d} checked={batchVideoSel.has(s.id)} onCheckedChange={(c) => { const n = new Set(batchVideoSel); c ? n.add(s.id) : n.delete(s.id); setBatchVideoSel(n); }} /></td><td className="px-3 py-2 font-mono">#{s.shotNumber}</td><td className="px-3 py-2">{cv ? <Badge className="bg-green-100 text-green-700 text-xs">完成</Badge> : <Badge variant="outline" className="text-xs text-orange-500">未完成</Badge>}</td><td className="px-3 py-2"><Badge variant="secondary" className="text-xs">{lk ? "锁定" : s.videoStatus === "done" ? "已生成" : s.videoStatus === "failed" ? "失败" : "未生成"}</Badge></td></tr>; })}
            </tbody></table></div>
            {batchVideoRunning && <div className="space-y-2"><div className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /><span className="text-sm">正在生成 {batchVideoProg.cur}... ({batchVideoProg.done}/{batchVideoProg.total})</span></div><div className="w-full bg-gray-200 rounded-full h-2"><div className="bg-blue-500 h-2 rounded-full transition-all" style={{ width: `${batchVideoProg.total > 0 ? (batchVideoProg.done / batchVideoProg.total) * 100 : 0}%` }} /></div><p className="text-xs text-muted-foreground">每个视频需要数分钟，请耐心等待</p></div>}
            {!batchVideoRunning && <p className="text-sm text-muted-foreground">选中 {batchVideoSel.size} 个分镜</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBatchVideoDialog(false)} disabled={batchVideoRunning}>取消</Button>
            <Button onClick={runBatchVideo} disabled={batchVideoRunning || batchVideoSel.size === 0}>{batchVideoRunning ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />{batchVideoProg.done}/{batchVideoProg.total}</> : <><Video className="h-4 w-4 mr-2" />开始批量生成</>}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 视频生成预览弹窗 */}
      <Dialog open={showVideoPreviewDialog} onOpenChange={(open) => { if (!open) { setShowVideoPreviewDialog(false); setPreviewVideoShotId(null); } }}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>视频生成预览 - 确认参数</DialogTitle>
          </DialogHeader>
          {videoPreviewData && (
            <div className="space-y-4">
              <p className="text-sm text-gray-500">请确认以下参数无误后，点击"确认生成"开始生成视频：</p>
              <div className="border rounded-md overflow-hidden">
                <table className="w-full text-sm">
                  <tbody>
                    {([
                      ["分镜编号", String(videoPreviewData.shotNumber)],
                      ["服务商", String(videoPreviewData.provider)],
                      ["模型", String(videoPreviewData.model)],
                      ["视频时长", videoPreviewData.duration ? `${videoPreviewData.duration}秒` : "未指定"],
                      ["分辨率", String(videoPreviewData.resolution) || "未指定"],
                      ["画面比例", String(videoPreviewData.aspectRatio)],
                    ] as [string, string][]).map(([label, value], idx) => (
                      <tr key={label} className={idx % 2 === 0 ? "bg-gray-50" : ""}>
                        <td className="px-3 py-2 font-medium text-gray-600 w-36 border-r">{label}</td>
                        <td className="px-3 py-2">{value || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {videoPreviewData.variables && (
                <div>
                  <h4 className="text-sm font-medium mb-2">模板变量</h4>
                  <div className="border rounded-md overflow-hidden">
                    <table className="w-full text-sm">
                      <tbody>
                        {Object.entries(videoPreviewData.variables as Record<string, string>).map(([k, v], idx) => (
                          <tr key={k} className={idx % 2 === 0 ? "bg-gray-50" : ""}>
                            <td className="px-3 py-1.5 font-mono text-xs text-blue-600 w-40 border-r">{`{{${k}}}`}</td>
                            <td className="px-3 py-1.5 text-xs break-all whitespace-pre-wrap">{v || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              <div>
                <h4 className="text-sm font-medium mb-2">最终提示词</h4>
                <pre className="text-xs font-mono bg-gray-50 p-4 rounded border overflow-auto whitespace-pre-wrap max-h-40">{String(videoPreviewData.finalPrompt || "—")}</pre>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowVideoPreviewDialog(false); setPreviewVideoShotId(null); }}>取消</Button>
            <Button onClick={confirmGenVideo} disabled={genVideoIds.has(previewVideoShotId || "")}>
              {genVideoIds.has(previewVideoShotId || "") ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />生成中...</> : null}
              确认生成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 请求详情弹窗 */}
      <Dialog open={showDetailDialog} onOpenChange={setShowDetailDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>请求参数详情</DialogTitle></DialogHeader>
          <pre className="text-xs font-mono bg-gray-50 p-4 rounded overflow-auto whitespace-pre-wrap">{JSON.stringify(detailInfo, null, 2)}</pre>
        </DialogContent>
      </Dialog>

      {/* 视频提交参数弹窗 */}
      <Dialog open={showVideoParamsDialog} onOpenChange={setShowVideoParamsDialog}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>视频生成提交参数</DialogTitle></DialogHeader>
          {viewingVideoParams && (
            <div className="space-y-4">
              <div className="border rounded-md overflow-hidden">
                <table className="w-full text-sm">
                  <tbody>
                    {[
                      ["服务商", viewingVideoParams.provider],
                      ["模型", viewingVideoParams.model],
                      ["视频时长", viewingVideoParams.duration ? `${viewingVideoParams.duration}秒` : "未指定"],
                      ["分辨率", viewingVideoParams.resolution || "未指定"],
                    ].map(([label, value], idx) => (
                      <tr key={idx} className={idx % 2 === 0 ? "bg-gray-50" : ""}>
                        <td className="px-3 py-2 font-medium text-gray-600 w-48 border-r">{String(label)}</td>
                        <td className="px-3 py-2 break-all">{String(value ?? "—")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h4 className="text-sm font-medium mb-2">最终提示词</h4>
                <pre className="text-xs font-mono bg-gray-50 p-4 rounded border overflow-auto whitespace-pre-wrap max-h-60">{String(viewingVideoParams.finalPrompt || "—")}</pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 分镜图/拼接图放大预览 */}
      <Dialog open={!!previewImage} onOpenChange={(open) => !open && setPreviewImage(null)}>
        <DialogContent className="max-w-[98vw] max-h-[98vh] w-full h-full flex flex-col items-center justify-center gap-1 p-2 pt-10 pb-2 bg-black/90 border-gray-700 overflow-visible">
          <DialogHeader className="sr-only">
            <DialogTitle>{previewImage?.label} #{previewImage?.shotNumber}</DialogTitle>
          </DialogHeader>
          {previewImage && (
            <div className="flex items-center justify-center min-w-0 min-h-0 flex-1 overflow-hidden">
              <img src={previewImage.url} alt={`${previewImage.label}#${previewImage.shotNumber}`}
                className="max-w-[94vw] max-h-[85vh] w-auto h-auto object-contain" />
            </div>
          )}
          <p className="text-center text-white/80 text-xs shrink-0">{previewImage?.label} #{previewImage?.shotNumber}</p>
        </DialogContent>
      </Dialog>

      {/* 分镜图生成预览弹窗 */}
      <Dialog open={showShotImgPreviewDialog} onOpenChange={(open) => { if (!open) { setShowShotImgPreviewDialog(false); setPreviewShotId(null); } }}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>分镜图生成预览 - 确认参数</DialogTitle>
          </DialogHeader>
          {shotImgPreviewData && (
            <div className="space-y-4">
              <p className="text-sm text-gray-500">请确认以下参数无误后，点击"确认生成"开始生成分镜图：</p>
              <div className="border rounded-md overflow-hidden">
                <table className="w-full text-sm">
                  <tbody>
                    {([
                      ["分镜编号", String(shotImgPreviewData.shotNumber)],
                      ["镜头类型", String(shotImgPreviewData.camera)],
                      ["运镜方式", String(shotImgPreviewData.cameraMovement)],
                    ] as [string, string][]).map(([label, value], idx) => (
                      <tr key={label} className={idx % 2 === 0 ? "bg-gray-50" : ""}>
                        <td className="px-3 py-2 font-medium text-gray-600 w-40 border-r">{label}</td>
                        <td className="px-3 py-2">{value || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h4 className="text-sm font-medium mb-2">最终提示词</h4>
                <pre className="text-xs font-mono bg-gray-50 p-4 rounded border overflow-auto whitespace-pre-wrap max-h-40">{String(shotImgPreviewData.finalPrompt || "—")}</pre>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowShotImgPreviewDialog(false); setPreviewShotId(null); }}>取消</Button>
            <Button onClick={confirmGenShotImage} disabled={genShotImgIds.has(previewShotId || "")}>
              {genShotImgIds.has(previewShotId || "") ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />生成中...</> : null}
              确认生成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 素材版本选择弹窗 */}
      <Dialog open={showVersionSelector} onOpenChange={setShowVersionSelector}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>选择版本 - {versionSelectorData?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {loadingVersions ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
                <span className="ml-2 text-gray-500">加载中...</span>
              </div>
            ) : versionSelectorData && versionSelectorData.versions.length > 1 ? (
              <>
                <p className="text-sm text-gray-500">当前角色有多个版本，请选择要使用的版本：</p>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {versionSelectorData.versions.map((v) => (
                    <div
                      key={v.id}
                      className={`border rounded-lg p-3 cursor-pointer hover:bg-gray-50 ${v.id === versionSelectorData.currentId ? "ring-2 ring-blue-400 bg-blue-50" : ""}`}
                      onClick={() => changeVersion(v.id)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge variant={v.id === versionSelectorData.currentId ? "default" : "outline"} className="font-mono">
                            {v.code} v{v.version}
                          </Badge>
                          {v.id === versionSelectorData.currentId && (
                            <Badge className="bg-green-100 text-green-700 text-xs">当前</Badge>
                          )}
                        </div>
                        <ArrowRight className="h-4 w-4 text-gray-400" />
                      </div>
                      <p className="text-xs text-gray-500 mt-1 truncate">{v.description}</p>
                    </div>
                  ))}
                </div>
              </>
            ) : versionSelectorData && versionSelectorData.versions.length === 1 ? (
              <p className="text-center text-gray-400 py-4">该素材只有一个版本</p>
            ) : (
              <p className="text-center text-gray-400 py-4">暂无版本数据</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowVersionSelector(false)}>取消</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
