"use client";

import React, { useState, useEffect } from "react";
import { Eraser, Sparkles, Columns, Image as ImageIcon, Loader2 } from "lucide-react";
import { QuestionDiagram } from "@/lib/types";
import { api, getMediaUrl } from "@/lib/api";

interface DiagramViewerProps {
  questionId: number;
  diagram: QuestionDiagram;
  activeRecallMode: boolean;
  demoMode: boolean;
  adminPin: string | null;
  onRequirePin: (callback: (pin: string) => void) => void;
  onDiagramUpdated: (updatedDiagram: QuestionDiagram) => void;
}

export function DiagramViewer({
  questionId,
  diagram,
  activeRecallMode,
  demoMode,
  adminPin,
  onRequirePin,
  onDiagramUpdated,
}: DiagramViewerProps) {
  const [viewMode, setViewMode] = useState<"original" | "cleaned" | "compare">("original");
  const [loadingMode, setLoadingMode] = useState<"opencv_color_filter" | "ai_inpaint" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // In Active Recall Mode, prioritize showing cleaned diagram if it exists
  useEffect(() => {
    if (activeRecallMode && diagram.cleaned_img_path) {
      setViewMode("cleaned");
    } else if (!activeRecallMode) {
      setViewMode(diagram.cleaned_img_path ? "cleaned" : "original");
    }
  }, [activeRecallMode, diagram.cleaned_img_path]);

  const executeClean = async (mode: "opencv_color_filter" | "ai_inpaint", pinOverride?: string) => {
    setLoadingMode(mode);
    setErrorMsg(null);
    try {
      const res = await api.cleanDiagram(questionId, {
        diagram_id: diagram.id,
        mode,
        admin_pin: pinOverride ?? adminPin,
      });
      onDiagramUpdated({
        ...diagram,
        cleaned_img_path: res.cleaned_img_path,
        cleaning_method: res.cleaning_method as "opencv_color_filter" | "ai_inpaint",
      });
      setViewMode("cleaned");
    } catch (err: unknown) {
      const e = err as Error & { status?: number };
      if (e.status === 403) {
        onRequirePin((pin) => executeClean(mode, pin));
      } else {
        setErrorMsg(e.message || "擦除失敗");
      }
    } finally {
      setLoadingMode(null);
    }
  };

  const handleCleanClick = (mode: "opencv_color_filter" | "ai_inpaint") => {
    if (mode === "ai_inpaint" && demoMode && !adminPin) {
      onRequirePin((pin) => executeClean(mode, pin));
      return;
    }
    executeClean(mode);
  };

  const origUrl = getMediaUrl(diagram.original_img_path);
  const cleanUrl = getMediaUrl(diagram.cleaned_img_path);

  return (
    <div className="my-3 rounded-lg border border-zinc-200 bg-zinc-50/50 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-500">
          {diagram.caption || "題目科學插圖"}
        </span>

        {diagram.cleaned_img_path && (
          <div className="inline-flex rounded-md border border-zinc-200 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("original")}
              className={`rounded px-2 py-0.5 font-medium transition ${
                viewMode === "original"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              原圖
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cleaned")}
              className={`rounded px-2 py-0.5 font-medium transition ${
                viewMode === "cleaned"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              淨化圖
            </button>
            <button
              type="button"
              onClick={() => setViewMode("compare")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition ${
                viewMode === "compare"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <Columns className="h-3 w-3" />
              對比
            </button>
          </div>
        )}
      </div>

      {/* Image Display Area */}
      {viewMode === "compare" && cleanUrl ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded border border-zinc-200 bg-white p-2">
            <div className="mb-1 text-[11px] font-medium text-zinc-400">原始插圖 (含筆跡)</div>
            <img
              src={origUrl}
              alt="Original Diagram"
              className="mx-auto max-h-64 w-auto object-contain"
            />
          </div>
          <div className="rounded border border-zinc-200 bg-white p-2">
            <div className="mb-1 text-[11px] font-medium text-emerald-600">
              擦除筆跡後 ({diagram.cleaning_method === "ai_inpaint" ? "AI 深度修復" : "OpenCV 濾除"})
            </div>
            <img
              src={cleanUrl}
              alt="Cleaned Diagram"
              className="mx-auto max-h-64 w-auto object-contain"
            />
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center rounded border border-zinc-200 bg-white p-3">
          {viewMode === "cleaned" && cleanUrl ? (
            <img
              src={cleanUrl}
              alt="Cleaned Diagram"
              className="max-h-72 w-auto object-contain"
            />
          ) : (
            <img
              src={origUrl}
              alt="Original Diagram"
              className="max-h-72 w-auto object-contain"
            />
          )}
        </div>
      )}

      {/* Action Bar */}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleCleanClick("opencv_color_filter")}
          disabled={loadingMode !== null}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-50"
        >
          {loadingMode === "opencv_color_filter" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Eraser className="h-3.5 w-3.5 text-zinc-600" />
          )}
          🧹 快速濾除紅藍筆跡 (OpenCV)
        </button>

        <button
          type="button"
          onClick={() => handleCleanClick("ai_inpaint")}
          disabled={loadingMode !== null}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-900 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {loadingMode === "ai_inpaint" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          ✨ AI 深度擦除鉛筆輔助線
        </button>

        {!diagram.cleaned_img_path && (
          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
            <ImageIcon className="h-3 w-3" /> 預設保留原圖，點擊即刻生成淨化版
          </span>
        )}
      </div>

      {errorMsg && <p className="mt-1.5 text-xs text-red-600">{errorMsg}</p>}
    </div>
  );
}
