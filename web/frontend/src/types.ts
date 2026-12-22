export type StageStatus = 'pending' | 'running' | 'done' | 'skipped' | 'error';
export type ImplBadge = 'real' | 'partial' | 'heuristic' | 'simulated' | 'missing';

export interface StageState {
  key: string;
  label: string;
  status: StageStatus;
  duration_ms: number | null;
  badge: ImplBadge;
  badge_note: string;
}

export interface PreprocessOptions {
  resize: boolean;
  grayscale: boolean;
  denoise: boolean;
  clahe: boolean;
  threshold: boolean;
  deskew: boolean;
  feed_preprocessed_to_ocr: boolean;
}

export interface JobSummary {
  job_id: string;
  filename: string;
  file_type: 'pdf' | 'image';
  file_size: number;
  status: 'queued' | 'running' | 'completed' | 'failed';
  created_at: string;
  started_at?: string | null;
  completed_at?: string | null;
  total_duration_ms?: number | null;
  error?: string | null;
  stages: StageState[];
  available_files: string[];
  stats: {
    document_type?: string;
    pages?: number;
    blocks?: number;
    tables?: number;
    equations?: number;
    images?: number;
    chunks?: number;
    entities?: number;
    relationships?: number;
    warnings?: number;
  };
  preprocess_options?: PreprocessOptions | null;
  run_benchmark: boolean;
}

export interface LogEntry {
  type: 'log';
  timestamp: string;
  level: 'info' | 'warning' | 'error';
  message: string;
}

export interface EngineComponent {
  component: string;
  category: string;
  status: ImplBadge;
  details: string;
}

export interface EngineStatusResponse {
  components: EngineComponent[];
  weights_notice: string | null;
}

export interface HealthResponse {
  status: string;
  python: string;
  max_upload_mb: number;
  libraries: Record<string, boolean>;
  weights: {
    doclayout_yolo_present: boolean;
    doclayout_yolo_path: string;
  };
}

export interface SampleItem {
  name: string;
  size: number;
  file_type: 'pdf' | 'image';
}

export interface DocumentBlock {
  id: string;
  block_type: string;
  text: string;
  bbox: [number, number, number, number];
  confidence: number;
  provenance?: Record<string, unknown>;
  relationships?: {
    parent?: string | null;
    next?: string | null;
    prev?: string | null;
    caption_of?: string | null;
    references?: string[];
    footnotes?: string[];
    contains_equations?: string[];
  };
  latex?: string;
  mathml?: string;
  symbol_tree?: Record<string, unknown>;
  chart_structure?: Record<string, unknown>;
  lines?: Array<{ text: string; bbox: [number, number, number, number]; confidence: number }>;
}

export interface DocumentTable {
  bbox: [number, number, number, number];
  rows: number;
  columns: number;
  confidence: number;
  cells: Array<Array<string | null>>;
}

export interface DocumentPage {
  id: string;
  page_number: number;
  width: number;
  height: number;
  page_type: string;
  reading_complexity: string;
  confidence_score: number;
  statistics: {
    processing_time?: number;
    warnings?: string[];
    errors?: string[];
    blocks?: DocumentBlock[];
    image_counts?: Record<string, number>;
  };
  sections: Array<{
    id: string;
    section_type: string;
    blocks: DocumentBlock[];
  }>;
  tables: DocumentTable[];
  images: Array<Record<string, unknown>>;
  charts: Array<Record<string, unknown>>;
}

export interface DocumentGraph {
  id: string;
  filename: string;
  document_type: string;
  metadata: Record<string, unknown>;
  page_count: number;
  pages: DocumentPage[];
  chunks: Array<{
    id: string;
    text: string;
    page: number;
    bbox: [number, number, number, number];
    heading: string;
    parent_id: string | null;
    latex?: string;
    mathml?: string;
  }>;
  knowledge_graph: {
    entities: Array<{ id: string; label: string; type: string }>;
    relationships: Array<{ source: string; target: string; relation: string; context: string }>;
  };
}

export interface BenchmarkData {
  engines: string[];
  rows: Array<{
    metric: string;
    values: Record<string, string>;
  }>;
  summary: {
    tables: number;
    equations: number;
    images: number;
    note: string;
  };
}

export interface LatexBlockView {
  page: number;
  latex: string;
  ocr_text: string;
  normalized: string;
  semantic_tree: string;
  confidence: number;
}

export interface ExtractedViews {
  ocr_text: string;
  normalized_text: string;
  semantic_tree: string;
  latex_blocks: LatexBlockView[];
  latex_combined: string;
}

export interface JobResultResponse {
  summary: JobSummary;
  document_graph: DocumentGraph | null;
  outputs: {
    json: string | null;
    md: string | null;
    html: string | null;
    xml: string | null;
    tex: string | null;
  };
  benchmark: BenchmarkData | null;
  extracted_views?: ExtractedViews | null;
  has_preprocessed_image: boolean;
  image_meta: Record<string, unknown> | null;
}

declare global {
  interface Window {
    MathJax?: {
      typesetPromise?: (elements?: HTMLElement[]) => Promise<void>;
    };
  }
}
