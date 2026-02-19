"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, Send, Eye, Copy, RotateCcw, ChevronRight, Check, AlertCircle } from "lucide-react";

interface Chapter {
  id: string;
  title: string;
  aspectRatio: string;
  storyText: string;
  aiRawResponse: string | null;
  aiModel: string | null;
}

interface ModelOption {
  id: string;
  provider: string;
  name: string;
  purpose: string;
}

interface ParsedShot {
  shotNumber: number;
  camera: string;
  cameraMovement: string;
  narration: string;
  dialogues?: { speaker: string; content: string }[];
  characters?: { name: string; appearance: string; costume: string; hairStyle: string; personality: string }[];
  scene?: { location: string; description: string };
}

interface ParseSummary {
  shotCount: number;
  characterCount: number;
  sceneCount: number;
  dialogueCount: number;
  characters: { name: string; appearance: string }[];
  scenes: { location: string; description: string }[];
}

interface Props {
  projectId: string;
  chapter: Chapter;
  onShotsCreated: () => void;
}

export function ScriptParseTab({ projectId, chapter, onShotsCreated }: Props) {
  // State
  const [storyText, setStoryText] = useState(chapter.storyText || "");
  const [models, setModels] = useState<ModelOption[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>("");
  const [savingText, setSavingText] = useState(false);

  // AI Parse state
  const [parsing, setParsing] = useState(false);
  const [aiResponse, setAiResponse] = useState<string | null>(chapter.aiRawResponse || null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [requestInfo, setRequestInfo] = useState<Record<string, unknown> | null>(null);
  const [showRequestInfo, setShowRequestInfo] = useState(false);

  // Parse-to-shots state
  const [parsedShots, setParsedShots] = useState<ParsedShot[] | null>(null);
  const [parseSummary, setParseSummary] = useState<ParseSummary | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsingShots, setParsingShots] = useState(false);

  // Save state
  const [savingShots, setSavingShots] = useState(false);
  const [saveResult, setSaveResult] = useState<string | null>(null);

  // Sync with chapter changes
  useEffect(() => {
    setStoryText(chapter.storyText || "");
    setAiResponse(chapter.aiRawResponse || null);
    setParsedShots(null);
    setParseSummary(null);
    setParseError(null);
    setSaveResult(null);
    setAiError(null);
  }, [chapter.id, chapter.storyText, chapter.aiRawResponse]);

  // Fetch models for script parsing
  const fetchModels = useCallback(async () => {
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      const scriptModels = (data.models || []).filter((m: ModelOption) => m.purpose === "script_parse");
      setModels(scriptModels);
      if (scriptModels.length > 0 && !selectedModelId) {
        setSelectedModelId(scriptModels[0].id);
      }
    } catch (err) {
      console.error("加载模型列表失败:", err);
    }
  }, [selectedModelId]);

  useEffect(() => { fetchModels(); }, [fetchModels]);

  // Save story text to chapter
  const saveStoryText = async () => {
    setSavingText(true);
    try {
      await fetch(`/api/projects/${projectId}/chapters/${chapter.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storyText }),
      });
    } catch (err) {
      console.error("保存文案失败:", err);
    } finally {
      setSavingText(false);
    }
  };

  // Submit AI Parse
  const submitParse = async () => {
    if (!storyText.trim()) {
      setAiError("故事文案不能为空");
      return;
    }

    // First save the text
    await saveStoryText();

    setParsing(true);
    setAiError(null);
    setAiResponse(null);
    setParsedShots(null);
    setParseSummary(null);
    setParseError(null);
    setSaveResult(null);

    try {
      const res = await fetch(`/api/projects/${projectId}/chapters/${chapter.id}/parse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelId: selectedModelId }),
      });
      const data = await res.json();

      setRequestInfo(data.requestInfo || null);

      if (!res.ok || !data.success) {
        setAiError(data.error || `请求失败 (HTTP ${res.status})`);
        return;
      }

      setAiResponse(data.aiResponse);
    } catch (err) {
      setAiError(`网络错误: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setParsing(false);
    }
  };

  // Parse to shots
  const parseToShots = async () => {
    if (!aiResponse) return;

    setParsingShots(true);
    setParseError(null);
    setParsedShots(null);
    setParseSummary(null);

    try {
      const res = await fetch(`/api/projects/${projectId}/chapters/${chapter.id}/parse-to-shots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aiRawResponse: aiResponse }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setParseError(data.error || "解析失败");
        if (data.hint) setParseError((prev) => `${prev}\n\n提示: ${data.hint}`);
        if (data.rawTextPreview) setParseError((prev) => `${prev}\n\nJSON预览:\n${data.rawTextPreview}`);
        return;
      }

      setParsedShots(data.shots);
      setParseSummary(data.summary);
    } catch (err) {
      setParseError(`网络错误: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setParsingShots(false);
    }
  };

  // Save shots
  const saveShots = async () => {
    if (!parsedShots) return;

    setSavingShots(true);
    setSaveResult(null);

    try {
      const res = await fetch(`/api/projects/${projectId}/chapters/${chapter.id}/save-shots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shots: parsedShots }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setSaveResult(`保存失败: ${data.error}`);
        return;
      }

      setSaveResult(data.message);
      // Switch to shots tab
      setTimeout(() => onShotsCreated(), 1500);
    } catch (err) {
      setSaveResult(`保存失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSavingShots(false);
    }
  };

  const selectedModel = models.find((m) => m.id === selectedModelId);

  return (
    <div className="p-4 space-y-6">
      {/* Area A: Input */}
      <div className="space-y-3 border rounded-lg p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">区域A：故事文案</h3>
          <div className="flex items-center gap-3">
            <Badge variant="outline">尺寸: {chapter.aspectRatio}</Badge>
            <div className="flex items-center gap-2">
              <Label className="text-sm text-gray-500">解析模型：</Label>
              {models.length === 0 ? (
                <span className="text-sm text-red-500">请先在全局设置中配置「剧本解析」模型</span>
              ) : (
                <Select value={selectedModelId} onValueChange={setSelectedModelId}>
                  <SelectTrigger className="w-64 h-8 text-xs">
                    <SelectValue placeholder="选择模型" />
                  </SelectTrigger>
                  <SelectContent>
                    {models.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        <span className="font-mono">{m.name}</span>
                        <span className="text-xs text-gray-400 ml-2">({m.provider === "volcano" ? "火山引擎" : "AI中转站"})</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
        </div>

        <Textarea
          rows={12}
          placeholder="在此粘贴小说/故事内容（最多50000字）..."
          value={storyText}
          onChange={(e) => setStoryText(e.target.value)}
          className="font-mono text-sm"
        />

        <div className="flex items-center justify-between">
          <span className="text-xs text-gray-400">{storyText.length} / 50000 字</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={saveStoryText} disabled={savingText}>
              {savingText ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : null}
              保存文案
            </Button>
            <Button size="sm" className="gap-2" onClick={submitParse} disabled={parsing || !storyText.trim() || models.length === 0}>
              {parsing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              提交AI解析
            </Button>
          </div>
        </div>
      </div>

      {/* Area B: AI Response */}
      {(parsing || aiResponse || aiError) && (
        <div className="space-y-3 border rounded-lg p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold flex items-center gap-2">
              区域B：AI返回结果
              {parsing && <Badge className="bg-yellow-100 text-yellow-700">⏳ 解析中...</Badge>}
              {aiResponse && !parsing && <Badge className="bg-green-100 text-green-700">✅ 解析完成</Badge>}
              {aiError && !parsing && <Badge className="bg-red-100 text-red-700">❌ 解析失败</Badge>}
            </h3>
            <div className="flex gap-2">
              {requestInfo && (
                <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={() => setShowRequestInfo(true)}>
                  <Eye className="h-3 w-3" /> 查看提交参数
                </Button>
              )}
              {aiResponse && (
                <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={() => navigator.clipboard.writeText(aiResponse)}>
                  <Copy className="h-3 w-3" /> 复制原文
                </Button>
              )}
              <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={submitParse} disabled={parsing}>
                <RotateCcw className="h-3 w-3" /> 重新提交
              </Button>
            </div>
          </div>

          {parsing && (
            <div className="flex items-center justify-center py-8 text-gray-400">
              <Loader2 className="h-6 w-6 animate-spin mr-2" />
              正在调用 {selectedModel?.name || "AI模型"}，请稍候...
            </div>
          )}

          {aiError && (
            <div className="bg-red-50 border border-red-200 rounded p-3 text-sm text-red-700 whitespace-pre-wrap">
              <AlertCircle className="h-4 w-4 inline mr-1" />
              {aiError}
            </div>
          )}

          {aiResponse && !parsing && (
            <>
              <div className="bg-gray-50 border rounded p-3 max-h-60 overflow-y-auto">
                <pre className="text-xs font-mono whitespace-pre-wrap">{aiResponse}</pre>
              </div>

              <Button className="gap-2" onClick={parseToShots} disabled={parsingShots}>
                {parsingShots ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChevronRight className="h-4 w-4" />}
                解析为分镜 ▶
              </Button>
            </>
          )}
        </div>
      )}

      {/* Area C: Parsed result */}
      {(parseError || parsedShots) && (
        <div className="space-y-3 border rounded-lg p-4">
          <h3 className="font-semibold">区域C：解析结果预览</h3>

          {parseError && (
            <div className="bg-red-50 border border-red-200 rounded p-3 text-sm text-red-700 whitespace-pre-wrap">
              <AlertCircle className="h-4 w-4 inline mr-1" />
              {parseError}
            </div>
          )}

          {parseSummary && (
            <div className="flex gap-4 mb-3">
              <Badge variant="secondary">分镜: {parseSummary.shotCount} 个</Badge>
              <Badge variant="secondary">角色: {parseSummary.characterCount} 个</Badge>
              <Badge variant="secondary">场景: {parseSummary.sceneCount} 个</Badge>
              <Badge variant="secondary">对话: {parseSummary.dialogueCount} 轮</Badge>
            </div>
          )}

          {parsedShots && parsedShots.length > 0 && (
            <>
              <div className="border rounded-md overflow-hidden max-h-80 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b sticky top-0">
                    <tr>
                      <th className="text-left px-3 py-2 w-12">#</th>
                      <th className="text-left px-3 py-2">镜头</th>
                      <th className="text-left px-3 py-2">运镜</th>
                      <th className="text-left px-3 py-2">角色</th>
                      <th className="text-left px-3 py-2">场景</th>
                      <th className="text-left px-3 py-2">解说（前30字）</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedShots.map((s, i) => (
                      <tr key={i} className="border-b hover:bg-gray-50">
                        <td className="px-3 py-2 font-mono">{s.shotNumber}</td>
                        <td className="px-3 py-2">{s.camera}</td>
                        <td className="px-3 py-2">{s.cameraMovement}</td>
                        <td className="px-3 py-2 text-xs">{s.characters?.map((c) => c.name).join(", ") || "—"}</td>
                        <td className="px-3 py-2 text-xs">{s.scene?.location || "—"}</td>
                        <td className="px-3 py-2 text-xs text-gray-500 truncate max-w-[200px]">{s.narration?.substring(0, 30)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {saveResult && (
                <div className={`p-3 rounded text-sm ${saveResult.startsWith("保存失败") ? "bg-red-50 text-red-700 border border-red-200" : "bg-green-50 text-green-700 border border-green-200"}`}>
                  {saveResult.startsWith("保存失败") ? <AlertCircle className="h-4 w-4 inline mr-1" /> : <Check className="h-4 w-4 inline mr-1" />}
                  {saveResult}
                </div>
              )}

              <Button className="gap-2" onClick={saveShots} disabled={savingShots}>
                {savingShots ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                确认并保存到分镜列表
              </Button>
            </>
          )}
        </div>
      )}

      {/* Request info dialog */}
      <Dialog open={showRequestInfo} onOpenChange={setShowRequestInfo}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>完整请求参数</DialogTitle></DialogHeader>
          <pre className="text-xs font-mono bg-gray-50 p-4 rounded overflow-auto whitespace-pre-wrap">
            {JSON.stringify(requestInfo, null, 2)}
          </pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}
