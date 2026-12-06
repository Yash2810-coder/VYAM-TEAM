import React from 'react';
import {
  Activity,
  ArrowRight,
  Bug,
  CheckCircle2,
  Clock,
  Cpu,
  FolderGit2,
  Gauge,
  ListChecks,
  Play,
  Plus,
  Sparkles,
  Trophy,
  Upload,
  XCircle,
} from 'lucide-react';
import type { DashboardStats, NavTab } from '../types';

interface DashboardViewProps {
  stats: DashboardStats | null;
  onNavigate: (tab: NavTab) => void;
  onLoadSample: () => void;
  onSelectRepo: (repoId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  stats,
  onNavigate,
  onLoadSample,
  onSelectRepo,
}) => {
  const kpis = stats?.kpis;
  const passFail = stats?.charts.test_pass_fail;
  const passedVal = passFail?.is_demo_baseline ? passFail.demo_passed : (passFail?.passed ?? 0);
  const failedVal = passFail?.is_demo_baseline ? passFail.demo_failed : (passFail?.failed ?? 0);
  const totalRing = Math.max(passedVal + failedVal, 1);
  const passPct = Math.round((passedVal / totalRing) * 100);
  const maxCatCount = Math.max(...(stats?.charts.tasks_by_category.map((c) => c.count) ?? [1]), 1);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-r from-[#0d1528] via-[#101833] to-[#171230] p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-xs font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              Team YVAM • Innodata AI Hackathon Prototype
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              NovaCode Bench — Coding Task Factory
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Convert any software repository into reproducible, validated coding benchmarks: static AST analysis,
              task synthesis, reference patches, automated pytest suites, isolated validation, and AI model scoring.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold border border-slate-700 transition cursor-pointer"
            >
              <FolderGit2 className="w-4 h-4 text-blue-400" />
              Reload Sample Repo
            </button>
            <button
              type="button"
              onClick={() => onNavigate('repository')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold border border-slate-700 transition cursor-pointer"
            >
              <Upload className="w-4 h-4 text-purple-400" />
              Import Repo / ZIP
            </button>
            <button
              type="button"
              onClick={() => onNavigate('generate-task')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white text-xs font-semibold shadow-lg shadow-blue-900/30 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Generate Coding Task
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Repositories</span>
            <FolderGit2 className="w-4 h-4 text-blue-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{kpis?.total_repositories ?? 0}</div>
          <div className="mt-1 text-[11px] text-slate-500">Indexed in workspace</div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Generated Tasks</span>
            <ListChecks className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{kpis?.generated_tasks ?? 0}</div>
          <div className="mt-1 text-[11px] text-slate-500">Benchmark specifications</div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Successful Validations</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-400">{kpis?.successful_validations ?? 0}</div>
          <div className="mt-1 text-[11px] text-slate-500">100% pytest pass</div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Failed Validations</span>
            <XCircle className="w-4 h-4 text-rose-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-400">{kpis?.failed_validations ?? 0}</div>
          <div className="mt-1 text-[11px] text-slate-500">Needs patch/test fix</div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Avg Evaluation Score</span>
            <Trophy className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white">{kpis?.average_evaluation_score ?? 0}%</span>
            {kpis?.average_score_is_demo && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Demo Baseline
              </span>
            )}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {kpis?.average_score_is_demo ? 'Run an AI evaluation for live score' : 'From executed pytest runs'}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Chart 1: Task Generation Statistics */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Task Generation by Category</h3>
              <p className="text-xs text-slate-400">Distribution across benchmark types</p>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30">
              Live Store
            </span>
          </div>
          <div className="space-y-3">
            {stats?.charts.tasks_by_category.map((item) => {
              const pct = Math.round((item.count / maxCatCount) * 100);
              return (
                <div key={item.category} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">{item.category}</span>
                    <span className="font-mono text-slate-400">{item.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800/90 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all duration-500"
                      style={{ width: `${Math.max(pct, item.count > 0 ? 12 : 3)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Chart 2: Test Pass / Fail Rates */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Test Pass / Fail Rate</h3>
              <p className="text-xs text-slate-400">Pytest validation outcomes</p>
            </div>
            {passFail?.is_demo_baseline ? (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Demo Baseline
              </span>
            ) : (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Real Execution
              </span>
            )}
          </div>
          <div className="flex items-center justify-center py-3">
            <div className="relative w-36 h-36">
              <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                <circle
                  cx="18"
                  cy="18"
                  r="15.5"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="3.2"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="15.5"
                  fill="none"
                  stroke="url(#passGrad)"
                  strokeWidth="3.2"
                  strokeDasharray={`${passPct} ${100 - passPct}`}
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient id="passGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="100%" stopColor="#3b82f6" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-white">{passPct}%</span>
                <span className="text-[10px] text-slate-400">Pass Rate</span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800/80 text-xs">
            <div className="flex items-center justify-between px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/20">
              <span className="text-emerald-300">Passed</span>
              <span className="font-mono font-semibold text-white">{passedVal}</span>
            </div>
            <div className="flex items-center justify-between px-2 py-1 rounded bg-rose-500/10 border border-rose-500/20">
              <span className="text-rose-300">Failed</span>
              <span className="font-mono font-semibold text-white">{failedVal}</span>
            </div>
          </div>
        </div>

        {/* Chart 3: Model Evaluation Performance */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Model Evaluation Performance</h3>
              <p className="text-xs text-slate-400">Benchmark accuracy comparison</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ai-evaluation')}
              className="text-xs text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 cursor-pointer"
            >
              Evaluate <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="space-y-4">
            {stats?.charts.model_performance.map((m) => (
              <div key={m.model} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-200 font-medium">{m.model}</span>
                    {m.is_demo && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        Demo
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-slate-300">{m.score}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      m.score >= 85
                        ? 'bg-gradient-to-r from-emerald-500 to-blue-500'
                        : m.score >= 65
                        ? 'bg-gradient-to-r from-blue-500 to-purple-500'
                        : 'bg-gradient-to-r from-amber-500 to-rose-500'
                    }`}
                    style={{ width: `${m.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Performance & Code Quality Analytics Section */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Gauge className="w-4 h-4 text-blue-400" />
              Code Quality & Performance Analytics
            </h3>
            <p className="text-xs text-slate-400">
              Aggregated static AST quality scores, Big-O complexity distribution, bug counts, and pytest runtimes
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('code-editor')}
            className="text-xs text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 cursor-pointer"
          >
            Inspect Code Analytics <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400">Avg Code Quality Score</div>
              <div className="mt-1 text-2xl font-bold text-emerald-400">
                {kpis?.average_quality_score ?? 88.0} <span className="text-xs text-slate-500">/ 100</span>
              </div>
            </div>
            <Gauge className="w-6 h-6 text-emerald-400/70" />
          </div>

          <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400">Avg Pytest Runtime</div>
              <div className="mt-1 text-2xl font-bold text-sky-400">
                {kpis?.average_execution_time_ms ?? 0} <span className="text-xs text-slate-500">ms</span>
              </div>
            </div>
            <Clock className="w-6 h-6 text-sky-400/70" />
          </div>

          <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400">Total Bugs Detected</div>
              <div className="mt-1 text-2xl font-bold text-rose-400">
                {kpis?.total_bugs_detected ?? 0}
              </div>
            </div>
            <Bug className="w-6 h-6 text-rose-400/70" />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-4 space-y-2.5">
            <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-purple-400" />
              Time Complexity Distribution
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {(stats?.charts.complexity_distribution ?? []).map((item) => (
                <div
                  key={item.complexity}
                  className="px-3 py-2 rounded-lg bg-[#0b101d] border border-slate-800 flex items-center gap-2 text-xs"
                >
                  <span className="font-mono font-bold text-purple-300">{item.complexity}</span>
                  <span className="text-slate-400">• {item.count} module(s)</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-4 space-y-2.5">
            <div className="text-xs font-semibold text-slate-200">Recent Execution Runtime & Quality</div>
            {(stats?.charts.performance_runs ?? []).length > 0 ? (
              <div className="space-y-2">
                {stats?.charts.performance_runs?.slice(0, 4).map((run, i) => (
                  <div key={i} className="flex items-center justify-between text-xs gap-3">
                    <span className="font-mono text-slate-300 truncate w-28">{run.label}</span>
                    <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-sky-500 to-emerald-500"
                        style={{ width: `${Math.min(run.quality_score, 100)}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] text-sky-300 shrink-0">{run.execution_time_ms} ms</span>
                    <span className="font-mono text-[11px] text-emerald-400 shrink-0">Q:{run.quality_score}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-500">
                Run Validation or AI Evaluation to record live pytest timing & quality trends.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Grid: Recent Projects & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-white">Recent Repositories</h3>
            <button
              type="button"
              onClick={() => onNavigate('repository')}
              className="text-xs text-blue-400 hover:text-blue-300 cursor-pointer"
            >
              Manage all →
            </button>
          </div>
          <div className="space-y-2.5">
            {stats?.recent_repositories.map((repo) => (
              <div
                key={repo.repo_id}
                onClick={() => {
                  onSelectRepo(repo.repo_id);
                  onNavigate('repository');
                }}
                className="flex items-center justify-between p-3 rounded-lg bg-[#0f1628] hover:bg-slate-800/70 border border-slate-800 transition cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium text-white">{repo.name}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {repo.primary_language} • {repo.source_files_count} source • {repo.test_files_count} tests
                  </div>
                </div>
                <span className="text-[11px] uppercase px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                  {repo.source_type}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0b101d] p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-purple-400" />
              Recent Pipeline Activity
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('validation')}
              className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-md bg-blue-600/20 text-blue-300 border border-blue-500/30 hover:bg-blue-600/30 cursor-pointer"
            >
              <Play className="w-3 h-3" /> Quick Validate
            </button>
          </div>
          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {stats?.recent_activity.map((ev, idx) => (
              <div
                key={idx}
                className="flex items-start justify-between gap-3 p-2.5 rounded-lg bg-[#0f1628] border border-slate-800/70 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="text-slate-200">{ev.message}</div>
                  <div className="text-[11px] text-slate-500">{new Date(ev.created_at).toLocaleString()}</div>
                </div>
                <span className="shrink-0 text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 uppercase">
                  {ev.event_type}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
