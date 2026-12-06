import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import type { BenchmarkTask, NavTab } from '../types';
import { CodeAnalyticsPanel } from './CodeAnalyticsPanel';

interface ValidationViewProps {
  activeTask: BenchmarkTask | null;
  loading: boolean;
  onRunValidation: (taskId: string, includeRegression: boolean) => Promise<void>;
  onNavigate: (tab: NavTab) => void;
}

export const ValidationView: React.FC<ValidationViewProps> = ({
  activeTask,
  loading,
  onRunValidation,
  onNavigate,
}) => {
  const [includeRegression, setIncludeRegression] = useState(true);
  const val = activeTask?.validation;

  const statusColors: Record<string, string> = {
    Passed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    'Partially Passed': 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    Failed: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    'Compilation Error': 'bg-rose-500/20 text-rose-200 border-rose-500/50',
    'Runtime Error': 'bg-rose-500/20 text-rose-200 border-rose-500/50',
    Timeout: 'bg-amber-500/20 text-amber-200 border-amber-500/50',
    Error: 'bg-rose-500/20 text-rose-200 border-rose-500/50',
  };

  return (
    <div className="space-y-5">
      {/* Action Header */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0b101d] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Task Package Validation Engine
          </div>
          <p className="text-xs text-slate-400">
            {activeTask
              ? `Validates reference patch for "${activeTask.title}" against generated & regression pytest suites.`
              : 'Select a task from Task Library to run validation.'}
          </p>
        </div>

        {activeTask && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeRegression}
                onChange={(e) => setIncludeRegression(e.target.checked)}
                className="rounded border-slate-600 bg-slate-800 text-blue-500"
              />
              Include existing regression tests
            </label>
            <button
              type="button"
              disabled={loading}
              onClick={() => onRunValidation(activeTask.task_id, includeRegression)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-blue-600 hover:from-emerald-500 hover:to-blue-500 text-xs font-bold text-white shadow-lg shadow-emerald-950/40 transition cursor-pointer disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              {loading ? 'Executing Pytest...' : 'VALIDATE'}
            </button>
            {val && (
              <button
                type="button"
                onClick={() => onNavigate('ai-evaluation')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 cursor-pointer"
              >
                Evaluate AI Solution <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Validation Output */}
      {val ? (
        <>
          {/* Isolation transparency notice */}
          <div
            className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-3 ${
              val.isolation_mode === 'docker'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            }`}
          >
            {val.isolation_mode === 'docker' ? (
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div>
              <span className="font-semibold uppercase tracking-wide mr-2">
                Runner Mode: {val.isolation_mode === 'docker' ? 'Docker Container' : 'Restricted Subprocess Runner'}
              </span>
              <span className="text-slate-300">{val.isolation_note}</span>
            </div>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-4">
              <div className="text-xs text-slate-400">Final Status</div>
              <div className="mt-2">
                <span className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-bold border ${statusColors[val.status] ?? ''}`}>
                  {val.status}
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-4">
              <div className="text-xs text-slate-400">Pass Percentage</div>
              <div className="mt-1 text-2xl font-bold text-white">{val.pass_percentage}%</div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-blue-500"
                  style={{ width: `${val.pass_percentage}%` }}
                />
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-4">
              <div className="text-xs text-slate-400">Passed Tests</div>
              <div className="mt-1 text-2xl font-bold text-emerald-400">{val.passed_tests}</div>
              <div className="text-[11px] text-slate-500">of {val.total_tests} total</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-4">
              <div className="text-xs text-slate-400">Failed / Error</div>
              <div className="mt-1 text-2xl font-bold text-rose-400">{val.failed_tests}</div>
              <div className="text-[11px] text-slate-500">real pytest assertions</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-4">
              <div className="text-xs text-slate-400">Execution Time</div>
              <div className="mt-1 text-2xl font-bold text-sky-400">{val.execution_time_ms} ms</div>
              <div className="text-[11px] text-emerald-400">
                {val.compile_time_ms != null ? `Compile: ${val.compile_time_ms} ms` : 'Real Execution'}
              </div>
            </div>
          </div>

          {val.error_summary && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-1.5 text-xs">
              <div className="font-semibold text-rose-200 flex items-center gap-2">
                <XCircle className="w-4 h-4 text-rose-400" />
                Error Diagnostics ({val.status})
              </div>
              <pre className="font-mono text-[11px] text-rose-100 whitespace-pre-wrap">{val.error_summary}</pre>
            </div>
          )}

          {/* Detailed Test Results */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0b101d] overflow-hidden">
            <div className="px-4 py-3 bg-[#0f1628] border-b border-slate-800 text-xs font-semibold text-white">
              Executed Test Cases ({val.test_results.length})
            </div>
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-slate-800 bg-[#0b101d] sticky top-0">
                  <tr>
                    <th className="py-2 px-4">Test Case</th>
                    <th className="py-2 px-3">Category</th>
                    <th className="py-2 px-3">Actual Result</th>
                    <th className="py-2 px-3">Duration</th>
                    <th className="py-2 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {val.test_results.map((t, idx) => (
                    <tr key={`${t.name}-${idx}`} className="hover:bg-slate-800/40">
                      <td className="py-2 px-4 font-mono text-slate-200">{t.name}</td>
                      <td className="py-2 px-3">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] uppercase">
                          {t.category}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">{t.actual_result}</td>
                      <td className="py-2 px-3 text-slate-400 font-mono">{t.duration_ms ?? 0} ms</td>
                      <td className="py-2 px-4 text-right">
                        {t.status === 'passed' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Passed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-400 font-medium">
                            <XCircle className="w-3.5 h-3.5" /> {t.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Terminal Output */}
          <div className="rounded-xl border border-slate-800/90 bg-[#070a12] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#0f1628] border-b border-slate-800 flex items-center gap-2 text-xs font-semibold text-slate-300">
              <Terminal className="w-4 h-4 text-blue-400" />
              Validation Terminal Output (pytest -v)
            </div>
            <pre className="p-4 text-xs font-mono text-slate-300 overflow-x-auto max-h-72 whitespace-pre-wrap leading-relaxed">
              {val.logs}
            </pre>
          </div>

          {val.analytics && (
            <CodeAnalyticsPanel
              analytics={val.analytics}
              title="Reference Implementation Quality, Complexity & Performance Analytics"
            />
          )}
        </>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-16 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
          <div className="text-sm font-medium text-white">Task has not been validated yet</div>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Click the VALIDATE button above to patch a temporary isolated workspace with the reference
            implementation and run pytest against both generated and existing regression tests.
          </p>
        </div>
      )}
    </div>
  );
};
