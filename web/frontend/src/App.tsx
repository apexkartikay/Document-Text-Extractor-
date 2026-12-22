import { useEffect, useRef, useState } from 'react';
import {
  deleteJob,
  fetchHealth,
  fetchJobResult,
  submitJob,
  subscribeJobEvents,
} from './api';
import type {
  HealthResponse,
  JobResultResponse,
  JobSummary,
  LogEntry,
  PreprocessOptions,
} from './types';
import { TopBar } from './components/TopBar';
import { UploadPanel } from './components/UploadPanel';
import { ProgressStrip } from './components/ProgressStrip';
import { ResultWorkbench } from './components/ResultWorkbench';
import { AlertCircle, ChevronDown } from 'lucide-react';

const DEFAULT_OPTIONS: PreprocessOptions = {
  resize: true,
  grayscale: true,
  denoise: true,
  clahe: true,
  threshold: true,
  deskew: true,
  feed_preprocessed_to_ocr: false,
};

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [options, setOptions] = useState<PreprocessOptions>(DEFAULT_OPTIONS);
  const [runBenchmark, setRunBenchmark] = useState(true);
  const [showBadges, setShowBadges] = useState(false);
  const [uiError, setUiError] = useState<string | null>(null);

  const [activeJob, setActiveJob] = useState<JobSummary | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [result, setResult] = useState<JobResultResponse | null>(null);
  const [showJumpBtn, setShowJumpBtn] = useState(false);
  const esRef = useRef<EventSource | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!result || !resultRef.current) {
      setShowJumpBtn(false);
      return;
    }
    const el = resultRef.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowJumpBtn(!entry.isIntersecting);
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [result]);

  useEffect(() => {
    fetchHealth()
      .then((h) => {
        setHealth(h);
        setHealthError(null);
      })
      .catch((err) => setHealthError(String(err.message || err)));

    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) {
            setSelectedFile(f);
            setUiError(null);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('paste', onPaste);
      esRef.current?.close();
    };
  }, []);

  async function handleRun() {
    if (!selectedFile) return;
    setUiError(null);
    setResult(null);
    setLogs([]);
    esRef.current?.close();

    try {
      const { job_id, summary } = await submitJob({
        file: selectedFile,
        options,
        runBenchmark,
      });
      setActiveJob(summary);
      // Scroll smoothly to the live pipeline progress section
      requestAnimationFrame(() => {
        setTimeout(() => {
          progressRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      });

      esRef.current = subscribeJobEvents(job_id, {
        onSnapshot: (snap, initialLogs) => {
          setActiveJob(snap);
          setLogs(initialLogs);
        },
        onStage: (key, status, durationMs) => {
          setActiveJob((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              stages: prev.stages.map((st) =>
                st.key === key
                  ? {
                      ...st,
                      status: status as typeof st.status,
                      duration_ms: durationMs ?? st.duration_ms,
                    }
                  : st
              ),
            };
          });
        },
        onLog: (entry) => setLogs((prev) => [...prev, entry]),
        onStatus: async (status, error) => {
          setActiveJob((prev) =>
            prev ? { ...prev, status: status as typeof prev.status, error: error ?? prev.error } : prev
          );
          if (status === 'completed') {
            esRef.current?.close();
            try {
              const res = await fetchJobResult(job_id);
              setResult(res);
              setActiveJob(res.summary);
            } catch (err) {
              setUiError(err instanceof Error ? err.message : String(err));
            }
          } else if (status === 'failed') {
            esRef.current?.close();
          }
        },
      });
    } catch (err) {
      setUiError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleClearJob() {
    esRef.current?.close();
    const id = activeJob?.job_id;
    setActiveJob(null);
    setResult(null);
    setLogs([]);
    if (id) {
      try {
        await deleteJob(id);
      } catch {
        // Ignore if already pruned
      }
    }
  }

  const isRunning = activeJob?.status === 'queued' || activeJob?.status === 'running';

  return (
    <div className="app-shell">
      <TopBar health={health} healthError={healthError} />

      <main className="workspace">
        <div className="hero-banner">
          <h1>Document Text Extractor</h1>
          <p>
            Upload any PDF or image to extract OCR text, normalized content, semantic trees, and rendered LaTeX equations.
          </p>
        </div>

        {uiError && (
          <div className="alert-error">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{uiError}</span>
          </div>
        )}

        <UploadPanel
          maxUploadMb={health?.max_upload_mb ?? 50}
          selectedFile={selectedFile}
          options={options}
          runBenchmark={runBenchmark}
          showBadges={showBadges}
          isRunning={isRunning}
          onSelectFile={setSelectedFile}
          onChangeOptions={setOptions}
          onChangeBenchmark={setRunBenchmark}
          onChangeShowBadges={setShowBadges}
          onRun={handleRun}
          onValidationError={setUiError}
        />

        {activeJob && (
          <div ref={progressRef} style={{ scrollMarginTop: 72 }}>
            <ProgressStrip
              job={activeJob}
              logs={logs}
              showBadges={showBadges}
              onClearJob={handleClearJob}
            />
          </div>
        )}

        {result && (
          <div ref={resultRef} style={{ scrollMarginTop: 72 }}>
            <ResultWorkbench result={result} />
          </div>
        )}
      </main>

      {result && showJumpBtn && (
        <button
          type="button"
          className="fab-jump"
          onClick={() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          aria-label="Jump to processed output"
          title="Jump to processed output"
        >
          <ChevronDown size={22} strokeWidth={2.4} />
        </button>
      )}
    </div>
  );
}
