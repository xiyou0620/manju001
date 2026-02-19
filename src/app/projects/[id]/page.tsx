"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Pencil, Loader2, BookOpen, Film, Palette, AlertCircle, ArrowLeft } from "lucide-react";
import { ScriptParseTab } from "@/components/workspace/ScriptParseTab";
import { ShotManageTab } from "@/components/workspace/ShotManageTab";
import { AssetLibraryTab } from "@/components/workspace/AssetLibraryTab";

interface Chapter {
  id: string;
  title: string;
  aspectRatio: string;
  storyText: string;
  aiRawResponse: string | null;
  aiModel: string | null;
  sortOrder: number;
  _count?: { shots: number };
}

interface Project {
  id: string;
  name: string;
  chapters: Chapter[];
}

export default function WorkspacePage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  const [project, setProject] = useState<Project | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"script" | "shots" | "assets">("script");
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Chapter form
  const [showCreateChapter, setShowCreateChapter] = useState(false);
  const [showEditChapter, setShowEditChapter] = useState(false);
  const [editingChapter, setEditingChapter] = useState<Chapter | null>(null);
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterAspect, setChapterAspect] = useState("16:9");
  const [savingChapter, setSavingChapter] = useState(false);

  const fetchProject = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${projectId}`);
      const data = await res.json();
      if (!res.ok || data.error) {
        if (res.status === 404) {
          setNotFound(true);
          return;
        }
        throw new Error(data.error || "加载项目失败");
      }
      setProject(data);
      setChapters(data.chapters || []);
      // Auto-select first chapter
      if (!activeChapterId && data.chapters?.length > 0) {
        setActiveChapterId(data.chapters[0].id);
      }
    } catch (err) {
      console.error("加载项目失败:", err);
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [projectId, activeChapterId]);

  const fetchChapters = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${projectId}/chapters`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setChapters(data);
      }
    } catch (err) {
      console.error("刷新章节失败:", err);
    }
  }, [projectId]);

  useEffect(() => { fetchProject(); }, [fetchProject]);

  const createChapter = async () => {
    if (!chapterTitle.trim()) return;
    setSavingChapter(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/chapters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: chapterTitle, aspectRatio: chapterAspect }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setShowCreateChapter(false);
      setChapterTitle("");
      await fetchChapters();
      setActiveChapterId(data.chapter.id);
    } catch (err) {
      alert(`创建章节失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSavingChapter(false);
    }
  };

  const deleteChapter = async (chId: string) => {
    if (!confirm("确定删除该章节？所有分镜和关联数据都将被删除。")) return;
    try {
      await fetch(`/api/projects/${projectId}/chapters/${chId}`, { method: "DELETE" });
      await fetchChapters();
      if (activeChapterId === chId) {
        setActiveChapterId(chapters.find((c) => c.id !== chId)?.id || null);
      }
    } catch (err) {
      alert(`删除失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const openEditChapter = (ch: Chapter) => {
    setEditingChapter(ch);
    setChapterTitle(ch.title);
    setChapterAspect(ch.aspectRatio);
    setShowEditChapter(true);
  };

  const saveEditChapter = async () => {
    if (!editingChapter || !chapterTitle.trim()) return;
    setSavingChapter(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/chapters/${editingChapter.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: chapterTitle, aspectRatio: chapterAspect }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setShowEditChapter(false);
      setEditingChapter(null);
      await fetchChapters();
    } catch (err) {
      alert(`保存失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSavingChapter(false);
    }
  };

  const activeChapter = chapters.find((c) => c.id === activeChapterId) || null;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
        <span className="ml-2 text-gray-500">加载工作台...</span>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <AlertCircle className="h-16 w-16 text-gray-300" />
        <h2 className="text-xl font-semibold text-gray-600">项目不存在</h2>
        <p className="text-gray-400 text-sm">该项目可能已被删除，或链接无效。</p>
        <Button variant="outline" className="gap-2 mt-2" onClick={() => router.push("/projects")}>
          <ArrowLeft className="h-4 w-4" />
          返回项目列表
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-56px)]">
      {/* Left sidebar: chapters */}
      <div className="w-56 border-r bg-gray-50 flex flex-col">
        <div className="p-3 border-b">
          <h2 className="font-semibold text-sm truncate">{project?.name || "加载中..."}</h2>
        </div>
        <div className="flex-1 overflow-y-auto">
          {chapters.map((ch) => (
            <div key={ch.id}
              className={`flex items-center justify-between px-3 py-2 text-sm cursor-pointer hover:bg-gray-100 group ${ch.id === activeChapterId ? "bg-blue-50 border-r-2 border-blue-500" : ""}`}
              onClick={() => setActiveChapterId(ch.id)}>
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate">{ch.title}</span>
                <Badge variant="outline" className="text-xs shrink-0">{ch.aspectRatio}</Badge>
              </div>
              <div className="flex gap-0.5 opacity-0 group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
                <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => openEditChapter(ch)}>
                  <Pencil className="h-3 w-3 text-gray-400" />
                </Button>
                <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => deleteChapter(ch.id)}>
                  <Trash2 className="h-3 w-3 text-red-400" />
                </Button>
              </div>
            </div>
          ))}
        </div>
        <div className="p-2 border-t">
          <Button variant="outline" size="sm" className="w-full gap-1 text-xs" onClick={() => setShowCreateChapter(true)}>
            <Plus className="h-3 w-3" />
            新建章节
          </Button>
        </div>
      </div>

      {/* Main area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {!activeChapter ? (
          <div className="flex-1 flex items-center justify-center text-gray-400">
            {chapters.length === 0 ? "请先创建章节" : "请选择一个章节"}
          </div>
        ) : (
          <>
            {/* Tab bar */}
            <div className="border-b px-4 flex gap-0">
              <Button variant="ghost"
                className={`rounded-none border-b-2 px-4 gap-2 ${activeTab === "script" ? "border-blue-500 text-blue-600" : "border-transparent"}`}
                onClick={() => setActiveTab("script")}>
                <BookOpen className="h-4 w-4" /> 文案与解析
              </Button>
              <Button variant="ghost"
                className={`rounded-none border-b-2 px-4 gap-2 ${activeTab === "shots" ? "border-blue-500 text-blue-600" : "border-transparent"}`}
                onClick={() => setActiveTab("shots")}>
                <Film className="h-4 w-4" /> 分镜管理
              </Button>
              <Button variant="ghost"
                className={`rounded-none border-b-2 px-4 gap-2 ${activeTab === "assets" ? "border-blue-500 text-blue-600" : "border-transparent"}`}
                onClick={() => setActiveTab("assets")}>
                <Palette className="h-4 w-4" /> 素材库
              </Button>
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto">
              {activeTab === "script" && (
                <ScriptParseTab
                  projectId={projectId}
                  chapter={activeChapter}
                  onShotsCreated={() => {
                    setActiveTab("shots");
                    fetchChapters();
                  }}
                />
              )}
              {activeTab === "shots" && (
                <ShotManageTab
                  projectId={projectId}
                  chapterId={activeChapter.id}
                />
              )}
              {activeTab === "assets" && (
                <AssetLibraryTab
                  projectId={projectId}
                  chapterId={activeChapter.id}
                />
              )}
            </div>
          </>
        )}
      </div>

      {/* Create chapter dialog */}
      <Dialog open={showCreateChapter} onOpenChange={setShowCreateChapter}>
        <DialogContent>
          <DialogHeader><DialogTitle>新建章节</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>章节标题 *</Label>
              <Input value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)} placeholder="如：第一章 古城夜影" />
            </div>
            <div className="space-y-2">
              <Label>画面尺寸</Label>
              <Select value={chapterAspect} onValueChange={setChapterAspect}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="16:9">16:9 横屏</SelectItem>
                  <SelectItem value="9:16">9:16 竖屏</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateChapter(false)}>取消</Button>
            <Button onClick={createChapter} disabled={savingChapter || !chapterTitle.trim()}>
              {savingChapter ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              创建
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit chapter dialog */}
      <Dialog open={showEditChapter} onOpenChange={setShowEditChapter}>
        <DialogContent>
          <DialogHeader><DialogTitle>编辑章节</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>章节标题 *</Label>
              <Input value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)} placeholder="如：第一章 古城夜影" />
            </div>
            <div className="space-y-2">
              <Label>画面尺寸</Label>
              <Select value={chapterAspect} onValueChange={setChapterAspect}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="16:9">16:9 横屏</SelectItem>
                  <SelectItem value="9:16">9:16 竖屏</SelectItem>
                </SelectContent>
              </Select>
              {editingChapter && editingChapter.aspectRatio !== chapterAspect && (
                <p className="text-xs text-orange-500 mt-1">
                  ⚠️ 注意：修改画面尺寸后，已生成的图片/视频将不再匹配新尺寸，建议重新生成
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditChapter(false)}>取消</Button>
            <Button onClick={saveEditChapter} disabled={savingChapter || !chapterTitle.trim()}>
              {savingChapter ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
