"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  FileText,
  Tag,
  EyeOff,
  Eye,
  UploadCloud,
  Sparkles,
  Lock,
  Unlock,
  Loader2,
  ChevronRight,
  BookOpenCheck,
} from "lucide-react";
import {
  ExamPaper,
  HealthStatus,
  Question,
  Subject,
  Topic,
  TopicStudyNotes,
} from "@/lib/types";
import { api } from "@/lib/api";
import { IS_STATIC_DEMO } from "@/src/data/mockDseData";
import { QuestionCard } from "@/components/question-card";
import { PinModal } from "@/components/pin-modal";
import { TopicNotesModal } from "@/components/topic-notes-modal";

const SUBJECTS: Subject[] = ["All", "Physics", "Chemistry", "ICT"];

export default function HomePage() {
  // Global State
  const [subject, setSubject] = useState<Subject>("All");
  const [viewMode, setViewMode] = useState<"paper" | "topic">("paper");
  const [activeRecallMode, setActiveRecallMode] = useState(false);

  // Environment & Demo Mode
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const envDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  const showDemoBanner = IS_STATIC_DEMO || envDemoMode || Boolean(health?.demo_mode);
  const requirePinForMutations = !IS_STATIC_DEMO && (envDemoMode || Boolean(health?.demo_mode));

  // Admin PIN for Demo Mode mutations
  const [adminPin, setAdminPin] = useState<string | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pendingPinAction, setPendingPinAction] = useState<((pin: string) => void) | null>(null);

  // Sidebar Lists
  const [papers, setPapers] = useState<ExamPaper[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selectedPaperId, setSelectedPaperId] = useState<number | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null);

  // Main Questions List
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loadingSidebar, setLoadingSidebar] = useState(false);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  // Topic Notes Generation
  const [generatingNotes, setGeneratingNotes] = useState(false);
  const [generatedNotes, setGeneratedNotes] = useState<TopicStudyNotes | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);

  // Fetch initial health & session PIN
  useEffect(() => {
    api.getHealth().then(setHealth).catch(() => {});
    const savedPin = sessionStorage.getItem("stem_admin_pin");
    if (savedPin) setAdminPin(savedPin);
  }, []);

  const requestPin = useCallback((callback: (pin: string) => void) => {
    setPendingPinAction(() => callback);
    setPinModalOpen(true);
  }, []);

  const handlePinVerified = (pin: string) => {
    setAdminPin(pin);
    sessionStorage.setItem("stem_admin_pin", pin);
    if (pendingPinAction) {
      pendingPinAction(pin);
      setPendingPinAction(null);
    }
  };

  // Load sidebar papers or topics when subject or viewMode changes
  useEffect(() => {
    setLoadingSidebar(true);
    if (viewMode === "paper") {
      api
        .listPapers(subject)
        .then((data) => {
          setPapers(data);
          if (data.length > 0 && !data.some((p) => p.id === selectedPaperId)) {
            setSelectedPaperId(data[0].id);
          } else if (data.length === 0) {
            setSelectedPaperId(null);
          }
        })
        .finally(() => setLoadingSidebar(false));
    } else {
      api
        .listTopics(subject)
        .then((data) => {
          setTopics(data);
          if (data.length > 0 && !data.some((t) => t.id === selectedTopicId)) {
            setSelectedTopicId(data[0].id);
          } else if (data.length === 0) {
            setSelectedTopicId(null);
          }
        })
        .finally(() => setLoadingSidebar(false));
    }
  }, [subject, viewMode]);

  // Load full question details based on active selection
  useEffect(() => {
    const loadQuestions = async () => {
      setLoadingQuestions(true);
      try {
        const list = await api.listQuestions({
          subject,
          paper_id: viewMode === "paper" ? selectedPaperId ?? undefined : undefined,
          topic_id: viewMode === "topic" ? selectedTopicId ?? undefined : undefined,
        });

        // If user selected a paper or topic with no filter match yet, or show all
        const detailed = await Promise.all(list.map((item) => api.getQuestionDetail(item.id)));
        setQuestions(detailed);
      } catch {
        setQuestions([]);
      } finally {
        setLoadingQuestions(false);
      }
    };

    if (
      (viewMode === "paper" && (selectedPaperId !== null || papers.length === 0)) ||
      (viewMode === "topic" && (selectedTopicId !== null || topics.length === 0))
    ) {
      loadQuestions();
    }
  }, [subject, viewMode, selectedPaperId, selectedTopicId, papers.length, topics.length]);

  const handleQuestionUpdated = (updated: Question) => {
    setQuestions((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
  };

  const handleGenerateTopicNotes = async (pinOverride?: string) => {
    if (!selectedTopicId) return;
    if (requirePinForMutations && !adminPin && !pinOverride) {
      requestPin((pin) => handleGenerateTopicNotes(pin));
      return;
    }

    setGeneratingNotes(true);
    setNotesError(null);
    try {
      const res = await api.generateTopicStudyNotes(selectedTopicId, pinOverride ?? adminPin);
      setGeneratedNotes(res.notes);
    } catch (err: unknown) {
      const e = err as Error & { status?: number };
      if (e.status === 403) {
        requestPin((pin) => handleGenerateTopicNotes(pin));
      } else {
        setNotesError(e.message || "生成講義失敗");
      }
    } finally {
      setGeneratingNotes(false);
    }
  };

  // Build hierarchical topics for sidebar
  const rootTopics = topics.filter((t) => !t.parent_id);
  const getChildTopics = (parentId: number) => topics.filter((t) => t.parent_id === parentId);
  const selectedTopic = topics.find((t) => t.id === selectedTopicId);
  const selectedPaper = papers.find((p) => p.id === selectedPaperId);

  return (
    <div className="min-h-screen bg-zinc-50/40 text-zinc-900">
      {/* Showcase Demo Mode Banner */}
      {showDemoBanner && (
        <div className="border-b border-zinc-200 bg-zinc-900 px-4 py-2 text-center text-xs text-zinc-100">
          <span>
            {IS_STATIC_DEMO
              ? "🎓 HKDSE F.4 學習心得分享展示版（純靜態互動 Demo）— 可自由體驗刷題遮罩、Before/After 原卷對比、AI 擦除筆跡與教材檢索"
              : "🎓 學習心得分享展示模式（唯讀）— 可自由體驗刷題遮罩、Before/After 原卷對比與教材檢索"}
          </span>
          {requirePinForMutations && (
            <button
              type="button"
              onClick={() => (adminPin ? setAdminPin(null) : setPinModalOpen(true))}
              className="ml-3 inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
            >
              {adminPin ? (
                <>
                  <Unlock className="h-3 w-3 text-emerald-400" /> 管理員已解鎖
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3" /> 輸入 PIN 解鎖實時 AI
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand + Subject Tabs */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-xs font-bold text-white">
                ∑
              </div>
              <span className="text-sm font-semibold tracking-tight text-zinc-900">
                理科錯題本
              </span>
            </div>

            <nav className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
              {SUBJECTS.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSubject(subj)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    subject === subj
                      ? "bg-white text-zinc-900 shadow-2xs"
                      : "text-zinc-500 hover:text-zinc-900"
                  }`}
                >
                  {subj}
                </button>
              ))}
            </nav>
          </div>

          {/* Right Toolbar: View Switcher + Active Recall + Upload */}
          <div className="flex flex-wrap items-center gap-2">
            {/* View Switcher */}
            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("paper")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  viewMode === "paper"
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                按試卷視圖
              </button>
              <button
                type="button"
                onClick={() => setViewMode("topic")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  viewMode === "topic"
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                <Tag className="h-3.5 w-3.5" />
                按課題視圖
              </button>
            </div>

            {/* Active Recall Toggle */}
            <button
              type="button"
              onClick={() => setActiveRecallMode(!activeRecallMode)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                activeRecallMode
                  ? "border-zinc-900 bg-zinc-900 text-white"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {activeRecallMode ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  🙈 遮蔽答案中（重做模式）
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  遮蔽答案與筆跡
                </>
              )}
            </button>

            {/* Upload Workbench Link */}
            <Link
              href="/upload"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              試卷 / 電子書工作台
            </Link>
          </div>
        </div>
      </header>

      {/* Main Split Layout */}
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left Sidebar */}
        <aside className="lg:col-span-3">
          <div className="sticky top-20 rounded-xl border border-zinc-200 bg-white p-3">
            <div className="mb-2 flex items-center justify-between px-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                {viewMode === "paper" ? "歷史試卷清單" : "課題知識樹"}
              </h2>
              {loadingSidebar && <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />}
            </div>

            {viewMode === "paper" ? (
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSelectedPaperId(null)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                    selectedPaperId === null
                      ? "bg-zinc-900 font-medium text-white"
                      : "text-zinc-600 hover:bg-zinc-100"
                  }`}
                >
                  <span>全部錯題</span>
                </button>

                {papers.length === 0 && !loadingSidebar && (
                  <p className="px-2.5 py-4 text-xs text-zinc-400">尚無已上載的試卷</p>
                )}

                {papers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPaperId(p.id)}
                    className={`w-full rounded-lg px-2.5 py-2 text-left transition ${
                      selectedPaperId === p.id
                        ? "bg-zinc-900 text-white"
                        : "text-zinc-700 hover:bg-zinc-100"
                    }`}
                  >
                    <div className="truncate text-xs font-medium">{p.title}</div>
                    <div
                      className={`mt-1 flex items-center justify-between text-[11px] ${
                        selectedPaperId === p.id ? "text-zinc-300" : "text-zinc-400"
                      }`}
                    >
                      <span>
                        {p.subject} · {p.question_count} 題
                      </span>
                      {p.scored_marks !== null && p.total_marks !== null && (
                        <span className="font-mono">
                          {p.scored_marks}/{p.total_marks}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSelectedTopicId(null)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                    selectedTopicId === null
                      ? "bg-zinc-900 font-medium text-white"
                      : "text-zinc-600 hover:bg-zinc-100"
                  }`}
                >
                  <span>全部課題</span>
                </button>

                {topics.length === 0 && !loadingSidebar && (
                  <p className="px-2.5 py-4 text-xs text-zinc-400">尚無課題標籤</p>
                )}

                {rootTopics.map((topic) => {
                  const children = getChildTopics(topic.id);
                  return (
                    <div key={topic.id} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => setSelectedTopicId(topic.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                          selectedTopicId === topic.id
                            ? "bg-zinc-900 font-medium text-white"
                            : "text-zinc-700 hover:bg-zinc-100"
                        }`}
                      >
                        <span className="truncate">{topic.name}</span>
                        <span
                          className={`ml-2 rounded px-1.5 py-0.5 font-mono text-[10px] ${
                            selectedTopicId === topic.id
                              ? "bg-zinc-800 text-zinc-200"
                              : "bg-zinc-100 text-zinc-500"
                          }`}
                        >
                          {topic.question_count ?? 0}
                        </span>
                      </button>

                      {children.map((child) => (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() => setSelectedTopicId(child.id)}
                          className={`flex w-full items-center justify-between rounded-lg py-1.5 pl-6 pr-2.5 text-left text-xs transition ${
                            selectedTopicId === child.id
                              ? "bg-zinc-900 font-medium text-white"
                              : "text-zinc-600 hover:bg-zinc-100"
                          }`}
                        >
                          <span className="inline-flex items-center gap-1 truncate">
                            <ChevronRight className="h-3 w-3 opacity-50" />
                            {child.name}
                          </span>
                          <span className="font-mono text-[10px] opacity-70">
                            {child.question_count ?? 0}
                          </span>
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Main Content */}
        <main className="space-y-4 lg:col-span-9">
          {/* Context Header & Topic Study Notes Action */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-5 py-3.5">
            <div>
              <h1 className="text-sm font-semibold text-zinc-900">
                {viewMode === "paper"
                  ? selectedPaper
                    ? selectedPaper.title
                    : "所有試卷錯題總覽"
                  : selectedTopic
                  ? `課題：${selectedTopic.name}`
                  : "所有課題錯題總覽"}
              </h1>
              <p className="text-xs text-zinc-500">
                共 {questions.length} 道精選錯題 · 支援 KaTeX 與 mhchem 化學方程式渲染
              </p>
            </div>

            {viewMode === "topic" && selectedTopicId !== null && (
              <button
                type="button"
                onClick={() => handleGenerateTopicNotes()}
                disabled={generatingNotes || questions.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                {generatingNotes ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                ✨ 一鍵生成本課題考前衝刺講義
              </button>
            )}
          </div>

          {notesError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
              {notesError}
            </div>
          )}

          {/* Questions Feed */}
          {loadingQuestions ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white py-20 text-zinc-400">
              <Loader2 className="h-6 w-6 animate-spin" />
              <p className="mt-2 text-xs">正在載入四層結構化錯題...</p>
            </div>
          ) : questions.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white py-20 text-center">
              <BookOpenCheck className="h-8 w-8 text-zinc-300" />
              <h3 className="mt-3 text-sm font-medium text-zinc-800">目前此分類尚無錯題記錄</h3>
              <p className="mt-1 max-w-sm text-xs text-zinc-500">
                前往工作台上傳掃描版試卷 PDF，Gemini 2.5 Flash 將自動為你進行視覺切題與四層語義分離。
              </p>
              <Link
                href="/upload"
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                前往上載試卷與電子書
              </Link>
            </div>
          ) : (
            <div className="space-y-5">
              {questions.map((q) => (
                <QuestionCard
                  key={q.id}
                  question={q}
                  activeRecallMode={activeRecallMode}
                  demoMode={requirePinForMutations}
                  adminPin={adminPin}
                  onRequirePin={requestPin}
                  onQuestionUpdated={handleQuestionUpdated}
                />
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      <PinModal
        isOpen={pinModalOpen}
        onClose={() => {
          setPinModalOpen(false);
          setPendingPinAction(null);
        }}
        onVerified={handlePinVerified}
      />

      <TopicNotesModal notes={generatedNotes} onClose={() => setGeneratedNotes(null)} />
    </div>
  );
}
