"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Camera, Video, Search, Combine, X, RotateCcw, ExternalLink, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface Task {
  id: string;
  type: string;
  status: string;
  progress: number;
  model: string | null;
  projectId: string | null;
  chapterId: string | null;
  targetId: string | null;
  targetType: string | null;
  requestParams: string | null;
  responseData: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

interface TaskSummary {
  processing: number;
  completed: number;
  failed: number;
  pending: number;
}

interface TaskProgressPanelProps {
  onClose: () => void;
  onSummaryUpdate?: (summary: TaskSummary) => void;
}

const typeIcons: Record<string, React.ReactNode> = {
  image_generation: <Camera className="h-4 w-4 text-blue-500" />,
  video_generation: <Video className="h-4 w-4 text-purple-500" />,
  script_parse: <Search className="h-4 w-4 text-green-500" />,
  composite: <Combine className="h-4 w-4 text-orange-500" />,
};

const typeLabels: Record<string, string> = {
  image_generation: "图片生成",
  video_generation: "视频生成",
  script_parse: "剧本解析",
  composite: "拼接合成",
};

const targetTypeLabels: Record<string, string> = {
  character: "角色",
  scene: "场景",
  prop: "道具",
  shot: "分镜",
};

function formatElapsed(startedAt: string | null): string {
  if (!startedAt) return "";
  const start = new Date(startedAt).getTime();
  const now = Date.now();
  const seconds = Math.floor((now - start) / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${minutes}m${secs}s`;
}

export default function TaskProgressPanel({ onClose, onSummaryUpdate }: TaskProgressPanelProps) {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [summary, setSummary] = useState<TaskSummary>({ processing: 0, completed: 0, failed: 0, pending: 0 });
  const [loading, setLoading] = useState(true);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [retryingTaskId, setRetryingTaskId] = useState<string | null>(null);

  const fetchTasks = useCallback(async () => {
    try {
      const res = await fetch("/api/tasks");
      const data = await res.json();
      if (data.tasks) setTasks(data.tasks);
      if (data.summary) {
        setSummary(data.summary);
        onSummaryUpdate?.(data.summary);
      }
    } catch (err) {
      console.error("获取任务列表失败:", err);
    } finally {
      setLoading(false);
    }
  }, [onSummaryUpdate]);

  useEffect(() => {
    fetchTasks();
    // 有进行中的任务时，每 5 秒刷新一次
    const interval = setInterval(fetchTasks, 5000);
    return () => clearInterval(interval);
  }, [fetchTasks]);

  const clearFinished = async () => {
    try {
      await fetch("/api/tasks", { method: "DELETE" });
      fetchTasks();
    } catch (err) {
      console.error("清除任务失败:", err);
    }
  };

  // 删除指定任务（用于删除卡住的任务）
  const deleteTask = async (taskId: string) => {
    if (!confirm("确定要删除这个任务吗？")) return;
    try {
      await fetch(`/api/tasks?taskId=${taskId}`, { method: "DELETE" });
      fetchTasks();
    } catch (err) {
      console.error("删除任务失败:", err);
    }
  };

  // 跳转到对应的项目/章节
  const navigateToTask = (task: Task) => {
    if (task.projectId) {
      // 跳转到项目工作台
      const url = `/projects/${task.projectId}`;
      if (task.chapterId) {
        // 可以扩展为跳转到具体章节和Tab
        router.push(url);
      } else {
        router.push(url);
      }
      onClose();
    }
  };

  // 重试失败的任务
  const retryTask = async (task: Task) => {
    if (!task.projectId || !task.chapterId || !task.targetId) {
      alert("该任务无法重试，缺少必要信息");
      return;
    }

    setRetryingTaskId(task.id);
    try {
      let retrySuccess = false;

      switch (task.type) {
        case "image_generation":
          // 根据targetType调用不同的生成接口
          if (task.targetType === "character" || task.targetType === "scene" || task.targetType === "prop") {
            const res = await fetch("/api/generate/image", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                targetType: task.targetType,
                targetId: task.targetId,
                chapterId: task.chapterId,
              }),
            });
            const data = await res.json();
            if (!data.success) {
              alert(`重试失败: ${data.error}`);
              return;
            }
            retrySuccess = true;
          }
          break;
        case "video_generation":
          if (task.targetType === "shot") {
            const res = await fetch("/api/generate/video", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ shotId: task.targetId }),
            });
            const data = await res.json();
            if (!data.success) {
              alert(`重试失败: ${data.error}`);
              return;
            }
            retrySuccess = true;
          }
          break;
        case "composite":
          if (task.targetType === "shot") {
            const res = await fetch("/api/generate/composite-image", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ shotId: task.targetId }),
            });
            const data = await res.json();
            if (!data.success) {
              alert(`重试失败: ${data.error}`);
              return;
            }
            retrySuccess = true;
          }
          break;
        default:
          alert(`不支持重试任务类型: ${task.type}`);
          return;
      }

      if (retrySuccess) {
        // 删除旧任务
        await fetch(`/api/tasks?taskId=${task.id}`, { method: "DELETE" });
        fetchTasks();
      }
    } catch (err) {
      console.error("重试失败:", err);
      alert(`重试失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setRetryingTaskId(null);
    }
  };

  const getTaskDescription = (task: Task) => {
    const typeName = typeLabels[task.type] || task.type;
    const targetName = task.targetType ? targetTypeLabels[task.targetType] || task.targetType : "";
    return `${typeName}${targetName ? ` - ${targetName}` : ""}`;
  };

  return (
    <>
      <div className="fixed top-14 right-0 w-[520px] max-h-[70vh] bg-white border-l border-b rounded-bl-lg shadow-xl z-40 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b bg-gray-50">
          <div className="flex items-center gap-4 text-sm">
            <span>进行中: <span className="font-semibold text-blue-600">{summary.processing}</span></span>
            <span>已完成: <span className="font-semibold text-green-600">{summary.completed}</span></span>
            <span>失败: <span className="font-semibold text-red-600">{summary.failed}</span></span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={clearFinished}>
              全部清除
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Task List */}
        <div className="flex-1 overflow-auto p-3 space-y-3">
          {loading && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
              <span className="ml-2 text-sm text-gray-400">加载中...</span>
            </div>
          )}

          {!loading && tasks.length === 0 && (
            <div className="text-center py-8 text-gray-400 text-sm">暂无任务记录</div>
          )}

          {tasks.map((task) => (
            <div
              key={task.id}
              className={`border rounded-lg p-3 ${
                task.status === "failed" ? "border-red-200 bg-red-50/50" :
                task.status === "completed" ? "border-green-200 bg-green-50/50" :
                "border-blue-200 bg-blue-50/50"
              }`}
            >
              <div className="flex items-start gap-2">
                <div className="mt-0.5">{typeIcons[task.type] || <Camera className="h-4 w-4 text-gray-400" />}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm">{getTaskDescription(task)}</span>
                    <Badge
                      variant={task.status === "processing" ? "default" : task.status === "completed" ? "secondary" : "destructive"}
                      className="text-xs"
                    >
                      {task.status === "processing" ? "进行中" : task.status === "completed" ? "已完成" : "失败"}
                    </Badge>
                  </div>

                  {task.model && (
                    <p className="text-xs text-muted-foreground mt-0.5">模型: {task.model}</p>
                  )}

                  {task.status === "processing" && (
                    <div className="mt-2 flex items-center gap-3">
                      <Progress value={task.progress} className="flex-1 h-2" />
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {task.progress}% · {formatElapsed(task.startedAt)}
                      </span>
                    </div>
                  )}

                  {task.status === "completed" && task.startedAt && task.completedAt && (
                    <p className="text-xs text-green-600 mt-1">
                      耗时: {Math.round((new Date(task.completedAt).getTime() - new Date(task.startedAt).getTime()) / 1000)}s
                    </p>
                  )}

                  {task.status === "failed" && task.errorMessage && (
                    <p className="text-xs text-red-600 mt-1 line-clamp-2">错误: {task.errorMessage}</p>
                  )}

                  <div className="flex items-center gap-2 mt-2">
                    {/* 跳转到项目按钮 */}
                    {task.projectId && (
                      <Button variant="ghost" size="sm" className="h-6 text-xs gap-1" onClick={() => navigateToTask(task)}>
                        <ExternalLink className="h-3 w-3" /> 查看详情
                      </Button>
                    )}
                    {/* 重试按钮 - 仅失败的任务 */}
                    {task.status === "failed" && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 text-xs gap-1 text-blue-600"
                        onClick={() => retryTask(task)}
                        disabled={retryingTaskId === task.id}
                      >
                        {retryingTaskId === task.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3 w-3" />
                        )}
                        重试
                      </Button>
                    )}
                    {/* 删除按钮 - 用于卡住的任务 */}
                    {(task.status === "processing" || task.status === "pending") && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 text-xs gap-1 text-red-500"
                        onClick={() => deleteTask(task.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                        删除
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 任务详情弹窗 */}
      <Dialog open={!!detailTask} onOpenChange={(o) => { if (!o) setDetailTask(null); }}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>任务详情 — {detailTask && getTaskDescription(detailTask)}</DialogTitle>
          </DialogHeader>
          {detailTask && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-gray-400">任务ID:</span> <span className="font-mono text-xs">{detailTask.id}</span></div>
                <div><span className="text-gray-400">状态:</span> <Badge variant={detailTask.status === "completed" ? "secondary" : detailTask.status === "failed" ? "destructive" : "default"} className="text-xs ml-1">{detailTask.status}</Badge></div>
                <div><span className="text-gray-400">模型:</span> {detailTask.model || "—"}</div>
                <div><span className="text-gray-400">进度:</span> {detailTask.progress}%</div>
                <div><span className="text-gray-400">目标类型:</span> {detailTask.targetType ? targetTypeLabels[detailTask.targetType] || detailTask.targetType : "—"}</div>
                <div><span className="text-gray-400">目标ID:</span> <span className="font-mono text-xs">{detailTask.targetId || "—"}</span></div>
                <div><span className="text-gray-400">开始时间:</span> {detailTask.startedAt ? new Date(detailTask.startedAt).toLocaleString() : "—"}</div>
                <div><span className="text-gray-400">完成时间:</span> {detailTask.completedAt ? new Date(detailTask.completedAt).toLocaleString() : "—"}</div>
              </div>

              {detailTask.errorMessage && (
                <div>
                  <h4 className="text-sm font-medium mb-1 text-red-600">错误信息</h4>
                  <pre className="text-xs bg-red-50 rounded p-3 whitespace-pre-wrap">{detailTask.errorMessage}</pre>
                </div>
              )}

              {detailTask.requestParams && (
                <div>
                  <h4 className="text-sm font-medium mb-1">请求参数</h4>
                  <pre className="text-xs bg-gray-50 rounded p-3 overflow-auto whitespace-pre-wrap max-h-60">
                    {(() => { try { return JSON.stringify(JSON.parse(detailTask.requestParams!), null, 2); } catch { return detailTask.requestParams; } })()}
                  </pre>
                </div>
              )}

              {detailTask.responseData && (
                <div>
                  <h4 className="text-sm font-medium mb-1">响应数据</h4>
                  <pre className="text-xs bg-gray-50 rounded p-3 overflow-auto whitespace-pre-wrap max-h-60">
                    {(() => { try { return JSON.stringify(JSON.parse(detailTask.responseData!), null, 2); } catch { return detailTask.responseData; } })()}
                  </pre>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
