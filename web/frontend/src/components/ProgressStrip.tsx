import { useState } from 'react';
import { ChevronDown, ChevronRight, Trash2, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import type { JobSummary, LogEntry } from '../types';
import { BadgeTag } from './EngineDrawer';

interface ProgressStripProps {
  job: JobSummary;
  logs: LogEntry[];
  showBadges: boolean;
  onClearJob: () => void;
}

export function ProgressStrip({ job, logs, showBadges, onClearJob }: ProgressStripProps) {
  const [logsOpen, setLogsOpen] = useState(job.status === 'running' || job.status === 'failed');

  return (
    <section className="card">
      <div className="card-header">
        <div className="card-title">
          {job.status === 'completed' && <CheckCircle2 size={15} color="var(--accent)" />}
          {job.status === 'failed' && <AlertCircle size={15} color="var(--danger)" />}
          {(job.status === 'running' || job.status === 'queued') && (
            <Loader2 size={15} color="var(--accent)" className="spin" />
          )}
          <span>Pipeline Execution</span>
          <span className="mono" style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-muted)' }}>
            job:{job.job_id}
          </span>
          {job.total_duration_ms != null && (
            <span className="mono" style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-muted)' }}>
              · {job.total_duration_ms.toFixed(0)} ms
            </span>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setLogsOpen((v) => !v)}
          >
            {logsOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <span>Logs ({logs.length})</span>
          </button>
          <button type="button" className="btn btn-sm btn-danger" onClick={onClearJob}>
            <Trash2 size={13} />
            <span>Clear job</span>
          </button>
        </div>
      </div>

      <div className="card-body">
        <div className="stages-row">
          {job.stages.map((st, idx) => (
            <div key={st.key} className={`stage-cell ${st.status}`} title={st.badge_note}>
              <div className="stage-cell-top">
                <span className="stage-num">{String(idx + 1).padStart(2, '0')}</span>
                <span className="stage-time">
                  {st.status === 'skipped'
                    ? 'skip'
                    : st.duration_ms != null
                      ? `${st.duration_ms.toFixed(0)}ms`
                      : st.status}
                </span>
              </div>
              <div className="stage-name">{st.label}</div>
              {showBadges && (
                <div>
                  <BadgeTag badge={st.badge} />
                </div>
              )}
            </div>
          ))}
        </div>

        {job.error && (
          <div className="alert-error" style={{ marginTop: 12 }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div className="mono" style={{ fontSize: 12 }}>{job.error}</div>
          </div>
        )}

        {logsOpen && (
          <div className="log-drawer">
            <div className="log-box">
              {logs.length === 0 ? (
                <span>Waiting for pipeline logs...</span>
              ) : (
                logs.map((line, i) => (
                  <div
                    key={i}
                    className={
                      line.level === 'error'
                        ? 'log-line-error'
                        : line.level === 'warning'
                          ? 'log-line-warning'
                          : ''
                    }
                  >
                    <span style={{ color: 'var(--text-muted)' }}>
                      [{line.timestamp.slice(11, 19)}]
                    </span>{' '}
                    {line.message}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
