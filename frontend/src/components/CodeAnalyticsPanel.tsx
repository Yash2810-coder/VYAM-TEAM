import React from 'react';
import {
  Activity,
  AlertTriangle,
  Bug,
  Clock,
  Cpu,
  Gauge,
  HardDrive,
  Lightbulb,
  ShieldCheck,
} from 'lucide-react';
import type { CodeAnalytics } from '../types';

interface CodeAnalyticsPanelProps {
  analytics: CodeAnalytics;
  compareTo?: CodeAnalytics | null;
  title?: string;
}

export const CodeAnalyticsPanel: React.FC<CodeAnalyticsPanelProps> = ({
  analytics,
  compareTo,
  title = 'Code Quality, Complexity & Performance Analytics',
}) => {
  const qualityDelta = compareTo ? Math.round((analytics.quality_score - compareTo.quality_score) * 10) / 10 : null;

  const gradeBadge =
    analytics.quality_score >= 88
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : analytics.quality_score >= 70
      ? 'bg-blue-500/15 text-blue-300 border-blue-500/40'
      : 'bg-amber-500/15 text-amber-300 border-amber-500/40';

  const severityBadge = (sev: string) => {
    if (sev === 'critical') return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    if (sev === 'high') return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    return 'bg-blue-500/15 text-blue-300 border-blue-500/30';
  };

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#0b101d] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Gauge className="w-4 h-4 text-blue-400" />
          <h3 className="text-sm font-semibold text-white">{title}</h3>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono text-slate-400">{analytics.file_path}</span>
          <span className={`px-2 py-0.5 rounded-full font-bold border ${gradeBadge}`}>
            Grade {analytics.grade}
          </span>
        </div>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-3.5">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Code Quality Score</span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white">{analytics.quality_score}</span>
            <span className="text-xs text-slate-400">/ 100</span>
            {qualityDelta !== null && qualityDelta !== 0 && (
              <span className={`text-[11px] font-semibold ${qualityDelta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {qualityDelta > 0 ? `+${qualityDelta}` : qualityDelta}
              </span>
            )}
          </div>
        </div>

        <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-3.5">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Time Complexity</span>
            <Cpu className="w-3.5 h-3.5 text-purple-400" />
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono text-purple-300">{analytics.time_complexity}</div>
          {compareTo && (
            <div className="text-[10px] text-slate-500 mt-0.5">Ref: {compareTo.time_complexity}</div>
          )}
        </div>

        <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-3.5">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Space Complexity</span>
            <HardDrive className="w-3.5 h-3.5 text-sky-400" />
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono text-sky-300">{analytics.space_complexity}</div>
          {compareTo && (
            <div className="text-[10px] text-slate-500 mt-0.5">Ref: {compareTo.space_complexity}</div>
          )}
        </div>

        <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-3.5">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Bugs Detected</span>
            <Bug className="w-3.5 h-3.5 text-rose-400" />
          </div>
          <div className={`mt-1.5 text-2xl font-bold ${analytics.bugs.length ? 'text-rose-400' : 'text-emerald-400'}`}>
            {analytics.bugs.length}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Static + runtime checks</div>
        </div>

        <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-3.5">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Execution / LOC</span>
            <Clock className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-amber-300">
            {analytics.performance?.execution_time_ms != null
              ? `${analytics.performance.execution_time_ms} ms`
              : `${analytics.loc} LOC`}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            Cyclomatic: {analytics.cyclomatic_complexity} • {analytics.function_count} fn(s)
          </div>
        </div>
      </div>

      {/* Sub-score Bars + Performance Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-blue-400" />
            Quality Pillar Breakdown
          </div>
          {[
            { label: 'Maintainability', value: analytics.maintainability_score, color: 'from-blue-500 to-sky-400' },
            { label: 'Reliability', value: analytics.reliability_score, color: 'from-emerald-500 to-teal-400' },
            { label: 'Readability & Docs', value: analytics.readability_score, color: 'from-purple-500 to-indigo-400' },
          ].map((bar) => (
            <div key={bar.label} className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-300">{bar.label}</span>
                <span className="font-mono text-slate-200">{bar.value}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div className={`h-full rounded-full bg-gradient-to-r ${bar.color}`} style={{ width: `${bar.value}%` }} />
              </div>
            </div>
          ))}
          <div className="pt-1 text-[11px] text-slate-400 flex flex-wrap gap-4">
            <span>Docstrings: <strong className="text-slate-200">{analytics.docstring_coverage}%</strong></span>
            <span>Type Hints: <strong className="text-slate-200">{analytics.type_hint_coverage}%</strong></span>
            <span>LOC: <strong className="text-slate-200">{analytics.loc}</strong></span>
          </div>
        </div>

        <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-4 space-y-2.5 text-xs">
          <div className="font-semibold text-slate-200">Complexity & Performance Profile</div>
          <p className="text-slate-400 leading-relaxed">{analytics.complexity_explanation}</p>
          {analytics.performance?.avg_test_duration_ms != null && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="p-2 rounded bg-[#0b101d] border border-slate-800">
                <div className="text-[10px] text-slate-500">Avg Test Duration</div>
                <div className="font-mono text-emerald-300 font-semibold">
                  {analytics.performance.avg_test_duration_ms} ms
                </div>
              </div>
              <div className="p-2 rounded bg-[#0b101d] border border-slate-800">
                <div className="text-[10px] text-slate-500">Slowest Test</div>
                <div className="font-mono text-amber-300 truncate" title={analytics.performance.slowest_test ?? ''}>
                  {analytics.performance.slowest_test ?? 'N/A'} ({analytics.performance.slowest_test_ms ?? 0} ms)
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bugs & Suggestions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-4 space-y-2.5">
          <div className="text-xs font-semibold text-white flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
            Detected Bugs & Edge-Case Risks ({analytics.bugs.length})
          </div>
          {analytics.bugs.length > 0 ? (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {analytics.bugs.map((bug, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-[#0b101d] border border-slate-800 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-200">{bug.title}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase border ${severityBadge(bug.severity)}`}>
                      {bug.severity}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">{bug.detail}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-emerald-400 py-3">
              Zero static anti-patterns or failing runtime bugs detected.
            </div>
          )}
        </div>

        <div className="rounded-lg bg-[#0f1628] border border-slate-800 p-4 space-y-2.5">
          <div className="text-xs font-semibold text-white flex items-center gap-1.5">
            <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
            Optimization & Quality Suggestions ({analytics.suggestions.length})
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {analytics.suggestions.map((sug, idx) => (
              <div key={idx} className="p-2.5 rounded-lg bg-[#0b101d] border border-slate-800 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-sky-300">{sug.title}</span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] uppercase bg-slate-800 text-slate-300">
                    {sug.priority}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">{sug.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Per-Function Complexity Breakdown */}
      {analytics.functions.length > 0 && (
        <div className="rounded-lg bg-[#0f1628] border border-slate-800 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-800 text-xs font-semibold text-slate-200">
            Per-Function Complexity & Coverage Breakdown
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-800 bg-[#0b101d]">
                <tr>
                  <th className="py-2 px-3">Function</th>
                  <th className="py-2 px-3">Time</th>
                  <th className="py-2 px-3">Space</th>
                  <th className="py-2 px-3">Cyclomatic</th>
                  <th className="py-2 px-3">Lines</th>
                  <th className="py-2 px-3">Docs / Types</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {analytics.functions.map((fn) => (
                  <tr key={`${fn.name}-${fn.line}`} className="hover:bg-slate-800/30">
                    <td className="py-2 px-3 font-mono text-slate-200">
                      {fn.name}() <span className="text-slate-500">L{fn.line}</span>
                    </td>
                    <td className="py-2 px-3 font-mono text-purple-300">{fn.time_complexity}</td>
                    <td className="py-2 px-3 font-mono text-sky-300">{fn.space_complexity}</td>
                    <td className="py-2 px-3 font-mono text-slate-300">{fn.cyclomatic_complexity}</td>
                    <td className="py-2 px-3 text-slate-400">{fn.lines}</td>
                    <td className="py-2 px-3 text-[11px]">
                      <span className={fn.has_docstring ? 'text-emerald-400' : 'text-slate-500'}>
                        {fn.has_docstring ? 'Doc ✓' : 'No Doc'}
                      </span>
                      {' • '}
                      <span className={fn.has_type_hints ? 'text-emerald-400' : 'text-slate-500'}>
                        {fn.has_type_hints ? 'Typed ✓' : 'Untyped'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
