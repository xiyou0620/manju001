"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Users, MapPin, Wrench, ImageIcon, Lock, RotateCcw, Eye, Layers, AlertCircle, AlertTriangle, ArrowRight, Trash2, Plus, Check } from "lucide-react";

interface ChapterLink {
  chapter: { id: string; title: string };
}

interface Asset {
  id: string;
  code: string;
  name?: string;
  location?: string;
  description?: string;
  appearance?: string;
  costume?: string;
  hairStyle?: string;
  personality?: string;
  version?: number;
  imageUrl?: string | null;
  imageStatus: string;
  chapterLinks: ChapterLink[];
}

interface Props {
  projectId: string;
  chapterId: string;
}

// 重复素材的数据结构
interface DuplicateGroup<T> {
  name: string;
  items: T[];
}

interface DuplicateData {
  characters: DuplicateGroup<Asset>[];
  scenes: DuplicateGroup<Asset>[];
  props: DuplicateGroup<Asset>[];
}

export function AssetLibraryTab({ projectId, chapterId }: Props) {
  const [characters, setCharacters] = useState<Asset[]>([]);
  const [scenes, setScenes] = useState<Asset[]>([]);
  const [props, setProps] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"characters" | "scenes" | "props">("characters");
  const [viewMode, setViewMode] = useState<"chapter" | "total">("chapter");

  // 重复素材检测
  const [duplicates, setDuplicates] = useState<DuplicateData>({ characters: [], scenes: [], props: [] });
  const [showDuplicateDialog, setShowDuplicateDialog] = useState(false);
  const [duplicateType, setDuplicateType] = useState<"character" | "scene" | "prop">("character");
  const [selectedDuplicateGroup, setSelectedDuplicateGroup] = useState<DuplicateGroup<Asset> | null>(null);
  const [selectedToDelete, setSelectedToDelete] = useState<Set<string>>(new Set());
  const [merging, setMerging] = useState(false);

  // Generation state
  const [generatingIds, setGeneratingIds] = useState<Set<string>>(new Set());
  const [genErrors, setGenErrors] = useState<Record<string, string>>({});
  
  // Batch dialog
  const [showBatchDialog, setShowBatchDialog] = useState(false);
  const [batchType, setBatchType] = useState<"character" | "scene" | "prop">("character");
  const [batchSelected, setBatchSelected] = useState<Set<string>>(new Set());
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0, current: "" });

  // Detail dialog
  const [showDetailDialog, setShowDetailDialog] = useState(false);
  const [detailRequestInfo, setDetailRequestInfo] = useState<Record<string, unknown> | null>(null);

  // 从总素材库选择弹窗
  const [showSelectFromTotalDialog, setShowSelectFromTotalDialog] = useState(false);
  const [selectType, setSelectType] = useState<"character" | "scene" | "prop">("character");
  const [selectFromTotalLoading, setSelectFromTotalLoading] = useState(false);
  const [totalAssets, setTotalAssets] = useState<{ characters: Asset[]; scenes: Asset[]; props: Asset[] }>({ characters: [], scenes: [], props: [] });
  const [selectedFromTotal, setSelectedFromTotal] = useState<Set<string>>(new Set());

  // 手动新增弹窗
  const [showAddNewDialog, setShowAddNewDialog] = useState(false);
  const [addNewType, setAddNewType] = useState<"character" | "scene" | "prop">("character");
  const [addNewSaving, setAddNewSaving] = useState(false);
  const [newAssetData, setNewAssetData] = useState({
    name: "",
    appearance: "",
    costume: "",
    hairStyle: "",
    personality: "",
    location: "",
    description: "",
  });

  const fetchAssets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/assets`);
      const data = await res.json();
      setCharacters(data.characters || []);
      setScenes(data.scenes || []);
      setProps(data.props || []);
    } catch (err) {
      console.error("加载素材库失败:", err);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  // 获取重复素材
  const fetchDuplicates = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${projectId}/assets/duplicates`);
      const data = await res.json();
      setDuplicates({
        characters: data.characters || [],
        scenes: data.scenes || [],
        props: data.props || [],
      });
    } catch (err) {
      console.error("获取重复素材失败:", err);
    }
  }, [projectId]);

  useEffect(() => { fetchAssets(); }, [fetchAssets]);
  useEffect(() => { fetchDuplicates(); }, [fetchDuplicates]);

  const filterByChapter = (assets: Asset[]) => {
    if (viewMode === "total") return assets;
    return assets.filter((a) => a.chapterLinks.some((l) => l.chapter.id === chapterId));
  };

  // Generate single image
  const generateImage = async (targetType: string, targetId: string) => {
    setGeneratingIds((prev) => new Set(prev).add(targetId));
    setGenErrors((prev) => { const n = { ...prev }; delete n[targetId]; return n; });

    try {
      const res = await fetch("/api/generate/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType, targetId, chapterId }),
      });
      const data = await res.json();

      if (!data.success) {
        setGenErrors((prev) => ({ ...prev, [targetId]: data.error || "生成失败" }));
        setDetailRequestInfo(data.requestInfo || null);
      }

      fetchAssets();
    } catch (err) {
      setGenErrors((prev) => ({ ...prev, [targetId]: `网络错误: ${err instanceof Error ? err.message : String(err)}` }));
    } finally {
      setGeneratingIds((prev) => { const n = new Set(prev); n.delete(targetId); return n; });
    }
  };

  // Lock/unlock
  const toggleLock = async (type: string, id: string, currentStatus: string) => {
    const newStatus = currentStatus === "locked" ? "done" : "locked";
    try {
      await fetch(`/api/assets/${type}/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageStatus: newStatus }),
      });
      fetchAssets();
    } catch (err) {
      console.error("更新状态失败:", err);
    }
  };

  // Open batch dialog
  const openBatchDialog = (type: "character" | "scene" | "prop") => {
    setBatchType(type);
    const assets = type === "character" ? characters : type === "scene" ? scenes : props;
    const filtered = filterByChapter(assets);
    // Default select all that are not locked
    const toSelect = new Set(filtered.filter((a) => a.imageStatus !== "locked").map((a) => a.id));
    setBatchSelected(toSelect);
    setBatchProgress({ done: 0, total: 0, current: "" });
    setShowBatchDialog(true);
  };

  // Run batch generation
  const runBatch = async () => {
    const ids = Array.from(batchSelected);
    if (ids.length === 0) return;

    setBatchRunning(true);
    setBatchProgress({ done: 0, total: ids.length, current: "" });

    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const assets = batchType === "character" ? characters : batchType === "scene" ? scenes : props;
      const asset = assets.find((a) => a.id === id);
      const label = asset ? (asset.name || asset.location || asset.code) : id;
      setBatchProgress({ done: i, total: ids.length, current: label });

      try {
        const res = await fetch("/api/generate/image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetType: batchType, targetId: id, chapterId }),
        });
        const data = await res.json();
        if (!data.success) {
          setGenErrors((prev) => ({ ...prev, [id]: data.error || "生成失败" }));
        }
      } catch (err) {
        setGenErrors((prev) => ({ ...prev, [id]: `错误: ${err instanceof Error ? err.message : String(err)}` }));
      }
    }

    setBatchProgress({ done: ids.length, total: ids.length, current: "完成" });
    setBatchRunning(false);
    fetchAssets();
  };

  // 打开重复素材处理弹窗
  const openDuplicateDialog = (type: "character" | "scene" | "prop", group?: DuplicateGroup<Asset>) => {
    setDuplicateType(type);
    if (group) {
      setSelectedDuplicateGroup(group);
      setSelectedToDelete(new Set());
    }
    setShowDuplicateDialog(true);
  };

  // 处理合并
  const handleMerge = async () => {
    if (!selectedDuplicateGroup || selectedToDelete.size === 0) return;

    const masterId = selectedDuplicateGroup.items.find(
      (item) => !selectedToDelete.has(item.id)
    )?.id;

    if (!masterId) {
      alert("请选择一个要保留的版本");
      return;
    }

    setMerging(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/assets/merge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: duplicateType,
          masterId,
          deleteIds: Array.from(selectedToDelete),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || "合并失败");
        return;
      }
      alert(data.message || "合并成功");
      setShowDuplicateDialog(false);
      fetchAssets();
      fetchDuplicates();
    } catch (err) {
      alert(`合并失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setMerging(false);
    }
  };

  // 比较两个版本的描述字段，找出差异
  const compareDescriptions = (item1: Asset, item2: Asset, type: "character" | "scene" | "prop") => {
    const differences: { field: string; value1: string; value2: string }[] = [];

    if (type === "character") {
      if (item1.appearance !== item2.appearance) {
        differences.push({ field: "外貌", value1: item1.appearance || "—", value2: item2.appearance || "—" });
      }
      if (item1.costume !== item2.costume) {
        differences.push({ field: "服装", value1: item1.costume || "—", value2: item2.costume || "—" });
      }
      if (item1.hairStyle !== item2.hairStyle) {
        differences.push({ field: "发型", value1: item1.hairStyle || "—", value2: item2.hairStyle || "—" });
      }
      if (item1.personality !== item2.personality) {
        differences.push({ field: "性格", value1: item1.personality || "—", value2: item2.personality || "—" });
      }
    } else if (type === "scene") {
      if (item1.description !== item2.description) {
        differences.push({ field: "描述", value1: item1.description || "—", value2: item2.description || "—" });
      }
    } else {
      if (item1.description !== item2.description) {
        differences.push({ field: "描述", value1: item1.description || "—", value2: item2.description || "—" });
      }
    }

    return differences;
  };

  // 打开从总素材库选择弹窗
  const openSelectFromTotalDialog = (type: "character" | "scene" | "prop") => {
    setSelectType(type);
    // 加载总素材库数据
    setTotalAssets({ characters, scenes, props });
    // 已关联到本章的素材不可选
    const currentChapterAssets = type === "character" ? characters.filter(a => a.chapterLinks.some(l => l.chapter.id === chapterId)) :
                                 type === "scene" ? scenes.filter(a => a.chapterLinks.some(l => l.chapter.id === chapterId)) :
                                 props.filter(a => a.chapterLinks.some(l => l.chapter.id === chapterId));
    const linkedIds = new Set(currentChapterAssets.map(a => a.id));
    // 默认不选中任何素材
    setSelectedFromTotal(new Set());
    setShowSelectFromTotalDialog(true);
  };

  // 从总素材库选择并关联到本章
  const linkAssetsFromTotal = async () => {
    if (selectedFromTotal.size === 0) {
      alert("请至少选择一个素材");
      return;
    }
    setSelectFromTotalLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/assets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "link",
          type: selectType,
          assetIds: Array.from(selectedFromTotal),
          chapterId,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || "关联失败");
        return;
      }
      alert(data.message || "关联成功");
      setShowSelectFromTotalDialog(false);
      fetchAssets();
    } catch (err) {
      alert(`关联失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSelectFromTotalLoading(false);
    }
  };

  // 打开手动新增弹窗
  const openAddNewDialog = (type: "character" | "scene" | "prop") => {
    setAddNewType(type);
    setNewAssetData({
      name: "",
      appearance: "",
      costume: "",
      hairStyle: "",
      personality: "",
      location: "",
      description: "",
    });
    setShowAddNewDialog(true);
  };

  // 创建新素材
  const createNewAsset = async () => {
    const isCharacter = addNewType === "character";
    const isScene = addNewType === "scene";

    // 验证必填字段
    if (isCharacter && !newAssetData.name.trim()) {
      alert("请输入角色名称");
      return;
    }
    if (isScene && !newAssetData.location.trim()) {
      alert("请输入场景地点");
      return;
    }
    if (!isCharacter && !isScene && !newAssetData.name.trim()) {
      alert("请输入道具名称");
      return;
    }

    setAddNewSaving(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/assets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          type: addNewType,
          chapterId,
          data: newAssetData,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || "创建失败");
        return;
      }
      alert(data.message || "创建成功");
      setShowAddNewDialog(false);
      fetchAssets();
    } catch (err) {
      alert(`创建失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setAddNewSaving(false);
    }
  };

  // 计算重复总数
  const totalDuplicates = duplicates.characters.reduce((acc, g) => acc + g.items.length - 1, 0) +
    duplicates.scenes.reduce((acc, g) => acc + g.items.length - 1, 0) +
    duplicates.props.reduce((acc, g) => acc + g.items.length - 1, 0);

  // Render asset card with image
  const renderAssetCard = (asset: Asset, type: "character" | "scene" | "prop") => {
    const isGenerating = generatingIds.has(asset.id);
    const error = genErrors[asset.id];
    const label = type === "character" ? asset.name : type === "scene" ? asset.location : asset.name;

    return (
      <div key={asset.id} className="border rounded-lg overflow-hidden">
        {/* Image area */}
        <div className="aspect-video bg-gray-100 relative">
          {asset.imageUrl ? (
            <img src={asset.imageUrl} alt={label || ""} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-300">
              <ImageIcon className="h-8 w-8" />
            </div>
          )}
          {isGenerating && (
            <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-white" />
              <span className="ml-2 text-white text-sm">生成中...</span>
            </div>
          )}
          {asset.imageStatus === "locked" && (
            <div className="absolute top-2 right-2">
              <Badge className="bg-green-600 text-white gap-1"><Lock className="h-3 w-3" />已锁定</Badge>
            </div>
          )}
        </div>

        {/* Info */}
        <div className="p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="font-mono text-xs">{asset.code}</Badge>
              <span className="font-medium text-sm">{label}</span>
              {type === "character" && (asset.version || 1) > 1 && (
                <Badge className="bg-purple-100 text-purple-700 text-xs">v{asset.version}</Badge>
              )}
            </div>
          </div>

          {/* Description snippet */}
          <div className="text-xs text-gray-500 line-clamp-2">
            {type === "character" && asset.appearance}
            {type === "scene" && asset.description}
            {type === "prop" && asset.description}
          </div>

          {/* Chapter links in total view */}
          {viewMode === "total" && asset.chapterLinks.length > 0 && (
            <div className="flex gap-1 flex-wrap">
              {asset.chapterLinks.map((l) => (
                <Badge key={l.chapter.id} variant="outline" className="text-xs">{l.chapter.title}</Badge>
              ))}
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="text-xs text-red-600 bg-red-50 rounded p-2 flex items-start gap-1">
              <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" />
              <span className="line-clamp-3">{error}</span>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex gap-1 flex-wrap">
            {/* Generate button */}
            {asset.imageStatus !== "locked" && (
              <Button variant="outline" size="sm" className="gap-1 text-xs h-7"
                disabled={isGenerating}
                onClick={() => generateImage(type, asset.id)}>
                {isGenerating ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImageIcon className="h-3 w-3" />}
                {asset.imageUrl ? "重新生成" : "生成图片"}
              </Button>
            )}
            
            {/* Lock/unlock */}
            {(asset.imageStatus === "done" || asset.imageStatus === "locked") && (
              <Button
                variant={asset.imageStatus === "locked" ? "default" : "outline"}
                size="sm" className="gap-1 text-xs h-7"
                onClick={() => toggleLock(type, asset.id, asset.imageStatus)}>
                <Lock className="h-3 w-3" />
                {asset.imageStatus === "locked" ? "解锁" : "锁定"}
              </Button>
            )}

            {/* Regenerate when locked — need unlock first */}
            {asset.imageStatus === "locked" && (
              <Button variant="outline" size="sm" className="gap-1 text-xs h-7"
                onClick={() => {
                  if (confirm("需要先解锁才能重新生成，确定解锁并重新生成？")) {
                    toggleLock(type, asset.id, "locked").then(() => generateImage(type, asset.id));
                  }
                }}>
                <RotateCcw className="h-3 w-3" />
                重新生成
              </Button>
            )}

            {/* View error details */}
            {error && detailRequestInfo && (
              <Button variant="ghost" size="sm" className="gap-1 text-xs h-7"
                onClick={() => setShowDetailDialog(true)}>
                <Eye className="h-3 w-3" />
                查看参数
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
        <span className="ml-2 text-gray-500">加载素材库...</span>
      </div>
    );
  }

  const currentAssets = activeTab === "characters" ? characters : activeTab === "scenes" ? scenes : props;
  const filtered = filterByChapter(currentAssets);

  return (
    <div className="p-4 space-y-4">
      {/* View mode toggle */}
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          <Button variant={viewMode === "chapter" ? "default" : "outline"} size="sm" onClick={() => setViewMode("chapter")}>本章素材</Button>
          <Button variant={viewMode === "total" ? "default" : "outline"} size="sm" onClick={() => setViewMode("total")}>剧本总素材库</Button>
        </div>
        {totalDuplicates > 0 && (
          <Button variant="outline" size="sm" className="gap-1 text-orange-600 border-orange-300 hover:bg-orange-50"
            onClick={() => openDuplicateDialog("character", duplicates.characters[0])}>
            <AlertTriangle className="h-4 w-4" />
            检测到 {totalDuplicates} 个重复素材
          </Button>
        )}
      </div>

      {/* Asset type tabs */}
      <div className="flex items-center justify-between border-b">
        <div className="flex gap-0">
          <Button variant="ghost"
            className={`rounded-none border-b-2 px-4 gap-2 ${activeTab === "characters" ? "border-blue-500 text-blue-600" : "border-transparent"}`}
            onClick={() => setActiveTab("characters")}>
            <Users className="h-4 w-4" /> 角色库 ({filterByChapter(characters).length})
          </Button>
          <Button variant="ghost"
            className={`rounded-none border-b-2 px-4 gap-2 ${activeTab === "scenes" ? "border-blue-500 text-blue-600" : "border-transparent"}`}
            onClick={() => setActiveTab("scenes")}>
            <MapPin className="h-4 w-4" /> 场景库 ({filterByChapter(scenes).length})
          </Button>
          <Button variant="ghost"
            className={`rounded-none border-b-2 px-4 gap-2 ${activeTab === "props" ? "border-blue-500 text-blue-600" : "border-transparent"}`}
            onClick={() => setActiveTab("props")}>
            <Wrench className="h-4 w-4" /> 道具库 ({filterByChapter(props).length})
          </Button>
        </div>

        {/* Action buttons */}
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="gap-1"
            onClick={() => openSelectFromTotalDialog(activeTab === "characters" ? "character" : activeTab === "scenes" ? "scene" : "prop")}>
            <Plus className="h-3 w-3" />
            从总素材库选择
          </Button>
          <Button variant="outline" size="sm" className="gap-1"
            onClick={() => openAddNewDialog(activeTab === "characters" ? "character" : activeTab === "scenes" ? "scene" : "prop")}>
            <Plus className="h-3 w-3" />
            手动新增
          </Button>
          <Button variant="outline" size="sm" className="gap-1"
            onClick={() => openBatchDialog(activeTab === "characters" ? "character" : activeTab === "scenes" ? "scene" : "prop")}>
            <Layers className="h-3 w-3" />
            批量生成{activeTab === "characters" ? "角色" : activeTab === "scenes" ? "场景" : "道具"}图
          </Button>
        </div>
      </div>

      {/* Cards grid */}
      {filtered.length === 0 ? (
        <p className="text-center py-12 text-gray-400">暂无{activeTab === "characters" ? "角色" : activeTab === "scenes" ? "场景" : "道具"}数据</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((asset) =>
            renderAssetCard(asset, activeTab === "characters" ? "character" : activeTab === "scenes" ? "scene" : "prop")
          )}
        </div>
      )}

      {/* Batch generation dialog */}
      <Dialog open={showBatchDialog} onOpenChange={setShowBatchDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>批量生成{batchType === "character" ? "角色" : batchType === "scene" ? "场景" : "道具"}图</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="border rounded-md overflow-hidden max-h-60 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b sticky top-0">
                  <tr>
                    <th className="px-3 py-2 w-8">
                      <Checkbox checked={batchSelected.size === filtered.filter((a) => a.imageStatus !== "locked").length}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setBatchSelected(new Set(filtered.filter((a) => a.imageStatus !== "locked").map((a) => a.id)));
                          } else {
                            setBatchSelected(new Set());
                          }
                        }} />
                    </th>
                    <th className="text-left px-3 py-2">编号</th>
                    <th className="text-left px-3 py-2">名称</th>
                    <th className="text-left px-3 py-2">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((asset) => {
                    const isLocked = asset.imageStatus === "locked";
                    const label = batchType === "character" ? asset.name : batchType === "scene" ? asset.location : asset.name;
                    return (
                      <tr key={asset.id} className={`border-b ${isLocked ? "opacity-40" : ""}`}>
                        <td className="px-3 py-2">
                          <Checkbox disabled={isLocked} checked={batchSelected.has(asset.id)}
                            onCheckedChange={(checked) => {
                              const next = new Set(batchSelected);
                              checked ? next.add(asset.id) : next.delete(asset.id);
                              setBatchSelected(next);
                            }} />
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">{asset.code}</td>
                        <td className="px-3 py-2">{label}</td>
                        <td className="px-3 py-2">
                          <Badge variant="secondary" className="text-xs">
                            {isLocked ? "🔒已锁定" : asset.imageStatus === "done" ? "已生成" : asset.imageStatus === "failed" ? "❌失败" : "未生成"}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {batchRunning && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-sm">正在生成 {batchProgress.current}... ({batchProgress.done}/{batchProgress.total})</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div className="bg-blue-500 h-2 rounded-full transition-all" style={{ width: `${(batchProgress.done / batchProgress.total) * 100}%` }} />
                </div>
              </div>
            )}

            {!batchRunning && (
              <p className="text-sm text-muted-foreground">选中 {batchSelected.size} 个，将依次调用AI生成图片</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBatchDialog(false)} disabled={batchRunning}>取消</Button>
            <Button onClick={runBatch} disabled={batchRunning || batchSelected.size === 0}>
              {batchRunning ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {batchRunning ? `生成中 ${batchProgress.done}/${batchProgress.total}` : "开始批量生成"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Request detail dialog */}
      <Dialog open={showDetailDialog} onOpenChange={setShowDetailDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>请求参数详情</DialogTitle></DialogHeader>
          <pre className="text-xs font-mono bg-gray-50 p-4 rounded overflow-auto whitespace-pre-wrap">
            {JSON.stringify(detailRequestInfo, null, 2)}
          </pre>
        </DialogContent>
      </Dialog>

      {/* ════ 重复素材处理弹窗 ════ */}
      <Dialog open={showDuplicateDialog} onOpenChange={setShowDuplicateDialog}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-orange-500" />
              重复素材处理
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* 重复类型切换 */}
            <div className="flex gap-2 border-b pb-2">
              <Button
                variant={duplicateType === "character" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setDuplicateType("character");
                  setSelectedDuplicateGroup(duplicates.characters[0] || null);
                  setSelectedToDelete(new Set());
                }}
                disabled={duplicates.characters.length === 0}
              >
                <Users className="h-4 w-4 mr-1" />
                角色 ({duplicates.characters.length} 组)
              </Button>
              <Button
                variant={duplicateType === "scene" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setDuplicateType("scene");
                  setSelectedDuplicateGroup(duplicates.scenes[0] || null);
                  setSelectedToDelete(new Set());
                }}
                disabled={duplicates.scenes.length === 0}
              >
                <MapPin className="h-4 w-4 mr-1" />
                场景 ({duplicates.scenes.length} 组)
              </Button>
              <Button
                variant={duplicateType === "prop" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setDuplicateType("prop");
                  setSelectedDuplicateGroup(duplicates.props[0] || null);
                  setSelectedToDelete(new Set());
                }}
                disabled={duplicates.props.length === 0}
              >
                <Wrench className="h-4 w-4 mr-1" />
                道具 ({duplicates.props.length} 组)
              </Button>
            </div>

            {/* 重复组选择 */}
            {duplicateType === "character" && duplicates.characters.length > 0 && (
              <div className="space-y-2">
                <label className="text-sm font-medium">选择要处理的角色组：</label>
                <div className="flex gap-2 flex-wrap">
                  {duplicates.characters.map((group, idx) => (
                    <Button
                      key={idx}
                      variant={selectedDuplicateGroup === group ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        setSelectedDuplicateGroup(group);
                        setSelectedToDelete(new Set());
                      }}
                    >
                      {group.name} ({group.items.length} 个版本)
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {duplicateType === "scene" && duplicates.scenes.length > 0 && (
              <div className="space-y-2">
                <label className="text-sm font-medium">选择要处理的场景组：</label>
                <div className="flex gap-2 flex-wrap">
                  {duplicates.scenes.map((group, idx) => (
                    <Button
                      key={idx}
                      variant={selectedDuplicateGroup === group ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        setSelectedDuplicateGroup(group);
                        setSelectedToDelete(new Set());
                      }}
                    >
                      {group.name} ({group.items.length} 个版本)
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {duplicateType === "prop" && duplicates.props.length > 0 && (
              <div className="space-y-2">
                <label className="text-sm font-medium">选择要处理的道具组：</label>
                <div className="flex gap-2 flex-wrap">
                  {duplicates.props.map((group, idx) => (
                    <Button
                      key={idx}
                      variant={selectedDuplicateGroup === group ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        setSelectedDuplicateGroup(group);
                        setSelectedToDelete(new Set());
                      }}
                    >
                      {group.name} ({group.items.length} 个版本)
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {/* 差异对比 */}
            {selectedDuplicateGroup && selectedDuplicateGroup.items.length > 1 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium">
                    差异对比（{selectedDuplicateGroup.name}）
                  </label>
                  <span className="text-xs text-gray-500">
                    选择要删除的版本（保留第一个）
                  </span>
                </div>

                <div className="border rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="px-3 py-2 w-12 text-center">保留</th>
                        <th className="px-3 py-2 text-left">编号</th>
                        <th className="px-3 py-2 text-left">版本</th>
                        {duplicateType === "character" && (
                          <>
                            <th className="px-3 py-2 text-left">外貌</th>
                            <th className="px-3 py-2 text-left">服装</th>
                            <th className="px-3 py-2 text-left">发型</th>
                            <th className="px-3 py-2 text-left">性格</th>
                          </>
                        )}
                        {duplicateType === "scene" && (
                          <th className="px-3 py-2 text-left">描述</th>
                        )}
                        {duplicateType === "prop" && (
                          <th className="px-3 py-2 text-left">描述</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedDuplicateGroup.items.map((item, idx) => {
                        // 与第一个版本比较差异
                        const refItem = selectedDuplicateGroup.items[0];
                        const differences = compareDescriptions(item, refItem, duplicateType);
                        const hasDiff = differences.length > 0;

                        return (
                          <tr key={item.id} className={`border-b ${hasDiff ? "bg-red-50" : ""}`}>
                            <td className="px-3 py-2 text-center">
                              <Checkbox
                                checked={!selectedToDelete.has(item.id)}
                                onCheckedChange={(checked) => {
                                  const newSet = new Set(selectedToDelete);
                                  if (checked) {
                                    newSet.delete(item.id);
                                  } else {
                                    newSet.add(item.id);
                                  }
                                  setSelectedToDelete(newSet);
                                }}
                              />
                            </td>
                            <td className="px-3 py-2 font-mono text-xs">{item.code}</td>
                            <td className="px-3 py-2">
                              <Badge variant={idx === 0 ? "default" : "outline"} className="text-xs">
                                v{item.version}
                              </Badge>
                            </td>
                            {duplicateType === "character" && (
                              <>
                                <td className={`px-3 py-2 text-xs ${item.appearance !== refItem.appearance ? "text-red-600 font-medium" : "text-gray-500"}`}>
                                  {item.appearance || "—"}
                                </td>
                                <td className={`px-3 py-2 text-xs ${item.costume !== refItem.costume ? "text-red-600 font-medium" : "text-gray-500"}`}>
                                  {item.costume || "—"}
                                </td>
                                <td className={`px-3 py-2 text-xs ${item.hairStyle !== refItem.hairStyle ? "text-red-600 font-medium" : "text-gray-500"}`}>
                                  {item.hairStyle || "—"}
                                </td>
                                <td className={`px-3 py-2 text-xs ${item.personality !== refItem.personality ? "text-red-600 font-medium" : "text-gray-500"}`}>
                                  {item.personality || "—"}
                                </td>
                              </>
                            )}
                            {duplicateType === "scene" && (
                              <td className={`px-3 py-2 text-xs ${item.description !== refItem.description ? "text-red-600 font-medium" : "text-gray-500"}`}>
                                {item.description || "—"}
                              </td>
                            )}
                            {duplicateType === "prop" && (
                              <td className={`px-3 py-2 text-xs ${item.description !== refItem.description ? "text-red-600 font-medium" : "text-gray-500"}`}>
                                {item.description || "—"}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center gap-2 text-sm text-gray-500 bg-gray-50 p-2 rounded">
                  <AlertTriangle className="h-4 w-4 text-orange-500" />
                  <span>红色标注的字段表示与其他版本不同</span>
                </div>
              </div>
            )}

            {selectedDuplicateGroup && selectedDuplicateGroup.items.length <= 1 && (
              <p className="text-center text-gray-400 py-4">该组只有一个版本，无需处理</p>
            )}

            {!selectedDuplicateGroup && (
              <p className="text-center text-gray-400 py-4">暂无重复素材</p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDuplicateDialog(false)}>
              取消
            </Button>
            <Button
              onClick={handleMerge}
              disabled={merging || selectedToDelete.size === 0}
              className="gap-2"
            >
              {merging && <Loader2 className="h-4 w-4 animate-spin" />}
              {merging ? "合并中..." : "确认合并"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ════ 从总素材库选择弹窗 ════ */}
      <Dialog open={showSelectFromTotalDialog} onOpenChange={setShowSelectFromTotalDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>从总素材库选择 - 添加到本章</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-gray-500">
              选择要添加到当前章节的素材（已关联到本章的素材不可重复选择）：
            </p>

            {/* 素材类型切换 */}
            <div className="flex gap-2 border-b pb-2">
              <Button
                variant={selectType === "character" ? "default" : "outline"}
                size="sm"
                onClick={() => { setSelectType("character"); setSelectedFromTotal(new Set()); }}
              >
                <Users className="h-4 w-4 mr-1" />
                角色 ({totalAssets.characters.length})
              </Button>
              <Button
                variant={selectType === "scene" ? "default" : "outline"}
                size="sm"
                onClick={() => { setSelectType("scene"); setSelectedFromTotal(new Set()); }}
              >
                <MapPin className="h-4 w-4 mr-1" />
                场景 ({totalAssets.scenes.length})
              </Button>
              <Button
                variant={selectType === "prop" ? "default" : "outline"}
                size="sm"
                onClick={() => { setSelectType("prop"); setSelectedFromTotal(new Set()); }}
              >
                <Wrench className="h-4 w-4 mr-1" />
                道具 ({totalAssets.props.length})
              </Button>
            </div>

            {/* 素材列表 */}
            <div className="border rounded-md overflow-hidden max-h-60 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b sticky top-0">
                  <tr>
                    <th className="px-3 py-2 w-8"></th>
                    <th className="text-left px-3 py-2">编号</th>
                    <th className="text-left px-3 py-2">名称</th>
                    <th className="text-left px-3 py-2">版本</th>
                    <th className="text-left px-3 py-2">关联状态</th>
                  </tr>
                </thead>
                <tbody>
                  {(selectType === "character" ? totalAssets.characters :
                    selectType === "scene" ? totalAssets.scenes :
                    totalAssets.props).map((asset) => {
                    const isLinked = asset.chapterLinks.some((l) => l.chapter.id === chapterId);
                    const label = selectType === "character" ? asset.name :
                                 selectType === "scene" ? asset.location :
                                 asset.name;
                    return (
                      <tr key={asset.id} className={`border-b ${isLinked ? "opacity-40" : ""}`}>
                        <td className="px-3 py-2">
                          <Checkbox
                            checked={selectedFromTotal.has(asset.id)}
                            disabled={isLinked}
                            onCheckedChange={(checked) => {
                              const newSet = new Set(selectedFromTotal);
                              checked ? newSet.add(asset.id) : newSet.delete(asset.id);
                              setSelectedFromTotal(newSet);
                            }}
                          />
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">{asset.code}</td>
                        <td className="px-3 py-2">{label}</td>
                        <td className="px-3 py-2">
                          {asset.version && asset.version > 1 && (
                            <Badge variant="outline" className="text-xs">v{asset.version}</Badge>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {isLinked ? (
                            <Badge className="bg-green-100 text-green-700 text-xs">已关联</Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs text-gray-400">未关联</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="text-sm text-muted-foreground">
              已选择 {selectedFromTotal.size} 个素材
            </p>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSelectFromTotalDialog(false)}>取消</Button>
            <Button onClick={linkAssetsFromTotal} disabled={selectFromTotalLoading || selectedFromTotal.size === 0}>
              {selectFromTotalLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
              添加到本章
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ════ 手动新增弹窗 ════ */}
      <Dialog open={showAddNewDialog} onOpenChange={setShowAddNewDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>手动新增{addNewType === "character" ? "角色" : addNewType === "scene" ? "场景" : "道具"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* 素材类型切换 */}
            <div className="flex gap-2 border-b pb-2">
              <Button
                variant={addNewType === "character" ? "default" : "outline"}
                size="sm"
                onClick={() => setAddNewType("character")}
              >
                <Users className="h-4 w-4 mr-1" />
                角色
              </Button>
              <Button
                variant={addNewType === "scene" ? "default" : "outline"}
                size="sm"
                onClick={() => setAddNewType("scene")}
              >
                <MapPin className="h-4 w-4 mr-1" />
                场景
              </Button>
              <Button
                variant={addNewType === "prop" ? "default" : "outline"}
                size="sm"
                onClick={() => setAddNewType("prop")}
              >
                <Wrench className="h-4 w-4 mr-1" />
                道具
              </Button>
            </div>

            {/* 角色表单 */}
            {addNewType === "character" && (
              <>
                <div className="space-y-2">
                  <Label>角色名称 *</Label>
                  <Input
                    value={newAssetData.name}
                    onChange={(e) => setNewAssetData({ ...newAssetData, name: e.target.value })}
                    placeholder="如：李三"
                  />
                </div>
                <div className="space-y-2">
                  <Label>外貌描述</Label>
                  <Input
                    value={newAssetData.appearance}
                    onChange={(e) => setNewAssetData({ ...newAssetData, appearance: e.target.value })}
                    placeholder="如：身高一米八，剑眉星目"
                  />
                </div>
                <div className="space-y-2">
                  <Label>服装描述</Label>
                  <Input
                    value={newAssetData.costume}
                    onChange={(e) => setNewAssetData({ ...newAssetData, costume: e.target.value })}
                    placeholder="如：一袭白色长袍"
                  />
                </div>
                <div className="space-y-2">
                  <Label>发饰描述</Label>
                  <Input
                    value={newAssetData.hairStyle}
                    onChange={(e) => setNewAssetData({ ...newAssetData, hairStyle: e.target.value })}
                    placeholder="如：黑色长发束起"
                  />
                </div>
                <div className="space-y-2">
                  <Label>性格描述</Label>
                  <Input
                    value={newAssetData.personality}
                    onChange={(e) => setNewAssetData({ ...newAssetData, personality: e.target.value })}
                    placeholder="如：沉稳内敛"
                  />
                </div>
              </>
            )}

            {/* 场景表单 */}
            {addNewType === "scene" && (
              <>
                <div className="space-y-2">
                  <Label>场景地点 *</Label>
                  <Input
                    value={newAssetData.location}
                    onChange={(e) => setNewAssetData({ ...newAssetData, location: e.target.value })}
                    placeholder="如：古城门前"
                  />
                </div>
                <div className="space-y-2">
                  <Label>场景描述</Label>
                  <Input
                    value={newAssetData.description}
                    onChange={(e) => setNewAssetData({ ...newAssetData, description: e.target.value })}
                    placeholder="如：月光如水，城墙火把明灭"
                  />
                </div>
              </>
            )}

            {/* 道具表单 */}
            {addNewType === "prop" && (
              <>
                <div className="space-y-2">
                  <Label>道具名称 *</Label>
                  <Input
                    value={newAssetData.name}
                    onChange={(e) => setNewAssetData({ ...newAssetData, name: e.target.value })}
                    placeholder="如：长剑"
                  />
                </div>
                <div className="space-y-2">
                  <Label>道具描述</Label>
                  <Input
                    value={newAssetData.description}
                    onChange={(e) => setNewAssetData({ ...newAssetData, description: e.target.value })}
                    placeholder="如：锋利的长剑，剑柄缠绕红绳"
                  />
                </div>
              </>
            )}

            <div className="text-xs text-gray-500 bg-gray-50 rounded p-2">
              新增的素材将同时添加到剧本总素材库，并关联到当前章节
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddNewDialog(false)}>取消</Button>
            <Button onClick={createNewAsset} disabled={addNewSaving}>
              {addNewSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
              创建
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
