import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  FileText,
  Sparkles,
  GitBranch,
  Sigma,
  Copy,
  Check,
  LayoutGrid,
  Table2,
  Code2,
  BarChart3,
  Search,
  X,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import type { JobResultResponse } from '../types';
import { getDownloadUrl } from '../api';
import { DownloadBar } from './DownloadBar';

type SectionKey = 'ocr' | 'normalized' | 'tree' | 'latex' | 'all';
type ExtraTab = 'none' | 'tables_chunks' | 'raw' | 'benchmark';
type RawFormat = 'json' | 'md' | 'html' | 'xml' | 'tex';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countMatches(text: string, query: string): number {
  const q = query.trim();
  if (!q || !text) return 0;
  const re = new RegExp(escapeRegExp(q), 'gi');
  return (text.match(re) || []).length;
}

function highlightText(
  text: string,
  query: string,
  panelKey: string,
  activeIdx: number,
  counterRef: { current: number }
): ReactNode {
  const q = query.trim();
  if (!q || !text) return text;
  const re = new RegExp(`(${escapeRegExp(q)})`, 'gi');
  const parts = text.split(re);
  return parts.map((part, i) => {
    if (i % 2 === 1) {
      const idx = counterRef.current++;
      const isActive = idx === activeIdx;
      return (
        <mark
          key={`${panelKey}-${i}`}
          data-match-idx={idx}
          className={isActive ? 'search-hl search-hl-active' : 'search-hl'}
        >
          {part}
        </mark>
      );
    }
    return part;
  });
}

interface ResultWorkbenchProps {
  result: JobResultResponse;
}

export function ResultWorkbench({ result }: ResultWorkbenchProps) {
  const [section, setSection] = useState<SectionKey>('ocr');
  const [extraTab, setExtraTab] = useState<ExtraTab>('none');
  const [rawFormat, setRawFormat] = useState<RawFormat>('json');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const latexRef = useRef<HTMLDivElement>(null);
  const graph = result.document_graph;
  const stats = result.summary.stats || {};
  const views = result.extracted_views;

  const ocrText = views?.ocr_text || result.outputs.md || 'No OCR text extracted.';
  const normalizedText = views?.normalized_text || result.outputs.md || 'No normalized text available.';
  const semanticTree = views?.semantic_tree || 'No semantic tree available.';
  const latexBlocks = views?.latex_blocks || [];
  const latexCombined =
    views?.latex_combined ||
    (latexBlocks.length ? latexBlocks.map((b) => `$$\n${b.latex}\n$$`).join('\n\n') : '');

  const trimmedQuery = searchQuery.trim();

  const matchCounts = useMemo(
    () => ({
      ocr: countMatches(ocrText, trimmedQuery),
      normalized: countMatches(normalizedText, trimmedQuery),
      tree: countMatches(semanticTree, trimmedQuery),
      latex: countMatches(
        latexBlocks.map((b) => b.latex).join('\n'),
        trimmedQuery
      ),
    }),
    [ocrText, normalizedText, semanticTree, latexBlocks, trimmedQuery]
  );

  const visibleMatchTotal = useMemo(() => {
    if (!trimmedQuery || extraTab !== 'none') return 0;
    if (section === 'all') {
      return matchCounts.ocr + matchCounts.normalized + matchCounts.tree + matchCounts.latex;
    }
    return matchCounts[section];
  }, [trimmedQuery, extraTab, section, matchCounts]);

  useEffect(() => {
    setActiveMatchIdx(0);
  }, [trimmedQuery, section, extraTab]);

  useEffect(() => {
    if (!trimmedQuery || visibleMatchTotal === 0 || !containerRef.current) return;
    const activeEl = containerRef.current.querySelector(
      `mark[data-match-idx="${activeMatchIdx}"]`
    ) as HTMLElement | null;
    activeEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeMatchIdx, trimmedQuery, visibleMatchTotal, section]);

  const tables = useMemo(() => {
    const list: Array<{ page: number; rows: number; cols: number; cells: Array<Array<string | null>> }> = [];
    for (const p of graph?.pages || []) {
      for (const t of p.tables || []) {
        list.push({ page: p.page_number, rows: t.rows, cols: t.columns, cells: t.cells || [] });
      }
    }
    return list;
  }, [graph]);

  useEffect(() => {
    if ((section === 'latex' || section === 'all') && latexRef.current && window.MathJax?.typesetPromise) {
      window.MathJax.typesetPromise([latexRef.current]).catch(() => {});
    }
  }, [section, latexBlocks]);

  async function handleCopy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Ignore clipboard failures
    }
  }

  function renderCopyBtn(key: string, text: string) {
    const isCopied = copiedKey === key;
    return (
      <button type="button" className="btn btn-sm" onClick={() => handleCopy(key, text)}>
        {isCopied ? <Check size={12} /> : <Copy size={12} />}
        <span>{isCopied ? 'Copied' : 'Copy'}</span>
      </button>
    );
  }

  function selectMain(key: SectionKey) {
    setExtraTab('none');
    setSection(key);
  }

  function stepMatch(delta: number) {
    if (visibleMatchTotal === 0) return;
    setActiveMatchIdx((prev) => (prev + delta + visibleMatchTotal) % visibleMatchTotal);
  }

  const counterRef = { current: 0 };

  return (
    <section className="card" ref={containerRef}>
      <div className="card-header">
        <div className="card-title">
          <span>Extracted Output</span>
          <span className="mono" style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-muted)' }}>
            {result.summary.filename}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${extraTab === 'none' && section === 'all' ? 'btn-primary' : ''}`}
            onClick={() => selectMain('all')}
          >
            <LayoutGrid size={13} />
            <span>View All</span>
          </button>
          <DownloadBar jobId={result.summary.job_id} files={result.summary.available_files} />
        </div>
      </div>

      <div className="stats-strip">
        <span className="stat-item">Type: <strong>{stats.document_type || 'Document'}</strong></span>
        <span className="stat-item"><strong>{stats.pages ?? 0}</strong>pages</span>
        <span className="stat-item"><strong>{stats.blocks ?? 0}</strong>blocks</span>
        <span className="stat-item"><strong>{stats.equations ?? latexBlocks.length}</strong>equations</span>
        <span className="stat-item"><strong>{stats.tables ?? tables.length}</strong>tables</span>
        <span className="stat-item"><strong>{stats.chunks ?? 0}</strong>chunks</span>
      </div>

      <div className="card-body" ref={latexRef}>
        {/* Search bar for extracted text */}
        <div className="search-toolbar">
          <div className="search-input-wrap">
            <Search size={15} className="search-icon" />
            <input
              type="text"
              className="search-input"
              placeholder="Search extracted text (OCR, Normalized, Semantic Tree, LaTeX)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  stepMatch(e.shiftKey ? -1 : 1);
                }
              }}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>
          {trimmedQuery && (
            <div className="search-nav">
              <span className="mono search-count">
                {visibleMatchTotal > 0
                  ? `${activeMatchIdx + 1} / ${visibleMatchTotal}`
                  : '0 matches'}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                disabled={visibleMatchTotal === 0}
                onClick={() => stepMatch(-1)}
                aria-label="Previous match"
              >
                <ChevronUp size={13} />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={visibleMatchTotal === 0}
                onClick={() => stepMatch(1)}
                aria-label="Next match"
              >
                <ChevronDown size={13} />
              </button>
            </div>
          )}
        </div>

        {/* 4 Colorful Selectable Output Cards */}
        <div className="selector-grid">
          <button
            type="button"
            className={`selector-card sel-ocr ${extraTab === 'none' && section === 'ocr' ? 'active' : ''}`}
            onClick={() => selectMain('ocr')}
          >
            <div className="selector-card-head">
              <span>OCR Text</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {trimmedQuery && (
                  <span className="match-pill mono">{matchCounts.ocr}</span>
                )}
                <FileText size={16} className="selector-icon" />
              </span>
            </div>
            <div className="selector-card-desc">Raw extracted text blocks</div>
          </button>

          <button
            type="button"
            className={`selector-card sel-norm ${extraTab === 'none' && section === 'normalized' ? 'active' : ''}`}
            onClick={() => selectMain('normalized')}
          >
            <div className="selector-card-head">
              <span>Normalized</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {trimmedQuery && (
                  <span className="match-pill mono">{matchCounts.normalized}</span>
                )}
                <Sparkles size={16} className="selector-icon" />
              </span>
            </div>
            <div className="selector-card-desc">Cleaned &amp; standardized text</div>
          </button>

          <button
            type="button"
            className={`selector-card sel-tree ${extraTab === 'none' && section === 'tree' ? 'active' : ''}`}
            onClick={() => selectMain('tree')}
          >
            <div className="selector-card-head">
              <span>Semantic Tree</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {trimmedQuery && (
                  <span className="match-pill mono">{matchCounts.tree}</span>
                )}
                <GitBranch size={16} className="selector-icon" />
              </span>
            </div>
            <div className="selector-card-desc">Document &amp; math hierarchy</div>
          </button>

          <button
            type="button"
            className={`selector-card sel-latex ${extraTab === 'none' && section === 'latex' ? 'active' : ''}`}
            onClick={() => selectMain('latex')}
          >
            <div className="selector-card-head">
              <span>LaTeX</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {trimmedQuery && (
                  <span className="match-pill mono">{matchCounts.latex}</span>
                )}
                <Sigma size={16} className="selector-icon" />
              </span>
            </div>
            <div className="selector-card-desc">
              {latexBlocks.length > 0 ? `${latexBlocks.length} rendered equation(s)` : 'Equations & LaTeX source'}
            </div>
          </button>
        </div>

        {/* Active Output Content */}
        {extraTab === 'none' && (
          <div className={section === 'all' ? 'all-grid' : ''}>
            {(section === 'ocr' || section === 'all') && (
              <div className="output-panel">
                <div className="output-panel-head head-ocr">
                  <span>OCR Text</span>
                  {renderCopyBtn('ocr', ocrText)}
                </div>
                <div className="output-panel-body">
                  <pre className="output-pre">
                    {highlightText(ocrText, trimmedQuery, 'ocr', activeMatchIdx, counterRef)}
                  </pre>
                  {result.has_preprocessed_image && section === 'ocr' && (
                    <div className="preprocessed-card">
                      <div className="mono" style={{ fontSize: 11, fontWeight: 600, marginBottom: 6 }}>
                        preprocessed.png
                      </div>
                      <img
                        src={getDownloadUrl(result.summary.job_id, 'preprocessed.png')}
                        alt="Preprocessed image"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {(section === 'normalized' || section === 'all') && (
              <div className="output-panel">
                <div className="output-panel-head head-norm">
                  <span>Normalized</span>
                  {renderCopyBtn('norm', normalizedText)}
                </div>
                <div className="output-panel-body">
                  <pre className="output-pre">
                    {highlightText(normalizedText, trimmedQuery, 'norm', activeMatchIdx, counterRef)}
                  </pre>
                </div>
              </div>
            )}

            {(section === 'tree' || section === 'all') && (
              <div className="output-panel">
                <div className="output-panel-head head-tree">
                  <span>Semantic Tree</span>
                  {renderCopyBtn('tree', semanticTree)}
                </div>
                <div className="output-panel-body">
                  <pre className="output-pre">
                    {highlightText(semanticTree, trimmedQuery, 'tree', activeMatchIdx, counterRef)}
                  </pre>
                </div>
              </div>
            )}

            {(section === 'latex' || section === 'all') && (
              <div className="output-panel">
                <div className="output-panel-head head-latex">
                  <span>LaTeX</span>
                  {renderCopyBtn('latex', latexCombined || result.outputs.tex || '')}
                </div>
                <div className="output-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {latexBlocks.length === 0 ? (
                    <div className="empty-state">No mathematical equations detected in this document.</div>
                  ) : (
                    latexBlocks.map((eq, i) => (
                      <div key={i} className="eq-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="mono" style={{ fontSize: 11, fontWeight: 600, color: 'var(--c-latex)' }}>
                            Equation {i + 1} · Page {eq.page} · conf {eq.confidence}
                          </span>
                          {renderCopyBtn(`eq_${i}`, eq.latex)}
                        </div>
                        <div className="eq-rendered">{`$$${eq.latex}$$`}</div>
                        <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)', wordBreak: 'break-word' }}>
                          {highlightText(eq.latex, trimmedQuery, `eq-${i}`, activeMatchIdx, counterRef)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Extra Technical Inspector Views */}
        {extraTab === 'tables_chunks' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h3 style={{ margin: 0, fontSize: 14 }}>Tables ({tables.length})</h3>
            {tables.length === 0 ? (
              <div className="empty-state">No tables detected.</div>
            ) : (
              tables.map((t, idx) => (
                <div key={idx} className="data-table-wrap">
                  <table className="data-table">
                    <tbody>
                      {t.cells.map((row, r) => (
                        <tr key={r}>
                          {(row || []).map((cell, c) => <td key={c}>{cell ?? ''}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))
            )}
            <h3 style={{ margin: '8px 0 0', fontSize: 14 }}>RAG Chunks ({graph?.chunks?.length || 0})</h3>
            <div className="data-table-wrap" style={{ maxHeight: 300, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr><th>ID</th><th>Page</th><th>Heading</th><th>Text</th></tr>
                </thead>
                <tbody>
                  {(graph?.chunks || []).slice(0, 100).map((c) => (
                    <tr key={c.id}>
                      <td className="mono">{c.id}</td>
                      <td className="mono">{c.page}</td>
                      <td>{c.heading}</td>
                      <td>{c.text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {extraTab === 'raw' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(['json', 'md', 'html', 'xml', 'tex'] as RawFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    className={`btn btn-sm mono ${rawFormat === fmt ? 'btn-primary' : ''}`}
                    onClick={() => setRawFormat(fmt)}
                  >
                    {fmt.toUpperCase()}
                  </button>
                ))}
              </div>
              {renderCopyBtn(`raw_${rawFormat}`, result.outputs[rawFormat] || '')}
            </div>
            <pre className="raw-pre">{result.outputs[rawFormat] || 'No output available.'}</pre>
          </div>
        )}

        {extraTab === 'benchmark' && result.benchmark && (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  {result.benchmark.engines.map((e) => <th key={e} className="mono">{e}</th>)}
                </tr>
              </thead>
              <tbody>
                {result.benchmark.rows.map((r) => (
                  <tr key={r.metric}>
                    <td style={{ fontWeight: 500 }}>{r.metric}</td>
                    {result.benchmark!.engines.map((e) => <td key={e} className="mono">{r.values[e] ?? 'N/A'}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Extra Tools Footer */}
        <div className="extra-bar">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${extraTab === 'tables_chunks' ? 'btn-primary' : ''}`}
              onClick={() => setExtraTab(extraTab === 'tables_chunks' ? 'none' : 'tables_chunks')}
            >
              <Table2 size={13} />
              <span>Tables &amp; Chunks</span>
            </button>
            <button
              type="button"
              className={`btn btn-sm ${extraTab === 'raw' ? 'btn-primary' : ''}`}
              onClick={() => setExtraTab(extraTab === 'raw' ? 'none' : 'raw')}
            >
              <Code2 size={13} />
              <span>Raw Files</span>
            </button>
            {result.benchmark && (
              <button
                type="button"
                className={`btn btn-sm ${extraTab === 'benchmark' ? 'btn-primary' : ''}`}
                onClick={() => setExtraTab(extraTab === 'benchmark' ? 'none' : 'benchmark')}
              >
                <BarChart3 size={13} />
                <span>Benchmark</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
