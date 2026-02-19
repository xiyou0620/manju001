"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Film, Settings, ListVideo, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useState, useEffect, useCallback } from "react";
import TaskProgressPanel from "@/components/task-progress/TaskProgressPanel";

export default function Navbar() {
  const pathname = usePathname();
  const [showTaskPanel, setShowTaskPanel] = useState(false);
  const [taskCount, setTaskCount] = useState(0);

  const fetchTaskCount = useCallback(async () => {
    try {
      const res = await fetch("/api/tasks?limit=1");
      const data = await res.json();
      if (data.summary) {
        setTaskCount(data.summary.processing || 0);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchTaskCount();
    const interval = setInterval(fetchTaskCount, 10000); // 每10秒检查
    return () => clearInterval(interval);
  }, [fetchTaskCount]);

  const handleSummaryUpdate = useCallback((summary: { processing: number; completed: number; failed: number }) => {
    setTaskCount(summary.processing);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-50 w-full border-b bg-white">
        <div className="flex h-14 items-center px-6">
          {/* Logo */}
          <Link href="/projects" className="flex items-center gap-2 mr-8">
            <Film className="h-6 w-6 text-primary" />
            <span className="font-bold text-lg">剧本解析系统</span>
          </Link>

          {/* Navigation */}
          <nav className="flex items-center gap-1">
            <Link href="/projects">
              <Button
                variant={pathname === "/projects" || pathname === "/" ? "secondary" : "ghost"}
                size="sm"
                className="gap-2"
              >
                <ListVideo className="h-4 w-4" />
                剧本列表
              </Button>
            </Link>
            <Link href="/settings">
              <Button
                variant={pathname === "/settings" ? "secondary" : "ghost"}
                size="sm"
                className="gap-2"
              >
                <Settings className="h-4 w-4" />
                全局设置
              </Button>
            </Link>
          </nav>

          {/* Right side - Task Progress */}
          <div className="ml-auto">
            <Button
              variant="ghost"
              size="sm"
              className="gap-2 relative"
              onClick={() => setShowTaskPanel(!showTaskPanel)}
            >
              <Bell className="h-4 w-4" />
              任务进度
              {taskCount > 0 && (
                <Badge variant="destructive" className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs">
                  {taskCount}
                </Badge>
              )}
            </Button>
          </div>
        </div>
      </header>

      {/* Task Progress Panel */}
      {showTaskPanel && (
        <TaskProgressPanel
          onClose={() => setShowTaskPanel(false)}
          onSummaryUpdate={handleSummaryUpdate}
        />
      )}
    </>
  );
}
