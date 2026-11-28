"use client";

import React, { useState } from "react";
import {
  Star,
  Eye,
  BookOpen,
  Target,
  ChevronDown,
  ChevronUp,
  Columns,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { Question, QuestionDiagram, SimilarQuestionVariant, TextbookExcerpt } from "@/lib/types";
import { api, getMediaUrl } from "@/lib/api";
import { MathMarkdown } from "./math-markdown";
import { DiagramViewer } from "./diagram-viewer";

interface QuestionCardProps {
  question: Question;
  activeRecallMode: boolean;
  demoMode: boolean;
  adminPin: string | null;
  onRequirePin: (callback: (pin: string) => void) => void;
  onQuestionUpdated: (updated: Question) => void;
}

export function QuestionCard({
  question,
  activeRecallMode,
  demoMode,
  adminPin,
  onRequirePin,
  onQuestionUpdated,
}: QuestionCardProps) {
  const [revealInRecall, setRevealInRecall] = useState(false);
  const [showAttemptLayer, setShowAttemptLayer] = useState(true);
  const [showSplitModal, setShowSplitModal] = useState(false);

  // RAG Drawer State
  const [ragOpen, setRagOpen] = useState(false);
  const [ragLoading, setRagLoading] = useState(false);
  const [ragResults, setRagResults] = useState<TextbookExcerpt[]>([]);
  const [ragError, setRagError] = useState<string | null>(null);

  // Similar Question State
  const [variantLoading, setVariantLoading] = useState(false);
  const [variantData, setVariantData] = useState<SimilarQuestionVariant | null>(null);
  const [showVariantSolution, setShowVariantSolution] = useState(false);
  const [variantError, setVariantError] = useState<string | null>(null);

  const isAnswerHidden = activeRecallMode && !revealInRecall;

  const handleMasteryClick = async (level: number, pinOverride?: string) => {
    if (demoMode && !adminPin && !pinOverride) {
      onRequirePin((pin) => handleMasteryClick(level, pin));
      return;
    }
    try {
      const updated = await api.updateQuestion(
        question.id,
        { mastery_level: level },
        pinOverride ?? adminPin
      );
      onQuestionUpdated(updated);
    } catch (err: unknown) {
      const e = err as Error & { status?: number };
      if (e.status === 403) {
        onRequirePin((pin) => handleMasteryClick(level, pin));
      }
    }
  };

  const handleDiagramUpdated = (updatedDiagram: QuestionDiagram) => {
    onQuestionUpdated({
      ...question,
      diagrams: question.diagrams.map((d) =>
        d.id === updatedDiagram.id ? updatedDiagram : d
      ),
    });
  };

  const handleFetchRAG = async () => {
    if (ragOpen) {
      setRagOpen(false);
      return;
    }
    setRagOpen(true);
    if (ragResults.length > 0) return;

    setRagLoading(true);
    setRagError(null);
    try {
      const topicKeywords = question.topics.map((t) => t.name).join(" ");
      const query = `${question.subject} ${topicKeywords} ${question.clean_question_md.slice(0, 180)}`;
      const res = await api.searchTextbooks(query, 3);
      setRagResults(res.results);
    } catch (err: unknown) {
      setRagError(err instanceof Error ? err.message : "檢索教材失敗");
    } finally {
      setRagLoading(false);
    }
  };

  const handleGenerateVariant = async (pinOverride?: string) => {
    if (demoMode && !adminPin && !pinOverride) {
      onRequirePin((pin) => handleGenerateVariant(pin));
      return;
    }
    setVariantLoading(true);
    setVariantError(null);
    setShowVariantSolution(false);
    try {
      const res = await api.generateSimilarQuestion(question.id, pinOverride ?? adminPin);
      setVariantData(res.variant);
    } catch (err: unknown) {
      const e = err as Error & { status?: number };
      if (e.status === 403) {
        onRequirePin((pin) => handleGenerateVariant(pin));
      } else {
        setVariantError(e.message || "生成變式題失敗");
      }
    } finally {
      setVariantLoading(false);
    }
  };

  const FourLayerBody = ({ inSplitModal = false }: { inSplitModal?: boolean }) => (
    <div className="space-y-4">
      {/* Layer 1: Clean Question */}
      <div className="rounded-lg border border-zinc-200 bg-white p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Layer 1 · 乾淨題幹 (Clean Question)
          </span>
        </div>
        <MathMarkdown content={question.clean_question_md} />

        {/* Diagrams */}
        {!inSplitModal &&
          question.diagrams.map((diag) => (
            <DiagramViewer
              key={diag.id}
              questionId={question.id}
              diagram={diag}
              activeRecallMode={activeRecallMode}
              demoMode={demoMode}
              adminPin={adminPin}
              onRequirePin={onRequirePin}
              onDiagramUpdated={handleDiagramUpdated}
            />
          ))}
      </div>

      {/* Active Recall Blocker */}
      {isAnswerHidden && !inSplitModal ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50 py-8 text-center">
          <p className="text-xs font-medium text-zinc-500">
            🙈 刷題重做模式已開啟 — 答案與錯誤批改已遮蔽
          </p>
          <button
            type="button"
            onClick={() => setRevealInRecall(true)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-zinc-900 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
          >
            <Eye className="h-3.5 w-3.5" />
            展開核對答案與批改
          </button>
        </div>
      ) : (
        <>
          {/* Layer 2 & 3: Student Attempt & Teacher Correction (Collapsible) */}
          <div className="rounded-lg border border-zinc-200 bg-zinc-50/40">
            <button
              type="button"
              onClick={() => setShowAttemptLayer(!showAttemptLayer)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-zinc-700 hover:bg-zinc-100/60"
            >
              <span>Layer 2 & 3 · 我的原解與紅筆訂正</span>
              {showAttemptLayer ? (
                <ChevronUp className="h-4 w-4 text-zinc-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-zinc-400" />
              )}
            </button>

            {showAttemptLayer && (
              <div className="grid grid-cols-1 divide-y divide-zinc-200 border-t border-zinc-200 md:grid-cols-2 md:divide-x md:divide-y-0">
                <div className="p-4">
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    我的原始作答 (Student Attempt)
                  </div>
                  <MathMarkdown content={question.student_attempt_md} />
                </div>
                <div className="p-4 bg-red-50/20">
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-red-600/80">
                    老師紅筆批改與手寫訂正 (Teacher & Revision)
                  </div>
                  <MathMarkdown content={question.teacher_and_correction_md} />
                </div>
              </div>
            )}
          </div>

          {/* Layer 4: Final Solution */}
          <div className="rounded-lg border border-zinc-200 bg-white p-4">
            <div className="mb-2 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-700">
                Layer 4 · 標準解答與得分點 (Marking Scheme & Solution)
              </span>
            </div>
            <MathMarkdown content={question.final_solution_md} />
          </div>
        </>
      )}
    </div>
  );

  return (
    <article className="rounded-xl border border-zinc-200 bg-white p-5 shadow-2xs transition hover:border-zinc-300">
      {/* Header Info Bar */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-3.5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-zinc-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
              {question.question_number}
            </span>
            <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-700">
              {question.subject}
            </span>
            {question.paper_title && (
              <span className="text-xs text-zinc-500">· {question.paper_title}</span>
            )}
            {question.topics.map((t) => (
              <span
                key={t.id}
                className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[11px] text-zinc-600"
              >
                # {t.name}
              </span>
            ))}
          </div>

          {/* Core Error Diagnosis Pill */}
          {question.error_diagnosis && !isAnswerHidden && (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>核心錯因：{question.error_diagnosis}</span>
            </div>
          )}
        </div>

        {/* Score & Mastery Stars */}
        <div className="flex items-center gap-4">
          {question.marks_allocated !== null && (
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400">得分</div>
              <div className="font-mono text-sm font-semibold text-zinc-900">
                {question.marks_obtained ?? "-"} / {question.marks_allocated}
              </div>
            </div>
          )}

          <div className="flex flex-col items-end">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400">掌握度</div>
            <div className="flex items-center gap-0.5" title="點擊更新掌握度">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => handleMasteryClick(star)}
                  className="p-0.5 transition hover:scale-110"
                >
                  <Star
                    className={`h-3.5 w-3.5 ${
                      star <= question.mastery_level
                        ? "fill-zinc-900 text-zinc-900"
                        : "text-zinc-300"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Four-Layer Content */}
      <FourLayerBody />

      {/* Bottom 3 Action Tools */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3.5">
        <button
          type="button"
          onClick={() => setShowSplitModal(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50"
        >
          <Columns className="h-3.5 w-3.5" />
          👁️ 對比原卷筆跡 (Split-View)
        </button>

        <button
          type="button"
          onClick={handleFetchRAG}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            ragOpen
              ? "border-zinc-900 bg-zinc-900 text-white"
              : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50"
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          📚 關聯教材原文 (RAG)
        </button>

        <button
          type="button"
          onClick={() => handleGenerateVariant()}
          disabled={variantLoading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50 disabled:opacity-50"
        >
          {variantLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Target className="h-3.5 w-3.5" />
          )}
          🎯 生成舉一反三變式題
        </button>

        {activeRecallMode && revealInRecall && (
          <button
            type="button"
            onClick={() => setRevealInRecall(false)}
            className="ml-auto text-xs font-medium text-zinc-500 hover:text-zinc-900"
          >
            重新遮蔽答案
          </button>
        )}
      </div>

      {/* RAG Textbook Excerpts Drawer */}
      {ragOpen && (
        <div className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <h4 className="text-xs font-semibold text-zinc-900">
              📚 關聯電子書教材原文 (MPS ChromaDB 檢索)
            </h4>
            <button
              type="button"
              onClick={() => setRagOpen(false)}
              className="text-xs text-zinc-400 hover:text-zinc-700"
            >
              收起
            </button>
          </div>
          {ragLoading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-zinc-500">
              <Loader2 className="h-4 w-4 animate-spin" /> 正在檢索本地向量庫...
            </div>
          ) : ragError ? (
            <p className="text-xs text-red-600">{ragError}</p>
          ) : ragResults.length === 0 ? (
            <p className="text-xs text-zinc-500">
              目前尚未檢索到相關課本段落，請先前往「工作台」上載原生 PDF 教材。
            </p>
          ) : (
            <div className="space-y-2.5">
              {ragResults.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-md border border-zinc-200 bg-white p-3 text-xs"
                >
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-zinc-500">
                    <span>
                      《{item.book_title}》 · {item.chapter}
                    </span>
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-zinc-700">
                      P.{item.page_number}
                    </span>
                  </div>
                  <MathMarkdown content={item.text} className="text-xs text-zinc-700" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Similar Question Variant Panel */}
      {variantError && <p className="mt-2 text-xs text-red-600">{variantError}</p>}
      {variantData && (
        <div className="mt-4 rounded-lg border border-zinc-900/20 bg-zinc-50/70 p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
              <Target className="h-3.5 w-3.5" />
              🎯 舉一反三同模型變式練習
            </span>
            <button
              type="button"
              onClick={() => setVariantData(null)}
              className="text-xs text-zinc-400 hover:text-zinc-700"
            >
              關閉
            </button>
          </div>
          {variantData.pedagogical_objective && (
            <p className="mb-2.5 text-[11px] text-zinc-500">
              訓練目標：{variantData.pedagogical_objective}
            </p>
          )}
          <div className="rounded-md border border-zinc-200 bg-white p-3.5">
            <MathMarkdown content={variantData.variant_question_md} />
          </div>

          <div className="mt-2.5">
            <button
              type="button"
              onClick={() => setShowVariantSolution(!showVariantSolution)}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-800 underline underline-offset-2 hover:text-zinc-600"
            >
              {showVariantSolution ? "隱藏變式題解答" : "試做完畢，展開變式題標準解答"}
            </button>

            {showVariantSolution && (
              <div className="mt-2 rounded-md border border-zinc-200 bg-white p-3.5">
                <MathMarkdown content={variantData.variant_solution_md} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Before / After Split-View Modal */}
      {showSplitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900">
                  👁️ 原卷掃描快照 vs 數位化四層解析 (Before / After Split-View)
                </h3>
                <p className="text-xs text-zinc-500">
                  {question.question_number} · {question.subject}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSplitModal(false)}
                className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid flex-1 grid-cols-1 divide-y divide-zinc-200 overflow-hidden lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              {/* Left: Original Paper Snapshot */}
              <div className="overflow-y-auto bg-zinc-100/70 p-5">
                <div className="mb-2 text-xs font-semibold text-zinc-500">
                  BEFORE · 原始試卷手寫與紅筆批改快照
                </div>
                <div className="rounded-lg border border-zinc-200 bg-white p-2 shadow-2xs">
                  <img
                    src={getMediaUrl(question.snapshot_img_path)}
                    alt="Original Snapshot"
                    className="w-full h-auto object-contain"
                  />
                </div>
              </div>

              {/* Right: Digitized Four Layers */}
              <div className="overflow-y-auto p-5">
                <div className="mb-2 text-xs font-semibold text-emerald-700">
                  AFTER · AI 四層語義分離與標準公式重建
                </div>
                <FourLayerBody inSplitModal />
              </div>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
