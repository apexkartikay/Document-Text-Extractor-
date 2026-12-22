import type {
  EngineStatusResponse,
  HealthResponse,
  JobResultResponse,
  JobSummary,
  LogEntry,
  PreprocessOptions,
  SampleItem,
} from './types';

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') || '/api';

async function parseError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data.detail === 'string') return data.detail;
    return JSON.stringify(data);
  } catch {
    return `${res.status} ${res.statusText}`;
  }
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchEngineStatus(): Promise<EngineStatusResponse> {
  const res = await fetch(`${API_BASE}/engine-status`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchSamples(): Promise<SampleItem[]> {
  const res = await fetch(`${API_BASE}/samples`);
  if (!res.ok) throw new Error(await parseError(res));
  const data = await res.json();
  return data.samples || [];
}

export async function submitJob(params: {
  file?: File;
  sampleName?: string;
  options: PreprocessOptions;
  runBenchmark: boolean;
}): Promise<{ job_id: string; summary: JobSummary }> {
  const form = new FormData();
  if (params.file) {
    form.append('file', params.file);
  } else if (params.sampleName) {
    form.append('sample_name', params.sampleName);
  }
  form.append('options', JSON.stringify(params.options));
  form.append('run_benchmark', String(params.runBenchmark));

  const res = await fetch(`${API_BASE}/jobs`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchJob(jobId: string): Promise<{ summary: JobSummary; logs: LogEntry[] }> {
  const res = await fetch(`${API_BASE}/jobs/${jobId}`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchJobResult(jobId: string): Promise<JobResultResponse> {
  const res = await fetch(`${API_BASE}/jobs/${jobId}/result`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function deleteJob(jobId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/jobs/${jobId}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(await parseError(res));
}

export function getDownloadUrl(jobId: string, filename: string): string {
  return `${API_BASE}/jobs/${jobId}/files/${encodeURIComponent(filename)}`;
}

export function subscribeJobEvents(
  jobId: string,
  handlers: {
    onSnapshot?: (summary: JobSummary, logs: LogEntry[]) => void;
    onStage?: (key: string, status: string, durationMs: number | null) => void;
    onLog?: (entry: LogEntry) => void;
    onStatus?: (status: string, error?: string) => void;
    onError?: () => void;
  }
): EventSource {
  const es = new EventSource(`${API_BASE}/jobs/${jobId}/events`);
  es.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data);
      if (payload.type === 'snapshot') {
        handlers.onSnapshot?.(payload.summary, payload.logs || []);
      } else if (payload.type === 'stage') {
        handlers.onStage?.(payload.key, payload.status, payload.duration_ms ?? null);
      } else if (payload.type === 'log') {
        handlers.onLog?.(payload as LogEntry);
      } else if (payload.type === 'status') {
        handlers.onStatus?.(payload.status, payload.error);
      }
    } catch {
      // Ignore malformed keep-alive or partial chunk
    }
  };
  es.onerror = () => {
    handlers.onError?.();
  };
  return es;
}
