import React, { useEffect, useRef, useState } from 'react';
import {
  Bug,
  Code2,
  FolderGit2,
  Gauge,
  GitBranch,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import type { NavTab, ProjectAudit, RepositoryAnalysis } from '../types';
import { FileTree } from './FileTree';

interface RepositoryViewProps {
  repositories: RepositoryAnalysis[];
  activeRepo: RepositoryAnalysis | null;
  loading: boolean;
  onSelectRepo: (repoId: string) => void;
  onLoadSample: () => Promise<void>;
  onUploadZip: (file: File) => Promise<void>;
  onImportGitHub: (url: string, branch?: string) => Promise<void>;
  onReanalyze: (repoId: string) => Promise<void>;
  onOpenFileInEditor: (path: string) => void;
  onNavigate: (tab: NavTab) => void;
}

export const RepositoryView: React.FC<RepositoryViewProps> = ({
  repositories,
  activeRepo,
  loading,
  onSelectRepo,
  onLoadSample,
  onUploadZip,
  onImportGitHub,
  onReanalyze,
  onOpenFileInEditor,
  onNavigate,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [githubUrl, setGithubUrl] = useState('');
  const [branch, setBranch] = useState('');
  const [selectedTreePath, setSelectedTreePath] = useState<string | null>(null);
  const [audit, setAudit] = useState<ProjectAudit | null>(null);
  const [auditing, setAuditing] = useState(false);

  useEffect(() => {
    setAudit(null);
  }, [activeRepo?.repo_id]);

  const handleEvaluateProject = async () => {
    if (!activeRepo) return;
    setAuditing(true);
    try {
      const res = await api.evaluateProject(activeRepo.repo_id);
      setAudit(res.audit);
    } catch {
      setAudit(null);
    } finally {
      setAuditing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await onUploadZip(file);
      e.target.value = '';
    }
  };

  const handleGitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubUrl.trim()) return;
    await onImportGitHub(githubUrl.trim(), branch.trim() || undefined);
    setGithubUrl('');
    setBranch('');
  };

  return (
    <div className="space-y-6">
      {/* Intake Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Sample / Selector */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0b101d] p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <FolderGit2 className="w-4 h-4 text-blue-400" />
            Workspace Repositories
          </div>
          <select
            value={activeRepo?.repo_id ?? ''}
            onChange={(e) => onSelectRepo(e.target.value)}
            className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
          >
            {repositories.map((r) => (
              <option key={r.repo_id} value={r.repo_id}>
                {r.name} ({r.primary_language})
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={onLoadSample}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 transition cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-400" />
              Load Sample Repo
            </button>
            {activeRepo && (
              <button
                type="button"
                disabled={loading}
                onClick={() => onReanalyze(activeRepo.repo_id)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-xs font-medium text-blue-300 border border-blue-500/30 transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Re-analyze
              </button>
            )}
          </div>
        </div>

        {/* Upload ZIP */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0b101d] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Upload className="w-4 h-4 text-purple-400" />
              Upload ZIP Archive
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
              <ShieldCheck className="w-3 h-3" /> Safe Path Check
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Upload a compressed project (.zip, max 25 MB). Traversal paths & symlinks are blocked.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2.5 px-4 rounded-lg border border-dashed border-slate-600 hover:border-purple-500 bg-[#0f1628] hover:bg-purple-500/10 text-xs font-medium text-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            Click to Choose .ZIP Repository
          </button>
        </div>

        {/* GitHub Clone */}
        <form onSubmit={handleGitSubmit} className="rounded-xl border border-slate-800/90 bg-[#0b101d] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <GitBranch className="w-4 h-4 text-sky-400" />
            Clone Public GitHub URL
          </div>
          <input
            type="url"
            placeholder="https://github.com/owner/repo"
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
            className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Branch (optional)"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className="w-36 rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={loading || !githubUrl.trim()}
              className="flex-1 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
            >
              Clone & Analyze
            </button>
          </div>
        </form>
      </div>

      {/* Repository Analysis Summary */}
      {activeRepo && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-4">
              <div className="text-xs text-slate-400">Repository</div>
              <div className="mt-1 text-sm font-bold text-white truncate">{activeRepo.name}</div>
              <div className="text-[11px] text-slate-500 uppercase mt-0.5">{activeRepo.source_type}</div>
            </div>
            <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-4">
              <div className="text-xs text-slate-400">Primary Language</div>
              <div className="mt-1 text-lg font-bold text-blue-400">{activeRepo.primary_language}</div>
            </div>
            <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-4">
              <div className="text-xs text-slate-400">Source Files</div>
              <div className="mt-1 text-lg font-bold text-white">{activeRepo.source_files_count}</div>
            </div>
            <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-4">
              <div className="text-xs text-slate-400">Existing Test Files</div>
              <div className="mt-1 text-lg font-bold text-purple-400">{activeRepo.test_files_count}</div>
            </div>
            <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-4 flex flex-col justify-between">
              <div>
                <div className="text-xs text-slate-400">Lines of Code</div>
                <div className="mt-1 text-lg font-bold text-emerald-400">{activeRepo.total_lines}</div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('generate-task')}
                className="mt-2 text-xs text-blue-400 hover:text-blue-300 text-left font-medium cursor-pointer"
              >
                Generate Task from Repo →
              </button>
            </div>
          </div>

          {/* Explorer + AST Symbols */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 rounded-xl border border-slate-800/90 bg-[#0b101d] p-4">
              <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-800">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Project Structure
                </h3>
                <span className="text-[11px] text-slate-500">{activeRepo.total_files} files</span>
              </div>
              <div className="max-h-96 overflow-y-auto">
                <FileTree
                  nodes={activeRepo.file_tree}
                  selectedPath={selectedTreePath}
                  onSelectFile={(path) => {
                    setSelectedTreePath(path);
                    onOpenFileInEditor(path);
                  }}
                />
              </div>
            </div>

            <div className="lg:col-span-8 rounded-xl border border-slate-800/90 bg-[#0b101d] p-4 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-400" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Discovered AST Symbols & Language Breakdown
                  </h3>
                </div>
                <div className="flex gap-2">
                  {Object.entries(activeRepo.languages).map(([lang, count]) => (
                    <span
                      key={lang}
                      className="text-[11px] px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30"
                    >
                      {lang}: {count}
                    </span>
                  ))}
                </div>
              </div>

              <div className="max-h-80 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-400 border-b border-slate-800 sticky top-0 bg-[#0b101d]">
                    <tr>
                      <th className="py-2 px-2">Symbol</th>
                      <th className="py-2 px-2">Kind</th>
                      <th className="py-2 px-2">File</th>
                      <th className="py-2 px-2">Line</th>
                      <th className="py-2 px-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {activeRepo.symbols.map((sym, i) => (
                      <tr key={`${sym.file}-${sym.name}-${i}`} className="hover:bg-slate-800/40">
                        <td className="py-2 px-2 font-mono text-slate-200 max-w-[220px] break-all">{sym.signature}</td>
                        <td className="py-2 px-2 whitespace-nowrap">
                          <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 text-[10px]">
                            {sym.kind}
                          </span>
                        </td>
                        <td className="py-2 px-2 font-mono text-slate-400 break-all">{sym.file}</td>
                        <td className="py-2 px-2 text-slate-500 whitespace-nowrap">L{sym.line}</td>
                        <td className="py-2 px-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenFileInEditor(sym.file)}
                            className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 cursor-pointer"
                          >
                            <Code2 className="w-3.5 h-3.5" /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!activeRepo.symbols.length && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">
                          No source symbols detected in this repository.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Whole-Project Quality & Bug Evaluation */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0b101d] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-blue-400" />
                  Project-Wide Source Code Audit &amp; Bug Scanner
                </h3>
                <p className="text-xs text-slate-400">
                  Scan all Python, C, C++, and Java source files in {activeRepo.name} for quality, complexity, and bugs.
                </p>
              </div>
              <button
                type="button"
                disabled={auditing}
                onClick={handleEvaluateProject}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                <Bug className={`w-3.5 h-3.5 ${auditing ? 'animate-spin' : ''}`} />
                {auditing ? 'Scanning Project...' : 'Evaluate Project & Detect Bugs'}
              </button>
            </div>

            {audit && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-lg bg-[#0f1628] border border-slate-800">
                    <div className="text-slate-400">Files Analyzed</div>
                    <div className="mt-1 text-xl font-bold text-white">{audit.files_analyzed}</div>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#0f1628] border border-slate-800">
                    <div className="text-slate-400">Average Project Quality</div>
                    <div className="mt-1 text-xl font-bold text-emerald-400">{audit.average_quality_score} / 100</div>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#0f1628] border border-slate-800">
                    <div className="text-slate-400">Static Bugs / Risks Found</div>
                    <div className={`mt-1 text-xl font-bold ${audit.total_bugs ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {audit.total_bugs}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-400 border-b border-slate-800 bg-[#0f1628]">
                      <tr>
                        <th className="py-2 px-3">Source File</th>
                        <th className="py-2 px-3">Language</th>
                        <th className="py-2 px-3">Quality</th>
                        <th className="py-2 px-3">Time</th>
                        <th className="py-2 px-3">Space</th>
                        <th className="py-2 px-3">Bugs</th>
                        <th className="py-2 px-3 text-right">Inspect</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {audit.file_reports.map((fr) => (
                        <tr key={fr.file_path} className="hover:bg-slate-800/30">
                          <td className="py-2 px-3 font-mono text-slate-200">{fr.file_path}</td>
                          <td className="py-2 px-3 text-blue-300">{fr.language}</td>
                          <td className="py-2 px-3 font-semibold text-emerald-400">
                            {fr.quality_score} ({fr.grade})
                          </td>
                          <td className="py-2 px-3 font-mono text-purple-300">{fr.time_complexity}</td>
                          <td className="py-2 px-3 font-mono text-sky-300">{fr.space_complexity}</td>
                          <td className={`py-2 px-3 font-mono ${fr.bug_count ? 'text-rose-400' : 'text-emerald-400'}`}>
                            {fr.bug_count}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => onOpenFileInEditor(fr.file_path)}
                              className="text-blue-400 hover:text-blue-300 cursor-pointer"
                            >
                              Open →
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
