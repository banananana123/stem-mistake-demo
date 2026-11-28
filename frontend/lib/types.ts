export type Subject = "All" | "Physics" | "Chemistry" | "ICT";

export interface QuestionDiagram {
  id: number;
  question_id: number;
  original_img_path: string;
  cleaned_img_path: string | null;
  cleaning_method: "opencv_color_filter" | "ai_inpaint" | null;
  caption: string | null;
  order_index: number;
  created_at: string;
}

export interface Topic {
  id: number;
  subject: string;
  name: string;
  code: string | null;
  parent_id: number | null;
  description: string | null;
  question_count?: number;
  created_at: string;
}

export interface Question {
  id: number;
  paper_id: number | null;
  paper_title?: string | null;
  question_number: string;
  subject: string;
  marks_allocated: number | null;
  marks_obtained: number | null;
  snapshot_img_path: string;
  clean_question_md: string;
  student_attempt_md: string;
  teacher_and_correction_md: string;
  final_solution_md: string;
  error_diagnosis: string;
  mastery_level: number;
  review_count: number;
  is_starred: boolean;
  diagrams: QuestionDiagram[];
  topics: Topic[];
  created_at: string;
  updated_at: string;
}

export interface QuestionListItem {
  id: number;
  paper_id: number | null;
  paper_title: string | null;
  question_number: string;
  subject: string;
  marks_allocated: number | null;
  marks_obtained: number | null;
  error_diagnosis: string;
  mastery_level: number;
  is_starred: boolean;
  review_count: number;
  snapshot_img_path: string;
  diagram_count: number;
  topics: string[];
  created_at: string;
}

export interface ExamPaper {
  id: number;
  title: string;
  subject: string;
  exam_date: string | null;
  grade_or_term: string | null;
  total_marks: number | null;
  scored_marks: number | null;
  paper_pdf_path: string | null;
  marking_scheme_pdf_path: string | null;
  is_parsed: boolean;
  question_count: number;
  created_at: string;
  updated_at: string;
}

export interface ExamPaperDetail extends ExamPaper {
  questions: Question[];
}

export interface TextbookExcerpt {
  book_title: string;
  page_number: number;
  chapter: string;
  text: string;
  similarity_score: number;
}

export interface SimilarQuestionVariant {
  variant_question_md: string;
  variant_solution_md: string;
  pedagogical_objective: string;
}

export interface TopicStudyNotes {
  topic_id: number;
  topic_name: string;
  subject: string;
  question_count: number;
  notes_markdown: string;
}

export interface HealthStatus {
  status: string;
  project: string;
  version: string;
  demo_mode: boolean;
  apple_silicon_mps: boolean;
  gemini_configured: boolean;
  deepseek_configured: boolean;
}
