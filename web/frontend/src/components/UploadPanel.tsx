import { useRef, useState } from 'react';
import { Upload, File as FileIcon, Play, SlidersHorizontal, X } from 'lucide-react';
import type { PreprocessOptions } from '../types';

const ALLOWED_EXTS = ['.pdf', '.png', '.jpg', '.jpeg', '.bmp', '.tif', '.tiff', '.webp'];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileType(name: string): 'pdf' | 'image' | null {
  const lower = name.toLowerCase();
  const ext = lower.slice(lower.lastIndexOf('.'));
  if (!ALLOWED_EXTS.includes(ext)) return null;
  return ext === '.pdf' ? 'pdf' : 'image';
}

interface UploadPanelProps {
  maxUploadMb: number;
  selectedFile: File | null;
  options: PreprocessOptions;
  runBenchmark: boolean;
  showBadges: boolean;
  isRunning: boolean;
  onSelectFile: (file: File | null) => void;
  onChangeOptions: (next: PreprocessOptions) => void;
  onChangeBenchmark: (val: boolean) => void;
  onChangeShowBadges: (val: boolean) => void;
  onRun: () => void;
  onValidationError: (msg: string | null) => void;
}

export function UploadPanel({
  maxUploadMb,
  selectedFile,
  options,
  runBenchmark,
  showBadges,
  isRunning,
  onSelectFile,
  onChangeOptions,
  onChangeBenchmark,
  onChangeShowBadges,
  onRun,
  onValidationError,
}: UploadPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const activeName = selectedFile?.name || null;
  const activeSize = selectedFile?.size ?? 0;
  const activeType = selectedFile ? getFileType(selectedFile.name) : null;

  function acceptFile(file: File) {
    const ftype = getFileType(file.name);
    if (!ftype) {
      onValidationError(`Unsupported file type. Allowed: ${ALLOWED_EXTS.join(', ')}`);
      return;
    }
    if (file.size === 0) {
      onValidationError('Selected file is empty.');
      return;
    }
    if (file.size > maxUploadMb * 1024 * 1024) {
      onValidationError(`File exceeds ${maxUploadMb} MB limit.`);
      return;
    }
    onValidationError(null);
    onSelectFile(file);
  }

  function toggleOpt<K extends keyof PreprocessOptions>(key: K) {
    onChangeOptions({ ...options, [key]: !options[key] });
  }

  return (
    <div className="home-grid">
      {/* Left main upload card */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Your document</h2>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowAdvanced((v) => !v)}
          >
            <SlidersHorizontal size={13} />
            <span>{showAdvanced ? 'Hide options' : 'Options'}</span>
          </button>
        </div>

        <div className="card-body">
          <div
            className={`dropzone ${dragging ? 'dragging' : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) acceptFile(f);
            }}
          >
            <div className="upload-circle">
              <Upload size={22} strokeWidth={1.9} />
            </div>
            <div className="dropzone-title">Drag &amp; drop your document here</div>
            <div className="dropzone-sub">
              PDF, PNG, JPG, BMP, TIFF or WebP (max {maxUploadMb} MB) · or paste with Ctrl+V
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: 6 }}
              onClick={(e) => {
                e.stopPropagation();
                inputRef.current?.click();
              }}
            >
              Choose file
            </button>
            <input
              ref={inputRef}
              type="file"
              accept={ALLOWED_EXTS.join(',')}
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) acceptFile(f);
                e.target.value = '';
              }}
            />
          </div>

          {activeName && (
            <div className="file-meta-bar">
              <div className="file-meta-info">
                <FileIcon size={15} color="var(--purple)" />
                <span className="file-meta-name mono">{activeName}</span>
                <span className="badge badge-heuristic">{activeType}</span>
                <span className="mono" style={{ color: 'var(--text-muted)' }}>
                  {formatBytes(activeSize)}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onSelectFile(null)}
                  aria-label="Remove file"
                >
                  <X size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={isRunning}
                  onClick={onRun}
                >
                  <Play size={12} />
                  <span>{isRunning ? 'Processing...' : 'Process Document'}</span>
                </button>
              </div>
            </div>
          )}

          {showAdvanced && (
            <div className="toggle-grid">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={showBadges}
                  onChange={(e) => onChangeShowBadges(e.target.checked)}
                />
                <span>Stage impl badges</span>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={runBenchmark}
                  onChange={(e) => onChangeBenchmark(e.target.checked)}
                />
                <span>PDF benchmark</span>
              </label>
              <label className="checkbox-label">
                <input type="checkbox" checked={options.resize} onChange={() => toggleOpt('resize')} />
                <span>Resize (max 1800px)</span>
              </label>
              <label className="checkbox-label">
                <input type="checkbox" checked={options.grayscale} onChange={() => toggleOpt('grayscale')} />
                <span>Grayscale</span>
              </label>
              <label className="checkbox-label">
                <input type="checkbox" checked={options.denoise} onChange={() => toggleOpt('denoise')} />
                <span>Denoise</span>
              </label>
              <label className="checkbox-label">
                <input type="checkbox" checked={options.clahe} onChange={() => toggleOpt('clahe')} />
                <span>CLAHE contrast</span>
              </label>
              <label className="checkbox-label">
                <input type="checkbox" checked={options.threshold} onChange={() => toggleOpt('threshold')} />
                <span>Adaptive threshold</span>
              </label>
              <label className="checkbox-label">
                <input type="checkbox" checked={options.deskew} onChange={() => toggleOpt('deskew')} />
                <span>Deskew</span>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={options.feed_preprocessed_to_ocr}
                  onChange={() => toggleOpt('feed_preprocessed_to_ocr')}
                />
                <span>OCR preprocessed</span>
              </label>
            </div>
          )}
        </div>
      </section>

      {/* Right sidebar card */}
      <aside className="sidebar-stack">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Inside your output</h3>
          </div>
          <div className="card-body">
            <ul className="sidebar-list">
              <li><strong style={{ color: 'var(--c-ocr)' }}>OCR Text</strong> — Raw extracted text from images or PDF layers</li>
              <li><strong style={{ color: 'var(--c-norm)' }}>Normalized</strong> — Cleaned text with fixed ligatures &amp; scripts</li>
              <li><strong style={{ color: 'var(--c-tree)' }}>Semantic Tree</strong> — Structural hierarchy &amp; math parse tree</li>
              <li><strong style={{ color: 'var(--c-latex)' }}>LaTeX</strong> — Rendered equations &amp; copyable LaTeX code</li>
              <li>Searchable extracted text with instant match highlighting</li>
              <li>One-click exports for JSON, Markdown, HTML, XML &amp; TEX</li>
            </ul>
          </div>
        </div>
      </aside>
    </div>
  );
}
