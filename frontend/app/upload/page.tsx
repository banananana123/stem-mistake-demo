"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  FileUp,
  BookOpen,
  Loader2,
  CheckCircle2,
  Search,
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/api";
import { IS_STATIC_DEMO } from "@/src/data/mockDseData";
import { HealthStatus, TextbookExcerpt } from "@/lib/types";
import { PinModal } from "@/components/pin-modal";
import { MathMarkdown } from "@/components/math-markdown";

export default function UploadWorkbenchPage() {
  const [activeTab, setActiveTab] = useState<"paper" | "textbook">("paper");
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const envDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  const demoMode = !IS_STATIC_DEMO && (envDemoMode || Boolean(health?.demo_mode));

  const [adminPin, setAdminPin] = useState<string | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<((pin: string) => void) | null>(null);

  // Paper Upload State
  const [paperTitle, setPaperTitle] = useState("");
  const [paperSubject, setPaperSubject] = useState("Physics");
  const [paperTerm, setPaperTerm] = useState("");
  const [paperFile, setPaperFile] = useState<File | null>(null);
  const [msFile, setMsFile] = useState<File | null>(null);
  const [paperStatus, setPaperStatus] = useState<"idle" | "uploading" | "slicing" | "done" | "error">("idle");
  const [paperMessage, setPaperMessage] = useState("");

  // Textbook Upload State
  const [bookTitle, setBookTitle] = useState("");
  const [bookFile, setBookFile] = useState<File | null>(null);
  const [bookLoading, setBookLoading] = useState(false);
  const [bookMessage, setBookMessage] = useState("");
  const [bookError, setBookError] = useState("");

  // RAG Test Search
  const [ragQuery, setRagQuery] = useState("");
  const [ragSearching, setRagSearching] = useState(false);
  const [ragResults, setRagResults] = useState<TextbookExcerpt[]>([]);

  useEffect(() => {
    api.getHealth().then(setHealth).catch(() => {});
    const saved = sessionStorage.getItem("stem_admin_pin");
    if (saved) setAdminPin(saved);
  }, []);

  const requestPin = (cb: (pin: string) => void) => {
    setPendingAction(() => cb);
    setPinModalOpen(true);
  };

  const handlePinVerified = (pin: string) => {
    setAdminPin(pin);
    sessionStorage.setItem("stem_admin_pin", pin);
    if (pendingAction) {
      pendingAction(pin);
      setPendingAction(null);
    }
  };

  const handlePaperSubmit = async (e?: React.FormEvent, pinOverride?: string) => {
    if (e) e.preventDefault();
    if (!paperFile || !paperTitle.trim()) return;

    if (demoMode && !adminPin && !pinOverride) {
      requestPin((pin) => handlePaperSubmit(undefined, pin));
      return;
    }

    const activePin = pinOverride ?? adminPin;
    setPaperStatus("uploading");
    setPaperMessage("正在上傳試卷 PDF 至伺服器...");

    try {
      const formData = new FormData();
      formData.append("title", paperTitle.trim());
      formData.append("subject", paperSubject);
      if (paperTerm.trim()) formData.append("grade_or_term", paperTerm.trim());
      if (activePin) formData.append("admin_pin", activePin);
      formData.append("paper_pdf", paperFile);
      if (msFile) formData.append("marking_scheme_pdf", msFile);

      const uploadedPaper = await api.uploadPaper(formData);

      setPaperStatus("slicing");
      setPaperMessage(
        "已上傳！正在調用 PyMuPDF 渲染頁面並使用 Gemini 2.5 Flash 進行空間切題與四層語義分離（每頁約需 10-20 秒）..."
      );

      const sliceRes = await api.sliceAndParsePaper(uploadedPaper.id, activePin);
      setPaperStatus("done");
      setPaperMessage(
        `🎉 解析完成！共自動切分並提取 ${sliceRes.questions_created} 道錯題至資料庫。`
      );
    } catch (err: unknown) {
      const errObj = err as Error & { status?: number };
      if (errObj.status === 403) {
        requestPin((pin) => handlePaperSubmit(undefined, pin));
        setPaperStatus("idle");
      } else {
        setPaperStatus("error");
        setPaperMessage(errObj.message || "解析過程發生錯誤");
      }
    }
  };

  const handleTextbookSubmit = async (e?: React.FormEvent, pinOverride?: string) => {
    if (e) e.preventDefault();
    if (!bookFile) return;

    if (demoMode && !adminPin && !pinOverride) {
      requestPin((pin) => handleTextbookSubmit(undefined, pin));
      return;
    }

    const activePin = pinOverride ?? adminPin;
    setBookLoading(true);
    setBookMessage("");
    setBookError("");

    try {
      const formData = new FormData();
      formData.append("file", bookFile);
      if (bookTitle.trim()) formData.append("book_title", bookTitle.trim());
      if (activePin) formData.append("admin_pin", activePin);

      const res = await api.uploadAndIndexTextbook(formData);
      setBookMessage(
        `✅ 成功建立教材向量索引：《${res.book_title}》，共切分並寫入 ${res.indexed_chunks} 個知識段落至 ChromaDB。`
      );
      setBookFile(null);
      setBookTitle("");
    } catch (err: unknown) {
      const errObj = err as Error & { status?: number };
      if (errObj.status === 403) {
        requestPin((pin) => handleTextbookSubmit(undefined, pin));
      } else {
        setBookError(errObj.message || "教材索引失敗");
      }
    } finally {
      setBookLoading(false);
    }
  };

  const handleTestSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ragQuery.trim()) return;
    setRagSearching(true);
    try {
      const res = await api.searchTextbooks(ragQuery.trim(), 3);
      setRagResults(res.results);
    } finally {
      setRagSearching(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50/40 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回錯題本
            </Link>
            <h1 className="text-sm font-semibold text-zinc-900">
              試卷與原生電子書工作台
            </h1>
          </div>

          {health && (
            <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-600">
              M1 MPS: {health.apple_silicon_mps ? "ACTIVE" : "CPU"}
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        {/* Tabs */}
        <div className="mb-6 inline-flex rounded-lg border border-zinc-200 bg-zinc-100/70 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("paper")}
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-medium transition ${
              activeTab === "paper"
                ? "bg-white text-zinc-900 shadow-2xs"
                : "text-zinc-500 hover:text-zinc-900"
            }`}
          >
            <FileUp className="h-3.5 w-3.5" />
            試卷 PDF 上載與自動切題
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("textbook")}
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-medium transition ${
              activeTab === "textbook"
                ? "bg-white text-zinc-900 shadow-2xs"
                : "text-zinc-500 hover:text-zinc-900"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            原生電子書 RAG 向量庫
          </button>
        </div>

        {activeTab === "paper" ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-6">
            <h2 className="text-sm font-semibold text-zinc-900">
              掃描版試卷整份自動切題與四層語義分離
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              上傳帶有手寫解答與紅筆批改的試卷 PDF，系統將自動截取每題原貌、裁剪插圖，並透過 Gemini 2.5 Flash 與 DeepSeek Reasoner 完成結構化入庫。
            </p>

            <form onSubmit={(e) => handlePaperSubmit(e)} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    試卷名稱 *
                  </label>
                  <input
                    type="text"
                    required
                    value={paperTitle}
                    onChange={(e) => setPaperTitle(e.target.value)}
                    placeholder="例如：2025 F.6 Physics Mock Paper 1"
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:border-zinc-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    科目 *
                  </label>
                  <select
                    value={paperSubject}
                    onChange={(e) => setPaperSubject(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs focus:border-zinc-900 focus:outline-none"
                  >
                    <option value="Physics">Physics</option>
                    <option value="Chemistry">Chemistry</option>
                    <option value="ICT">ICT</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  年級 / 學期備註（選填）
                </label>
                <input
                  type="text"
                  value={paperTerm}
                  onChange={(e) => setPaperTerm(e.target.value)}
                  placeholder="例如：S6 Term 1 / Midterm"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50/50 p-4">
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-800">
                    1. 掃描版試卷 PDF *
                  </label>
                  <input
                    type="file"
                    accept=".pdf"
                    required
                    onChange={(e) => setPaperFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-zinc-600 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-zinc-800"
                  />
                </div>

                <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50/50 p-4">
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-800">
                    2. Marking Scheme PDF（可選）
                  </label>
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={(e) => setMsFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-zinc-600 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-200 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-zinc-800 hover:file:bg-zinc-300"
                  />
                  <p className="mt-1.5 text-[11px] text-zinc-400">
                    若無標準答案，系統將自動結合教材 RAG 與手寫訂正逆向拓展步驟。
                  </p>
                </div>
              </div>

              {/* Progress / Status Box */}
              {paperStatus !== "idle" && (
                <div
                  className={`rounded-lg border p-3.5 text-xs ${
                    paperStatus === "error"
                      ? "border-red-200 bg-red-50 text-red-700"
                      : paperStatus === "done"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-zinc-200 bg-zinc-50 text-zinc-700"
                  }`}
                >
                  <div className="flex items-center gap-2 font-medium">
                    {(paperStatus === "uploading" || paperStatus === "slicing") && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    {paperStatus === "done" && <CheckCircle2 className="h-4 w-4" />}
                    <span>{paperMessage}</span>
                  </div>

                  {paperStatus === "done" && (
                    <Link
                      href="/"
                      className="mt-2.5 inline-flex items-center gap-1 font-semibold underline"
                    >
                      立即前往錯題本檢視解析結果 →
                    </Link>
                  )}
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={
                    paperStatus === "uploading" ||
                    paperStatus === "slicing" ||
                    !paperFile ||
                    !paperTitle.trim()
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  上傳並執行 AI 自動切題入庫
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Textbook Upload Card */}
            <div className="rounded-xl border border-zinc-200 bg-white p-6">
              <h2 className="text-sm font-semibold text-zinc-900">
                原生文字版物理 / 化學電子書向量化 (Zero-OCR)
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                使用 PyMuPDF 直接提取原生 PDF 文字與章節頁碼，並透過 M1 Apple Silicon MPS 加速寫入本地 ChromaDB 多語言向量庫。
              </p>

              <form onSubmit={(e) => handleTextbookSubmit(e)} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    書名 / 教材名稱（選填，預設取檔名）
                  </label>
                  <input
                    type="text"
                    value={bookTitle}
                    onChange={(e) => setBookTitle(e.target.value)}
                    placeholder="例如：HKDSE Physics at Work Book 2"
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:border-zinc-900 focus:outline-none"
                  />
                </div>

                <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50/50 p-5">
                  <input
                    type="file"
                    accept=".pdf"
                    required
                    onChange={(e) => setBookFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-zinc-600 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-zinc-800"
                  />
                </div>

                {bookMessage && (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                    {bookMessage}
                  </p>
                )}
                {bookError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    {bookError}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={bookLoading || !bookFile}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {bookLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    建立 MPS 向量索引
                  </button>
                </div>
              </form>
            </div>

            {/* Quick RAG Test Search */}
            <div className="rounded-xl border border-zinc-200 bg-white p-6">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                測試中英雙語教材檢索 (RAG Verification)
              </h3>
              <form onSubmit={handleTestSearch} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={ragQuery}
                  onChange={(e) => setRagQuery(e.target.value)}
                  placeholder="輸入繁中或英文理科關鍵詞，例如：動量守恆 conservation of momentum..."
                  className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:border-zinc-900 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={ragSearching || !ragQuery.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-900 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {ragSearching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  檢索
                </button>
              </form>

              {ragResults.length > 0 && (
                <div className="mt-4 space-y-2.5">
                  {ragResults.map((r, i) => (
                    <div key={i} className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-zinc-500">
                        <span>
                          《{r.book_title}》 · {r.chapter}
                        </span>
                        <span className="font-mono">P.{r.page_number}</span>
                      </div>
                      <MathMarkdown content={r.text} className="text-xs text-zinc-700" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <PinModal
        isOpen={pinModalOpen}
        onClose={() => {
          setPinModalOpen(false);
          setPendingAction(null);
        }}
        onVerified={handlePinVerified}
      />
    </div>
  );
}
