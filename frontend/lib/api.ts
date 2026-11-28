import {
  ExamPaper,
  ExamPaperDetail,
  HealthStatus,
  Question,
  QuestionListItem,
  SimilarQuestionVariant,
  TextbookExcerpt,
  Topic,
  TopicStudyNotes,
} from "./types";
import {
  IS_STATIC_DEMO,
  MOCK_CLEAN_DIAGRAMS,
  MOCK_PAPERS,
  MOCK_QUESTIONS,
  MOCK_SIMILAR_VARIANTS,
  MOCK_TEXTBOOK_EXCERPTS,
  MOCK_TOPICS,
  getMockTopicNotes,
} from "@/src/data/mockDseData";

// In-memory state for static demo mutations (mastery stars, cleaned diagrams)
const staticQuestionsState: Question[] = MOCK_QUESTIONS.map((q) => ({
  ...q,
  diagrams: q.diagrams.map((d) => ({ ...d })),
  topics: [...q.topics],
}));

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Normalizes backend filesystem paths or static /demo/ paths,
 * prepending NEXT_PUBLIC_BASE_PATH when deployed under a GitHub Pages subpath.
 */
export function getMediaUrl(path?: string | null): string {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;

  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
  const idx = path.indexOf("uploads/");
  if (idx !== -1) {
    return `${basePath}/${path.slice(idx)}`;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${basePath}${normalized}`;
}

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...options?.headers,
    },
  });

  if (!res.ok) {
    let errMessage = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      errMessage = errBody.detail || errBody.message || errMessage;
    } catch {
      // ignore json parse error
    }
    const err = new Error(errMessage) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return res.json();
}

export const api = {
  getHealth: async (): Promise<HealthStatus> => {
    if (IS_STATIC_DEMO) {
      return {
        status: "healthy",
        project: "HKDSE F.4 STEM Mistake Notebook (Static Showcase)",
        version: "1.0.0-static",
        demo_mode: true,
        apple_silicon_mps: true,
        gemini_configured: true,
        deepseek_configured: true,
      };
    }
    return fetchJson<HealthStatus>("/api/health");
  },

  verifyPin: async (pin: string) => {
    if (IS_STATIC_DEMO) {
      const ok = pin === "2026" || pin.length >= 4;
      return {
        authorized: ok,
        message: ok ? "展示模式解鎖成功！" : "PIN 碼錯誤（展示模式預設 2026）。",
      };
    }
    return fetchJson<{ authorized: boolean; message: string }>("/api/auth/verify-pin", {
      method: "POST",
      body: JSON.stringify({ pin }),
    });
  },

  // Papers
  listPapers: async (subject?: string): Promise<ExamPaper[]> => {
    if (IS_STATIC_DEMO) {
      if (!subject || subject === "All") return MOCK_PAPERS;
      return MOCK_PAPERS.filter((p) => p.subject === subject);
    }
    const params = new URLSearchParams();
    if (subject && subject !== "All") params.set("subject", subject);
    return fetchJson<ExamPaper[]>(`/api/papers?${params.toString()}`);
  },

  getPaperDetail: async (paperId: number): Promise<ExamPaperDetail> => {
    if (IS_STATIC_DEMO) {
      const paper = MOCK_PAPERS.find((p) => p.id === paperId) || MOCK_PAPERS[0];
      return {
        ...paper,
        questions: staticQuestionsState.filter((q) => q.paper_id === paper.id),
      };
    }
    return fetchJson<ExamPaperDetail>(`/api/papers/${paperId}`);
  },

  uploadPaper: async (formData: FormData): Promise<ExamPaper> => {
    if (IS_STATIC_DEMO) {
      await sleep(600);
      return MOCK_PAPERS[0];
    }
    return fetchJson<ExamPaper>("/api/papers/upload", {
      method: "POST",
      body: formData,
    });
  },

  sliceAndParsePaper: async (paperId: number, adminPin?: string | null) => {
    if (IS_STATIC_DEMO) {
      await sleep(1000);
      return {
        success: true,
        paper_id: paperId,
        questions_created: 2,
        question_ids: [1, 2],
        message: "Static Demo 模式：已完成模擬切題與四層語義解析。",
      };
    }
    const params = new URLSearchParams();
    if (adminPin) params.set("admin_pin", adminPin);
    return fetchJson<{
      success: boolean;
      paper_id: number;
      questions_created: number;
      question_ids: number[];
      message: string;
    }>(`/api/papers/${paperId}/slice-and-parse?${params.toString()}`, {
      method: "POST",
    });
  },

  // Topics
  listTopics: async (subject?: string): Promise<Topic[]> => {
    if (IS_STATIC_DEMO) {
      if (!subject || subject === "All") return MOCK_TOPICS;
      return MOCK_TOPICS.filter((t) => t.subject === subject);
    }
    const params = new URLSearchParams();
    if (subject && subject !== "All") params.set("subject", subject);
    return fetchJson<Topic[]>(`/api/topics?${params.toString()}`);
  },

  // Questions
  listQuestions: async (filters?: {
    subject?: string;
    topic_id?: number;
    paper_id?: number;
    is_starred?: boolean;
  }): Promise<QuestionListItem[]> => {
    if (IS_STATIC_DEMO) {
      let filtered = staticQuestionsState;
      if (filters?.subject && filters.subject !== "All") {
        filtered = filtered.filter((q) => q.subject === filters.subject);
      }
      if (filters?.paper_id) {
        filtered = filtered.filter((q) => q.paper_id === filters.paper_id);
      }
      if (filters?.topic_id) {
        filtered = filtered.filter((q) => q.topics.some((t) => t.id === filters.topic_id));
      }
      if (filters?.is_starred !== undefined) {
        filtered = filtered.filter((q) => q.is_starred === filters.is_starred);
      }
      return filtered.map((q) => ({
        id: q.id,
        paper_id: q.paper_id,
        paper_title: q.paper_title || null,
        question_number: q.question_number,
        subject: q.subject,
        marks_allocated: q.marks_allocated,
        marks_obtained: q.marks_obtained,
        error_diagnosis: q.error_diagnosis,
        mastery_level: q.mastery_level,
        is_starred: q.is_starred,
        review_count: q.review_count,
        snapshot_img_path: q.snapshot_img_path,
        diagram_count: q.diagrams.length,
        topics: q.topics.map((t) => t.name),
        created_at: q.created_at,
      }));
    }

    const params = new URLSearchParams();
    if (filters?.subject && filters.subject !== "All") params.set("subject", filters.subject);
    if (filters?.topic_id) params.set("topic_id", String(filters.topic_id));
    if (filters?.paper_id) params.set("paper_id", String(filters.paper_id));
    if (filters?.is_starred !== undefined) params.set("is_starred", String(filters.is_starred));
    return fetchJson<QuestionListItem[]>(`/api/questions?${params.toString()}`);
  },

  getQuestionDetail: async (id: number): Promise<Question> => {
    if (IS_STATIC_DEMO) {
      const found = staticQuestionsState.find((q) => q.id === id);
      if (!found) throw new Error("Question not found");
      return found;
    }
    return fetchJson<Question>(`/api/questions/${id}`);
  },

  updateQuestion: async (
    id: number,
    payload: Partial<Pick<Question, "mastery_level" | "is_starred" | "review_count">>,
    adminPin?: string | null
  ): Promise<Question> => {
    if (IS_STATIC_DEMO) {
      const idx = staticQuestionsState.findIndex((q) => q.id === id);
      if (idx === -1) throw new Error("Question not found");
      staticQuestionsState[idx] = { ...staticQuestionsState[idx], ...payload };
      return staticQuestionsState[idx];
    }
    const params = new URLSearchParams();
    if (adminPin) params.set("admin_pin", adminPin);
    return fetchJson<Question>(`/api/questions/${id}?${params.toString()}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  cleanDiagram: async (
    questionId: number,
    payload: {
      diagram_id?: number;
      mode: "opencv_color_filter" | "ai_inpaint";
      admin_pin?: string | null;
    }
  ) => {
    if (IS_STATIC_DEMO) {
      await sleep(450);
      const q = staticQuestionsState.find((item) => item.id === questionId);
      const diag =
        q?.diagrams.find((d) => d.id === payload.diagram_id) || q?.diagrams[0];
      if (!diag) throw new Error("Diagram not found");

      const cleanedPath = MOCK_CLEAN_DIAGRAMS[diag.id] || diag.original_img_path;
      diag.cleaned_img_path = cleanedPath;
      diag.cleaning_method = payload.mode;

      return {
        success: true,
        message: "Static Demo：已瞬間還原乾淨科學圖表！",
        diagram_id: diag.id,
        original_img_path: diag.original_img_path,
        cleaned_img_path: cleanedPath,
        cleaning_method: payload.mode,
      };
    }

    return fetchJson<{
      success: boolean;
      message: string;
      diagram_id: number;
      original_img_path: string;
      cleaned_img_path: string;
      cleaning_method: string;
    }>(`/api/questions/${questionId}/clean-diagram`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  // Textbook RAG & Study Generation
  uploadAndIndexTextbook: async (formData: FormData) => {
    if (IS_STATIC_DEMO) {
      await sleep(700);
      return {
        success: true,
        book_title: "HKDSE Physics & Chemistry Reference (Demo)",
        file_path: "/demo/textbook.pdf",
        indexed_chunks: 48,
        message: "Static Demo 模式：已模擬建立教材 MPS 向量索引。",
      };
    }
    return fetchJson<{
      success: boolean;
      book_title: string;
      file_path: string;
      indexed_chunks: number;
      message: string;
    }>("/api/textbooks/upload-and-index", {
      method: "POST",
      body: formData,
    });
  },

  searchTextbooks: async (query: string, topK = 3) => {
    if (IS_STATIC_DEMO) {
      await sleep(300);
      const lower = query.toLowerCase();
      let pool: TextbookExcerpt[] = [];
      if (lower.includes("chem") || lower.includes("nh3") || lower.includes("caco3") || lower.includes("mole")) {
        pool = MOCK_TEXTBOOK_EXCERPTS.Chemistry;
      } else if (lower.includes("ict") || lower.includes("complement") || lower.includes("array") || lower.includes("python")) {
        pool = MOCK_TEXTBOOK_EXCERPTS.ICT;
      } else if (lower.includes("phys") || lower.includes("slope") || lower.includes("ice") || lower.includes("heat")) {
        pool = MOCK_TEXTBOOK_EXCERPTS.Physics;
      } else {
        pool = [
          MOCK_TEXTBOOK_EXCERPTS.Physics[0],
          MOCK_TEXTBOOK_EXCERPTS.Chemistry[0],
          MOCK_TEXTBOOK_EXCERPTS.ICT[0],
        ];
      }
      return {
        query,
        count: Math.min(topK, pool.length),
        results: pool.slice(0, topK),
      };
    }
    const params = new URLSearchParams({ query, top_k: String(topK) });
    return fetchJson<{ query: string; count: number; results: TextbookExcerpt[] }>(
      `/api/textbooks/search?${params.toString()}`
    );
  },

  generateSimilarQuestion: async (questionId: number, adminPin?: string | null) => {
    if (IS_STATIC_DEMO) {
      await sleep(550);
      const variant: SimilarQuestionVariant =
        MOCK_SIMILAR_VARIANTS[questionId] || MOCK_SIMILAR_VARIANTS[1];
      return {
        success: true,
        original_question_id: questionId,
        variant,
      };
    }
    const params = new URLSearchParams();
    if (adminPin) params.set("admin_pin", adminPin);
    return fetchJson<{
      success: boolean;
      original_question_id: number;
      variant: SimilarQuestionVariant;
    }>(`/api/study/similar-question/${questionId}?${params.toString()}`, {
      method: "POST",
    });
  },

  generateTopicStudyNotes: async (topicId: number, adminPin?: string | null) => {
    if (IS_STATIC_DEMO) {
      await sleep(550);
      const topic = MOCK_TOPICS.find((t) => t.id === topicId) || MOCK_TOPICS[0];
      const notes: TopicStudyNotes = getMockTopicNotes(topic);
      return {
        success: true,
        topic_id: topicId,
        notes,
      };
    }
    const params = new URLSearchParams();
    if (adminPin) params.set("admin_pin", adminPin);
    return fetchJson<{
      success: boolean;
      topic_id: number;
      notes: TopicStudyNotes;
    }>(`/api/study/topic-notes/${topicId}?${params.toString()}`, {
      method: "POST",
    });
  },
};
