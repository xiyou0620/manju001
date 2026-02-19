"use client";

import { useState } from "react";
import { Plus, FileText, Pencil, Trash2, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { Chapter } from "@/lib/mock-data";

interface ChapterListProps {
  chapters: Chapter[];
  activeChapterId: string;
  onSelect: (id: string) => void;
}

export default function ChapterList({ chapters, activeChapterId, onSelect }: ChapterListProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newRatio, setNewRatio] = useState("16:9");

  return (
    <div className="w-56 border-r bg-gray-50/50 flex flex-col">
      <div className="p-3">
        <Button
          variant="outline"
          size="sm"
          className="w-full gap-1"
          onClick={() => setShowCreate(true)}
        >
          <Plus className="h-3 w-3" />
          新建章节
        </Button>
      </div>

      <div className="flex-1 overflow-auto px-2 pb-3 space-y-1">
        {chapters.map((ch) => (
          <div
            key={ch.id}
            role="button"
            tabIndex={0}
            onClick={() => onSelect(ch.id)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSelect(ch.id); }}
            className={`w-full text-left rounded-lg p-3 transition-colors group cursor-pointer ${
              activeChapterId === ch.id
                ? "bg-primary text-primary-foreground"
                : "hover:bg-gray-100"
            }`}
          >
            <div className="flex items-center gap-2">
              <GripVertical className={`h-3 w-3 opacity-0 group-hover:opacity-40 cursor-grab ${
                activeChapterId === ch.id ? "text-primary-foreground" : ""
              }`} />
              <FileText className="h-4 w-4 flex-shrink-0" />
              <span className="text-sm font-medium truncate">{ch.title}</span>
            </div>
            <div className={`flex items-center gap-2 mt-1 ml-7 text-xs ${
              activeChapterId === ch.id ? "text-primary-foreground/80" : "text-muted-foreground"
            }`}>
              <span>{ch.aspectRatio}</span>
              <span>·</span>
              <span>{ch.shots.length} 分镜</span>
            </div>
            {/* Hover actions */}
            {activeChapterId === ch.id && (
              <div className="flex items-center gap-1 mt-2 ml-7">
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-6 text-xs gap-1 bg-white/20 hover:bg-white/30 text-primary-foreground"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Pencil className="h-3 w-3" />
                  编辑
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-6 text-xs gap-1 bg-white/20 hover:bg-white/30 text-primary-foreground"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Trash2 className="h-3 w-3" />
                  删除
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Create Chapter Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>新建章节</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>章节标题 <span className="text-red-500">*</span></Label>
              <Input
                placeholder="如：第一章"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>画面尺寸 <span className="text-red-500">*</span></Label>
              <RadioGroup value={newRatio} onValueChange={setNewRatio}>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="16:9" id="r169" />
                  <Label htmlFor="r169" className="cursor-pointer">
                    16:9（横屏）
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="9:16" id="r916" />
                  <Label htmlFor="r916" className="cursor-pointer">
                    9:16（竖屏）
                  </Label>
                </div>
              </RadioGroup>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>取消</Button>
            <Button disabled={!newTitle.trim()} onClick={() => setShowCreate(false)}>创建</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
