import { Download } from 'lucide-react';
import { getDownloadUrl } from '../api';

const LABELS: Record<string, string> = {
  'hybrid_hierarchy.json': 'JSON',
  'hybrid_hierarchy.md': 'Markdown',
  'hybrid_hierarchy.html': 'HTML',
  'hybrid_hierarchy.xml': 'XML',
  'hybrid_hierarchy.tex': 'LaTeX',
  'hybrid_hierarchy.pdf': 'PDF',
  'preprocessed.png': 'Preprocessed PNG',
};

interface DownloadBarProps {
  jobId: string;
  files: string[];
}

export function DownloadBar({ jobId, files }: DownloadBarProps) {
  if (!files.length) return null;

  return (
    <div className="download-bar">
      {files.map((fname) => (
        <a
          key={fname}
          href={getDownloadUrl(jobId, fname)}
          download
          className="btn btn-sm"
        >
          <Download size={12} />
          <span className="mono">{LABELS[fname] || fname}</span>
        </a>
      ))}
    </div>
  );
}
