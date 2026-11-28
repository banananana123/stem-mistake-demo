"use client";

import React, { useState } from "react";
import { X, Printer, Copy, Check } from "lucide-react";
import { TopicStudyNotes } from "@/lib/types";
import { MathMarkdown } from "./math-markdown";

interface TopicNotesModalProps {
  notes: TopicStudyNotes | null;
  onClose: () => void;
}

export function TopicNotesModal({ notes, onClose }: TopicNotesModalProps) {
  const [copied, setCopied] = useState(false);

  if (!notes) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(notes.notes_markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 print:static print:bg-white print:p-0">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl print:max-h-none print:border-none print:shadow-none">
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 print:hidden">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              ✨ 考前衝刺講義：{notes.topic_name} ({notes.subject})
            </h3>
            <p className="text-xs text-zinc-500">
              已聚合 {notes.question_count} 道歷史錯題與關聯電子書教材精華
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "已複製 Markdown" : "複製 Markdown"}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
            >
              <Printer className="h-3.5 w-3.5" />
              列印 / 匯出 PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 md:p-8 print:overflow-visible">
          <MathMarkdown content={notes.notes_markdown} />
        </div>
      </div>
    </div>
  );
}
