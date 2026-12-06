import React, { useEffect, useState } from 'react';
import { ArrowRight, Code2, FileDiff, RefreshCw, Sparkles } from 'lucide-react';
import { api } from '../api';
import type { BenchmarkTask, CodeAnalytics, NavTab, RepositoryAnalysis } from '../types';
import { CodeAnalyticsPanel } from './CodeAnalyticsPanel';
import { CodeViewer } from './CodeViewer';
import { FileTree } from './FileTree';

interface CodeEditorViewProps {
  activeRepo: RepositoryAnalysis | null;
  activeTask: BenchmarkTask | null;
  selectedFilePath: string | null;
  selectedFileContent: string;
  loading: boolean;
  onSelectFile: (path: string) => Promise<void>;
  onGenerateReference: (taskId: string, regenerate: boolean) => Promise<void>;
  onNavigate: (tab: NavTab) => void;
}

export const CodeEditorView: React.FC<CodeEditorViewProps> = ({
  activeRepo,
  activeTask,
  selectedFilePath,
  selectedFileContent,
  loading,
  onSelectFile,
  onGenerateReference,
  onNavigate,
}) => {
  const [viewMode, setViewMode] = useState<'modified' | 'original' | 'patch' | 'explorer'>('modified');
  const [explorerAnalytics, setExplorerAnalytics] = useState<CodeAnalytics | null>(null);
  const ref = activeTask?.reference;

  useEffect(() => {
    const analyzable = /\.(py|c|h|cpp|cc|cxx|hpp|java)$/i.test(selectedFilePath ?? '');
    if (viewMode === 'explorer' && analyzable && selectedFileContent) {
      api
        .analyzeCode(selectedFileContent, selectedFilePath!)
        .then((res) => setExplorerAnalytics(res.analytics))
        .catch(() => setExplorerAnalytics(null));
    } else if (viewMode !== 'explorer') {
      setExplorerAnalytics(null);
    }
  }, [viewMode, selectedFilePath, selectedFileContent]);

  const monacoLang = (filePath?: string | null) => {
    const lower = (filePath ?? '').toLowerCase();
    if (lower.endsWith('.c') || lower.endsWith('.h')) return 'c';
    if (lower.endsWith('.cpp') || lower.endsWith('.cc') || lower.endsWith('.cxx') || lower.endsWith('.hpp')) return 'cpp';
    if (lower.endsWith('.java')) return 'java';
    if (lower.endsWith('.md')) return 'markdown';
    if (lower.endsWith('.json')) return 'json';
    return 'python';
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0b101d] p-4">
        <div className="space-y-0.5">
          <div className="text-sm font-semibold text-white">
            Reference Implementation & Code Explorer
          </div>
          <div className="text-xs text-slate-400">
            {activeTask ? (
              <>
                Task: <span className="text-slate-200 font-medium">{activeTask.title}</span> • Target:{' '}
                <span className="font-mono text-sky-300">{activeTask.target_file}</span>
              </>
            ) : (
              'Select or generate a task to synthesize its reference patch.'
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeTask && (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={() => onGenerateReference(activeTask.task_id, Boolean(ref))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
              >
                {ref ? <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> : <Sparkles className="w-3.5 h-3.5" />}
                {ref ? 'Regenerate Reference' : 'Generate Reference Solution'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('test-suite')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 cursor-pointer"
              >
                Next: Test Suite <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* VS Code Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Explorer */}
        <div className="lg:col-span-3 rounded-xl border border-slate-800/90 bg-[#0b101d] p-3 flex flex-col">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 pb-2 border-b border-slate-800">
            Explorer — {activeRepo?.name ?? 'No Repo'}
          </div>
          <div className="mt-2 max-h-[500px] overflow-y-auto">
            <FileTree
              nodes={activeRepo?.file_tree ?? []}
              selectedPath={selectedFilePath}
              onSelectFile={async (path) => {
                await onSelectFile(path);
                setViewMode('explorer');
              }}
            />
          </div>
        </div>

        {/* Right Editor */}
        <div className="lg:col-span-9 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('modified')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                viewMode === 'modified'
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#0b101d] text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              Modified Code (Reference)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('original')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                viewMode === 'original'
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#0b101d] text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              Original Code
            </button>
            <button
              type="button"
              onClick={() => setViewMode('patch')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                viewMode === 'patch'
                  ? 'bg-purple-600 text-white'
                  : 'bg-[#0b101d] text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              <FileDiff className="w-3.5 h-3.5" /> Reference Patch (Diff)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('explorer')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                viewMode === 'explorer'
                  ? 'bg-sky-600 text-white'
                  : 'bg-[#0b101d] text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" /> Repo File ({selectedFilePath ?? 'Select file'})
            </button>
          </div>

          {viewMode === 'explorer' ? (
            <>
              <CodeViewer
                value={selectedFileContent || '# Click any file in the Explorer sidebar to inspect its source code.'}
                language={monacoLang(selectedFilePath)}
                title={selectedFilePath ?? 'File Viewer'}
                height="440px"
              />
              {explorerAnalytics && (
                <CodeAnalyticsPanel
                  analytics={explorerAnalytics}
                  title={`Static Code Analytics — ${selectedFilePath}`}
                />
              )}
            </>
          ) : ref ? (
            <>
              {viewMode === 'modified' && (
                <CodeViewer
                  value={ref.modified_code}
                  language={monacoLang(ref.target_file)}
                  title={`${ref.target_file} (Reference Implementation)`}
                  badge={ref.generation_mode === 'live_llm' ? 'Live LLM' : 'Demo Reference'}
                  height="400px"
                />
              )}
              {viewMode === 'original' && (
                <CodeViewer
                  value={ref.original_code}
                  language={monacoLang(ref.target_file)}
                  title={`${ref.target_file} (Original Base)`}
                  height="400px"
                />
              )}
              {viewMode === 'patch' && (
                <CodeViewer
                  value={ref.patch}
                  language="diff"
                  title={`Unified Diff — ${ref.target_file}`}
                  height="400px"
                />
              )}

              <div className="rounded-xl border border-slate-800/90 bg-[#0b101d] p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="md:col-span-2 space-y-1">
                  <div className="text-[11px] font-semibold uppercase text-slate-400">Explanation of Changes</div>
                  <p className="text-slate-200 leading-relaxed">{ref.explanation}</p>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase text-slate-400">Files Affected</div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {ref.files_affected.map((f) => (
                      <span key={f} className="font-mono px-2 py-1 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30">
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {(viewMode === 'original' ? ref.original_analytics : ref.analytics) && (
                <CodeAnalyticsPanel
                  analytics={(viewMode === 'original' ? ref.original_analytics : ref.analytics)!}
                  compareTo={viewMode === 'modified' ? ref.original_analytics : null}
                  title={
                    viewMode === 'original'
                      ? 'Original Code Quality, Complexity & Bugs'
                      : 'Reference Implementation Quality, Complexity & Suggestions'
                  }
                />
              )}
            </>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-16 text-center space-y-3">
              <Sparkles className="w-8 h-8 text-blue-400 mx-auto" />
              <div className="text-sm font-medium text-white">Reference implementation not generated yet</div>
              {activeTask && (
                <button
                  type="button"
                  onClick={() => onGenerateReference(activeTask.task_id, false)}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                >
                  Generate Reference Implementation Now
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
