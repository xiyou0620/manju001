"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Eye, EyeOff, Plus, Trash2, Save, Loader2, Server, CheckCircle, XCircle } from "lucide-react";

interface ModelConfig {
  id: string;
  provider: string;
  name: string;
  purpose: string;
  apiFormat: string;
  sortOrder: number;
}

interface PromptTemplate {
  id: string;
  name: string;
  type: string;
  content: string;
  variables: string;
}

interface GlobalSettings {
  volcanoApiKey: string;
  volcanoBaseUrl: string;
  relayApiKey: string;
  relayBaseUrl: string;
  minimaxApiKey: string;
  minimaxBaseUrl: string;
  suapiApiKey: string;
  suapiBaseUrl: string;
  defaultVideoDuration: number;
  defaultVideoResolution: string;
}

const PROMPT_TABS = [
  { type: "script", label: "剧本提示词" },
  { type: "character", label: "角色提示词" },
  { type: "scene", label: "场景提示词" },
  { type: "prop", label: "道具提示词" },
  { type: "shot_image", label: "分镜图提示词" },
  { type: "shot_video", label: "分镜视频提示词" },
];

// 供应商配置信息
const PROVIDERS = [
  {
    id: "volcano",
    name: "火山引擎",
    icon: "🌋",
    color: "bg-orange-50 border-orange-200",
    description: "豆包模型，适合文本处理和图片生成",
    defaultBaseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    purposes: ["script_parse", "image_generation"],
  },
  {
    id: "relay",
    name: "AI中转站",
    icon: "🔄",
    color: "bg-blue-50 border-blue-200",
    description: "Gemini / Sora 等模型",
    defaultBaseUrl: "https://manju.chat",
    purposes: ["image_generation", "video_generation"],
  },
  {
    id: "minimax",
    name: "MiniMax 海螺",
    icon: "🐚",
    color: "bg-cyan-50 border-cyan-200",
    description: "海螺视频模型，推荐用于视频生成",
    defaultBaseUrl: "https://api.minimaxi.com",
    purposes: ["video_generation"],
    badge: "视频推荐",
  },
  {
    id: "suapi",
    name: "速创API",
    icon: "⚡",
    color: "bg-green-50 border-green-200",
    description: "VEO 3.1 Pro / Grok Imagine 等",
    defaultBaseUrl: "https://api.suapi.top",
    purposes: ["video_generation"],
    badge: "视频生成",
  },
];

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState("models");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Data
  const [settings, setSettings] = useState<GlobalSettings>({
    volcanoApiKey: "", volcanoBaseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    relayApiKey: "", relayBaseUrl: "https://manju.chat",
    minimaxApiKey: "", minimaxBaseUrl: "https://api.minimaxi.com",
    suapiApiKey: "", suapiBaseUrl: "https://api.suapi.top",
    defaultVideoDuration: 6, defaultVideoResolution: "768P",
  });
  const [models, setModels] = useState<ModelConfig[]>([]);
  const [prompts, setPrompts] = useState<PromptTemplate[]>([]);

  // Show/hide keys
  const [showVolcanoKey, setShowVolcanoKey] = useState(false);
  const [showRelayKey, setShowRelayKey] = useState(false);
  const [showMinimaxKey, setShowMinimaxKey] = useState(false);
  const [showSuapiKey, setShowSuapiKey] = useState(false);

  // New model form
  const [newModelProvider, setNewModelProvider] = useState("volcano");
  const [newModelName, setNewModelName] = useState("");
  const [newModelPurpose, setNewModelPurpose] = useState("script_parse");
  const [newModelApiFormat, setNewModelApiFormat] = useState("sora");

  // 供应商筛选
  const [providerFilter, setProviderFilter] = useState<string>("all");

  // 每个供应商选中的模型
  const [selectedModelPerProvider, setSelectedModelPerProvider] = useState<Record<string, string>>({});

  // 计算每个供应商的模型数量
  const providerModelsCount = models.reduce((acc, m) => {
    acc[m.provider] = (acc[m.provider] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // 供应商列表（使用全局 PROVIDERS 常量）

  // 根据筛选过滤模型
  const filteredModels = providerFilter === "all"
    ? models
    : models.filter(m => m.provider === providerFilter);

  // 提示词预览弹窗
  const [showPreviewDialog, setShowPreviewDialog] = useState(false);
  const [previewContent, setPreviewContent] = useState<{ name: string; content: string; variables: Record<string, string> } | null>(null);

  // Fetch all data
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      // Merge with defaults to prevent uncontrolled input errors
      setSettings({
        volcanoApiKey: "", volcanoBaseUrl: "https://ark.cn-beijing.volces.com/api/v3",
        relayApiKey: "", relayBaseUrl: "https://manju.chat",
        minimaxApiKey: "", minimaxBaseUrl: "https://api.minimaxi.com",
        suapiApiKey: "", suapiBaseUrl: "https://api.suapi.top",
        defaultVideoDuration: 6, defaultVideoResolution: "768P",
        ...data.settings,
      });
      setModels(data.models);
      setPrompts(data.prompts);
    } catch (err) {
      setMessage({ type: "error", text: `加载失败: ${err instanceof Error ? err.message : String(err)}` });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Save settings (API keys + base urls + video defaults)
  const saveSettings = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setMessage({ type: "success", text: "保存成功" });
    } catch (err) {
      setMessage({ type: "error", text: `保存失败: ${err instanceof Error ? err.message : String(err)}` });
    } finally {
      setSaving(false);
    }
  };

  // Add model
  const addModel = async () => {
    if (!newModelName.trim()) return;
    try {
      const res = await fetch("/api/settings/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: newModelProvider, name: newModelName.trim(), purpose: newModelPurpose, apiFormat: newModelApiFormat }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setModels([...models, data.model]);
      setNewModelName("");
      setMessage({ type: "success", text: "模型已添加" });
    } catch (err) {
      setMessage({ type: "error", text: `添加失败: ${err instanceof Error ? err.message : String(err)}` });
    }
  };

  // Delete model
  const deleteModel = async (id: string) => {
    if (!confirm("确定删除该模型？")) return;
    try {
      const res = await fetch(`/api/settings/models/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setModels(models.filter((m) => m.id !== id));
    } catch (err) {
      setMessage({ type: "error", text: `删除失败: ${err instanceof Error ? err.message : String(err)}` });
    }
  };

  // Save prompt
  const savePrompt = async (type: string) => {
    const prompt = prompts.find((p) => p.type === type);
    if (!prompt) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/settings/prompts/${type}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: prompt.name, content: prompt.content, variables: prompt.variables }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setMessage({ type: "success", text: "提示词已保存" });
    } catch (err) {
      setMessage({ type: "error", text: `保存失败: ${err instanceof Error ? err.message : String(err)}` });
    } finally {
      setSaving(false);
    }
  };

  const updatePromptField = (type: string, field: string, value: string) => {
    setPrompts(prompts.map((p) => (p.type === type ? { ...p, [field]: value } : p)));
  };

  // 预览提示词变量效果
  const previewPromptVariables = (type: string) => {
    const prompt = prompts.find((p) => p.type === type);
    if (!prompt) return;

    // 根据提示词类型生成示例数据
    let exampleVars: Record<string, string> = {};
    try {
      const vars: string[] = JSON.parse(prompt.variables || "[]");
      
      // 根据变量名生成示例值
      vars.forEach((v) => {
        switch (v) {
          case "story_text":
            exampleVars[v] = "夜幕降临，古城门在月光下显得格外肃穆...";
            break;
          case "aspect_ratio":
            exampleVars[v] = "16:9";
            break;
          case "character_name":
            exampleVars[v] = "李三";
            break;
          case "appearance":
            exampleVars[v] = "身高一米八，剑眉星目，面容冷峻";
            break;
          case "costume":
            exampleVars[v] = "一袭白色长袍，腰间佩玉";
            break;
          case "hair_style":
            exampleVars[v] = "黑色长发束起，银色发冠";
            break;
          case "personality":
            exampleVars[v] = "沉稳内敛，眼神锐利";
            break;
          case "scene_location":
            exampleVars[v] = "古城门前";
            break;
          case "scene_description":
            exampleVars[v] = "月光如水，城墙火把明灭，远处山峦叠嶂";
            break;
          case "prop_name":
            exampleVars[v] = "长剑";
            break;
          case "prop_description":
            exampleVars[v] = "锋利的长剑，剑柄缠绕红绳";
            break;
          case "related_character":
            exampleVars[v] = "李三";
            break;
          case "shot_number":
            exampleVars[v] = "1";
            break;
          case "camera":
            exampleVars[v] = "远景";
            break;
          case "camera_movement":
            exampleVars[v] = "缓慢推进";
            break;
          case "narration":
            exampleVars[v] = "夜幕降临，古城门在月光下显得格外肃穆，一个白衣身影缓缓走来";
            break;
          case "dialogue":
            exampleVars[v] = "李三：谁在那里？";
            break;
          case "character_desc":
            exampleVars[v] = "李三，身穿白色长袍，腰间佩玉，黑色长发束起，银色发冠";
            break;
          case "scene_desc":
            exampleVars[v] = "古城门前，月光如水，城墙火把明灭，远处山峦叠嶂";
            break;
          case "character_image":
            exampleVars[v] = "（已锁定角色图URL）";
            break;
          case "scene_image":
            exampleVars[v] = "（已锁定场景图URL）";
            break;
          case "prop_image":
            exampleVars[v] = "（已锁定道具图URL）";
            break;
          case "composite_image":
            exampleVars[v] = "（拼接图URL）";
            break;
          default:
            exampleVars[v] = `[${v}]`;
        }
      });
    } catch (e) {
      console.error("解析变量失败:", e);
    }

    // 替换提示词中的变量
    let preview = prompt.content;
    Object.entries(exampleVars).forEach(([key, value]) => {
      preview = preview.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
    });

    setPreviewContent({
      name: prompt.name,
      content: preview,
      variables: exampleVars,
    });
    setShowPreviewDialog(true);
  };

  const providerLabel = (p: string) => {
    switch (p) {
      case "volcano": return "火山引擎";
      case "relay": return "AI中转站";
      case "minimax": return "MiniMax海螺";
      case "suapi": return "速创API";
      default: return p;
    }
  };

  const purposeLabel = (p: string) => {
    switch (p) {
      case "script_parse": return "剧本解析";
      case "image_generation": return "图片生成";
      case "video_generation": return "视频生成";
      default: return p;
    }
  };

  const apiFormatLabel = (f: string) => {
    switch (f) {
      case "sora": return "Sora";
      case "openai_video": return "OpenAI Video (VEO)";
      case "minimax": return "MiniMax";
      default: return f;
    }
  };

  // 获取供应商的模型数量
  const getProviderModelCount = (providerId: string) => {
    return models.filter(m => m.provider === providerId).length;
  };

  // 检查供应商是否已配置 API Key
  const isProviderConfigured = (providerId: string) => {
    switch (providerId) {
      case "volcano": return !!settings.volcanoApiKey;
      case "relay": return !!settings.relayApiKey;
      case "minimax": return !!settings.minimaxApiKey;
      case "suapi": return !!settings.suapiApiKey;
      default: return false;
    }
  };

  // 获取供应商的 Base URL
  const getProviderBaseUrl = (providerId: string) => {
    switch (providerId) {
      case "volcano": return settings.volcanoBaseUrl;
      case "relay": return settings.relayBaseUrl;
      case "minimax": return settings.minimaxBaseUrl;
      case "suapi": return settings.suapiBaseUrl;
      default: return "";
    }
  };

  // 设置供应商的 Base URL
  const setProviderBaseUrl = (providerId: string, url: string) => {
    switch (providerId) {
      case "volcano": setSettings({ ...settings, volcanoBaseUrl: url }); break;
      case "relay": setSettings({ ...settings, relayBaseUrl: url }); break;
      case "minimax": setSettings({ ...settings, minimaxBaseUrl: url }); break;
      case "suapi": setSettings({ ...settings, suapiBaseUrl: url }); break;
    }
  };

  // 获取供应商的 API Key
  const getProviderApiKey = (providerId: string) => {
    switch (providerId) {
      case "volcano": return settings.volcanoApiKey;
      case "relay": return settings.relayApiKey;
      case "minimax": return settings.minimaxApiKey;
      case "suapi": return settings.suapiApiKey;
      default: return "";
    }
  };

  // 设置供应商的 API Key
  const setProviderApiKey = (providerId: string, key: string) => {
    switch (providerId) {
      case "volcano": setSettings({ ...settings, volcanoApiKey: key }); break;
      case "relay": setSettings({ ...settings, relayApiKey: key }); break;
      case "minimax": setSettings({ ...settings, minimaxApiKey: key }); break;
      case "suapi": setSettings({ ...settings, suapiApiKey: key }); break;
    }
  };

  // 获取供应商对应的 show/hide 状态
  const getShowKey = (providerId: string) => {
    switch (providerId) {
      case "volcano": return showVolcanoKey;
      case "relay": return showRelayKey;
      case "minimax": return showMinimaxKey;
      case "suapi": return showSuapiKey;
      default: return false;
    }
  };

  // 切换显示/隐藏 API Key
  const toggleShowKey = (providerId: string) => {
    switch (providerId) {
      case "volcano": setShowVolcanoKey(!showVolcanoKey); break;
      case "relay": setShowRelayKey(!showRelayKey); break;
      case "minimax": setShowMinimaxKey(!showMinimaxKey); break;
      case "suapi": setShowSuapiKey(!showSuapiKey); break;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
        <span className="ml-2 text-gray-500">加载全局设置...</span>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-6">全局设置</h1>

      {message && (
        <div className={`mb-4 p-3 rounded text-sm ${message.type === "success" ? "bg-green-50 text-green-700 border border-green-200" : "bg-red-50 text-red-700 border border-red-200"}`}>
          {message.text}
        </div>
      )}

      <div className="flex gap-6">
        {/* Left tabs */}
        <div className="w-48 space-y-1">
          <Button variant={activeTab === "models" ? "default" : "ghost"} className="w-full justify-start" onClick={() => setActiveTab("models")}>
            模型配置
          </Button>
          {PROMPT_TABS.map((t) => (
            <Button key={t.type} variant={activeTab === t.type ? "default" : "ghost"} className="w-full justify-start text-sm" onClick={() => setActiveTab(t.type)}>
              {t.label}
            </Button>
          ))}
        </div>

        {/* Right content */}
        <div className="flex-1 border rounded-lg p-6">
          {activeTab === "models" && (
            <div className="space-y-6">
              <h2 className="text-lg font-semibold">模型配置</h2>

              {/* 方案一：供应商概览卡片 */}
              <div className="bg-gradient-to-r from-slate-50 to-blue-50 border rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Server className="h-5 w-5 text-slate-600" />
                    <span className="font-semibold text-slate-700">已对接模型供应商</span>
                    <Badge variant="outline" className="ml-1">{PROVIDERS.length} 个</Badge>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-3">
                  {PROVIDERS.map((provider) => {
                    const configured = isProviderConfigured(provider.id);
                    const modelCount = getProviderModelCount(provider.id);
                    return (
                      <div
                        key={provider.id}
                        className={`relative p-3 rounded-lg border-2 transition-all ${
                          configured
                            ? "bg-white border-green-200 shadow-sm"
                            : "bg-gray-50 border-gray-200 opacity-70"
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-xl">{provider.icon}</span>
                            <span className={`font-medium ${configured ? "text-slate-800" : "text-slate-500"}`}>
                              {provider.name}
                            </span>
                          </div>
                          {configured ? (
                            <CheckCircle className="h-4 w-4 text-green-500" />
                          ) : (
                            <XCircle className="h-4 w-4 text-gray-400" />
                          )}
                        </div>
                        <div className="mt-2 text-xs">
                          <span className={configured ? "text-green-600" : "text-gray-400"}>
                            {configured ? "已配置" : "未配置"}
                          </span>
                          {modelCount > 0 && (
                            <span className="ml-2 text-slate-500">
                              · {modelCount} 个模型
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 方案三：每个供应商卡片包含 API Key + 模型列表 */}
              {PROVIDERS.map((provider) => {
                const providerModels = models.filter(m => m.provider === provider.id);
                const isMinimax = provider.id === "minimax";
                const isSuapi = provider.id === "suapi";

                return (
                  <div key={provider.id} className={`space-y-3 p-4 border rounded-lg ${
                    isMinimax ? "bg-blue-50/30" : isSuapi ? "bg-green-50/30" : "bg-white"
                  }`}>
                    {/* 卡片头部 */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{provider.icon}</span>
                        <h3 className="font-medium">{provider.name}</h3>
                        {provider.badge && (
                          <Badge variant="secondary" className="text-xs">{provider.badge}</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {isProviderConfigured(provider.id) ? (
                          <Badge variant="outline" className="text-green-600 border-green-300 bg-green-50">
                            <CheckCircle className="h-3 w-3 mr-1" />已配置
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-gray-400">
                            <XCircle className="h-3 w-3 mr-1" />未配置
                          </Badge>
                        )}
                      </div>
                    </div>

                    {/* 描述 */}
                    <p className="text-xs text-gray-500">{provider.description}</p>

                    {/* 已对接模型选择 */}
                    {providerModels.length > 0 && (
                      <div className="flex gap-2 items-center">
                        <Label className="text-xs whitespace-nowrap">已对接模型：</Label>
                        <Select
                          value={selectedModelPerProvider[provider.id] || ""}
                          onValueChange={(value) => setSelectedModelPerProvider(prev => ({ ...prev, [provider.id]: value }))}
                        >
                          <SelectTrigger className="flex-1 h-8">
                            <SelectValue placeholder="选择已对接的模型" />
                          </SelectTrigger>
                          <SelectContent>
                            {providerModels.map((m) => (
                              <SelectItem key={m.id} value={m.id}>
                                <span className="font-mono text-xs">{m.name}</span>
                                <span className="text-gray-400 text-xs ml-2">({purposeLabel(m.purpose)})</span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {/* API Key 配置 */}
                    <div className="grid grid-cols-2 gap-4 pt-2">
                      <div className="space-y-2">
                        <Label className="text-xs">API Key</Label>
                        <div className="flex gap-2">
                          <Input
                            type={getShowKey(provider.id) ? "text" : "password"}
                            value={getProviderApiKey(provider.id)}
                            placeholder={provider.id === "minimax" ? "在 platform.minimaxi.com 获取" : provider.id === "suapi" ? "在速创API官网获取" : ""}
                            onChange={(e) => setProviderApiKey(provider.id, e.target.value)}
                          />
                          <Button variant="outline" size="icon" onClick={() => toggleShowKey(provider.id)}>
                            {getShowKey(provider.id) ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs">Base URL</Label>
                        <Input
                          value={getProviderBaseUrl(provider.id)}
                          onChange={(e) => setProviderBaseUrl(provider.id, e.target.value)}
                        />
                      </div>
                    </div>

                    {/* 该供应商的模型列表 */}
                    <div className="pt-3 border-t mt-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium">已配置模型 ({providerModels.length})</span>
                      </div>
                      {providerModels.length > 0 ? (
                        <div className="border rounded-md overflow-hidden">
                          <table className="w-full text-sm">
                            <thead className="bg-gray-50 border-b">
                              <tr>
                                <th className="text-left px-3 py-2">模型名称</th>
                                <th className="text-left px-3 py-2">用途</th>
                                <th className="text-left px-3 py-2">接口格式</th>
                                <th className="text-right px-3 py-2">操作</th>
                              </tr>
                            </thead>
                            <tbody>
                              {providerModels.map((m) => (
                                <tr key={m.id} className="border-b">
                                  <td className="px-3 py-2 font-mono text-xs">{m.name}</td>
                                  <td className="px-3 py-2">{purposeLabel(m.purpose)}</td>
                                  <td className="px-3 py-2 text-xs">
                                    {m.purpose === "video_generation" ? apiFormatLabel(m.apiFormat) : <span className="text-gray-400">—</span>}
                                  </td>
                                  <td className="px-3 py-2 text-right">
                                    <Button variant="ghost" size="sm" onClick={() => deleteModel(m.id)}>
                                      <Trash2 className="h-3 w-3 text-red-500" />
                                    </Button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="text-xs text-gray-400 py-2 text-center border border-dashed rounded">
                          暂无模型，请点击下方添加
                        </div>
                      )}

                      {/* 添加模型到该供应商 */}
                      <div className="mt-3 flex gap-2 items-end flex-wrap">
                        <div className="hidden">
                          {/* 隐藏的供应商选择，始终选择当前供应商 */}
                          <Select value={provider.id} onValueChange={() => {}}>
                            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value={provider.id}>{provider.name}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex-1 min-w-[200px]">
                          <Label className="text-xs">模型名称</Label>
                          <Input
                            value={newModelName}
                            onChange={(e) => setNewModelName(e.target.value)}
                            placeholder={provider.id === "minimax" ? "如 MiniMax-Hailuo-2.3-Fast" : provider.id === "suapi" ? "如 google/veo-3.1-pro" : "如 doubao-seed-1-6-251015"}
                          />
                        </div>
                        <div>
                          <Label className="text-xs">用途</Label>
                          <Select value={newModelPurpose} onValueChange={setNewModelPurpose}>
                            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {provider.purposes.includes("script_parse") && (
                                <SelectItem value="script_parse">剧本解析</SelectItem>
                              )}
                              {provider.purposes.includes("image_generation") && (
                                <SelectItem value="image_generation">图片生成</SelectItem>
                              )}
                              {provider.purposes.includes("video_generation") && (
                                <SelectItem value="video_generation">视频生成</SelectItem>
                              )}
                            </SelectContent>
                          </Select>
                        </div>
                        {newModelPurpose === "video_generation" && (
                          <div>
                            <Label className="text-xs">接口格式</Label>
                            <Select value={newModelApiFormat} onValueChange={setNewModelApiFormat}>
                              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="sora">Sora (中转站)</SelectItem>
                                <SelectItem value="openai_video">OpenAI Video (VEO)</SelectItem>
                                <SelectItem value="minimax">MiniMax (海螺)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                        <Button
                          onClick={async () => {
                            if (!newModelName.trim()) return;
                            setNewModelProvider(provider.id);
                            await addModel();
                          }}
                          size="sm"
                          className="gap-1"
                        >
                          <Plus className="h-3 w-3" />
                          添加到 {provider.name}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* 视频生成默认参数 */}
              <div className="space-y-3 p-4 border rounded-lg border-dashed">
                <h3 className="font-medium">视频生成默认参数</h3>
                <p className="text-xs text-gray-500">
                  适用于 MiniMax 海螺模型。时长和分辨率影响生成费用，请根据需求选择。
                </p>
                <div className="flex gap-4">
                  <div className="space-y-2">
                    <Label>默认视频时长</Label>
                    <Select
                      value={String(settings.defaultVideoDuration)}
                      onValueChange={(v) => setSettings({ ...settings, defaultVideoDuration: parseInt(v) })}
                    >
                      <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="6">6秒</SelectItem>
                        <SelectItem value="10">10秒</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>默认视频分辨率</Label>
                    <Select
                      value={settings.defaultVideoResolution}
                      onValueChange={(v) => setSettings({ ...settings, defaultVideoResolution: v })}
                    >
                      <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="512P">512P (最便宜，仅Hailuo-02)</SelectItem>
                        <SelectItem value="768P">768P (推荐，性价比高)</SelectItem>
                        <SelectItem value="1080P">1080P (高清，仅6秒)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {/* 费用参考 */}
                <div className="mt-2 text-xs text-gray-500 bg-gray-50 rounded p-2">
                  <p className="font-medium mb-1">费用参考 (MiniMax 按量计费):</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                    <span>Hailuo-2.3-Fast 768P/6s</span><span className="text-right">¥1.35/条</span>
                    <span>Hailuo-2.3-Fast 768P/10s</span><span className="text-right">¥2.25/条</span>
                    <span>Hailuo-2.3-Fast 1080P/6s</span><span className="text-right">¥2.31/条</span>
                    <span>Hailuo-02 512P/6s</span><span className="text-right">¥0.60/条</span>
                    <span>Hailuo-02 512P/10s</span><span className="text-right">¥1.00/条</span>
                    <span>Hailuo-2.3 768P/6s</span><span className="text-right">¥2.00/条</span>
                    <span>Hailuo-2.3 768P/10s</span><span className="text-right">¥4.00/条</span>
                  </div>
                </div>
              </div>

              <Button onClick={saveSettings} disabled={saving} className="gap-2">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                保存配置
              </Button>

              {/* Models list */}
              <div className="space-y-3 pt-4 border-t">
                <h3 className="font-medium">已配置模型</h3>
                <div className="border rounded-md overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="text-left px-3 py-2">服务商</th>
                        <th className="text-left px-3 py-2">模型名称</th>
                        <th className="text-left px-3 py-2">用途</th>
                        <th className="text-left px-3 py-2">接口格式</th>
                        <th className="text-right px-3 py-2">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {models.map((m) => (
                        <tr key={m.id} className="border-b">
                          <td className="px-3 py-2"><Badge variant="outline">{providerLabel(m.provider)}</Badge></td>
                          <td className="px-3 py-2 font-mono text-xs">{m.name}</td>
                          <td className="px-3 py-2">{purposeLabel(m.purpose)}</td>
                          <td className="px-3 py-2 text-xs">{m.purpose === "video_generation" ? apiFormatLabel(m.apiFormat) : <span className="text-gray-400">—</span>}</td>
                          <td className="px-3 py-2 text-right">
                            <Button variant="ghost" size="sm" onClick={() => deleteModel(m.id)}>
                              <Trash2 className="h-3 w-3 text-red-500" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Add model */}
                <div className="flex gap-2 items-end flex-wrap">
                  <div>
                    <Label className="text-xs">服务商</Label>
                    <Select value={newModelProvider} onValueChange={(v) => {
                      setNewModelProvider(v);
                      // 自动设置合理的 apiFormat
                      if (v === "minimax") setNewModelApiFormat("minimax");
                      else if (v === "relay") setNewModelApiFormat("sora");
                    }}>
                      <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="volcano">火山引擎</SelectItem>
                        <SelectItem value="relay">AI中转站</SelectItem>
                        <SelectItem value="minimax">MiniMax海螺</SelectItem>
                        <SelectItem value="suapi">速创API</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex-1 min-w-[200px]">
                    <Label className="text-xs">模型名称</Label>
                    <Input value={newModelName} onChange={(e) => setNewModelName(e.target.value)}
                      placeholder={newModelProvider === "minimax" ? "如 MiniMax-Hailuo-2.3-Fast" : newModelProvider === "suapi" ? "如 google/veo-3.1-pro" : "如 doubao-seed-1-6-251015"} />
                  </div>
                  <div>
                    <Label className="text-xs">用途</Label>
                    <Select value={newModelPurpose} onValueChange={setNewModelPurpose}>
                      <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="script_parse">剧本解析</SelectItem>
                        <SelectItem value="image_generation">图片生成</SelectItem>
                        <SelectItem value="video_generation">视频生成</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {newModelPurpose === "video_generation" && (
                    <div>
                      <Label className="text-xs">接口格式</Label>
                      <Select value={newModelApiFormat} onValueChange={setNewModelApiFormat}>
                        <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="sora">Sora (中转站)</SelectItem>
                          <SelectItem value="openai_video">OpenAI Video (VEO)</SelectItem>
                          <SelectItem value="minimax">MiniMax (海螺)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <Button onClick={addModel} size="sm" className="gap-1"><Plus className="h-3 w-3" />添加</Button>
                </div>
              </div>
            </div>
          )}

          {/* Prompt template tabs */}
          {PROMPT_TABS.map((tab) => {
            if (activeTab !== tab.type) return null;
            const prompt = prompts.find((p) => p.type === tab.type);
            if (!prompt) return <div key={tab.type} className="text-gray-500">未找到 {tab.label} 模板</div>;
            const vars: string[] = JSON.parse(prompt.variables || "[]");

            return (
              <div key={tab.type} className="space-y-4">
                <h2 className="text-lg font-semibold">{tab.label}</h2>
                <div className="space-y-2">
                  <Label>提示词名称</Label>
                  <Input value={prompt.name} onChange={(e) => updatePromptField(tab.type, "name", e.target.value)} />
                </div>
                <div>
                  <Label className="mb-1">可用变量（点击插入）</Label>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {vars.map((v) => (
                      <Badge key={v} variant="secondary" className="cursor-pointer hover:bg-blue-100 text-xs"
                        onClick={() => {
                          const ta = document.getElementById(`prompt-${tab.type}`) as HTMLTextAreaElement;
                          if (ta) {
                            const start = ta.selectionStart;
                            const end = ta.selectionEnd;
                            const text = prompt.content;
                            const inserted = `{{${v}}}`;
                            updatePromptField(tab.type, "content", text.substring(0, start) + inserted + text.substring(end));
                          }
                        }}>
                        {`{{${v}}}`}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>提示词内容</Label>
                  <Textarea id={`prompt-${tab.type}`} rows={20} className="font-mono text-sm"
                    value={prompt.content}
                    onChange={(e) => updatePromptField(tab.type, "content", e.target.value)} />
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => previewPromptVariables(tab.type)} className="gap-2">
                    <Eye className="h-4 w-4" />
                    预览变量效果
                  </Button>
                  <Button onClick={() => savePrompt(tab.type)} disabled={saving} className="gap-2">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    保存提示词
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 预览变量效果弹窗 */}
      <Dialog open={showPreviewDialog} onOpenChange={setShowPreviewDialog}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>提示词预览 - {previewContent?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-gray-500">以下是用示例数据替换变量后的最终提示词效果：</p>

            {/* 示例变量表格 */}
            {previewContent && (
              <>
                <div className="border rounded-md overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="text-left px-3 py-2">变量名</th>
                        <th className="text-left px-3 py-2">示例值</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(previewContent.variables).map(([key, value]) => (
                        <tr key={key} className="border-b">
                          <td className="px-3 py-2 font-mono text-xs text-blue-600">{`{{${key}}}`}</td>
                          <td className="px-3 py-2 text-xs">{value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* 替换后的提示词 */}
                <div>
                  <h4 className="text-sm font-medium mb-2">替换后的提示词：</h4>
                  <pre className="text-xs font-mono bg-gray-50 p-4 rounded border overflow-auto whitespace-pre-wrap max-h-80">
                    {previewContent.content}
                  </pre>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPreviewDialog(false)}>关闭</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
