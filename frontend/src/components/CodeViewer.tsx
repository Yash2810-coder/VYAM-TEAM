import React, { useState } from 'react';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import { Check, Copy } from 'lucide-react';

// Bundle Monaco + web worker locally so it works offline with zero console errors
(self as unknown as { MonacoEnvironment: unknown }).MonacoEnvironment = {
  getWorker() {
    return new editorWorker();
  },
};
loader.config({ monaco });

interface CodeViewerProps {
  value: string;
  language?: string;
  readOnly?: boolean;
  onChange?: (val: string) => void;
  height?: string;
  title?: string;
  badge?: string;
}

export const CodeViewer: React.FC<CodeViewerProps> = ({
  value,
  language = 'python',
  readOnly = true,
  onChange,
  height = '420px',
  title,
  badge,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#0b101d] overflow-hidden shadow-lg">
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#0f1628] border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="flex gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/70" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500/70" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/70" />
          </div>
          {title && <span className="text-xs font-mono text-slate-300 ml-1">{title}</span>}
          {badge && (
            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30">
              {badge}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-mono text-slate-500 uppercase">{language}</span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/70 transition cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <div style={{ height }}>
        <Editor
          height={height}
          language={language}
          value={value}
          theme="vs-dark"
          onChange={(val) => onChange?.(val ?? '')}
          options={{
            readOnly,
            minimap: { enabled: false },
            fontSize: 13,
            fontFamily: "'JetBrains Mono', Consolas, monospace",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 12, bottom: 12 },
            lineNumbersMinChars: 3,
            wordWrap: 'on',
          }}
        />
      </div>
    </div>
  );
};
