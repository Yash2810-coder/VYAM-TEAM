import React, { useEffect, useState } from 'react';
import { Download, FileJson, FileText, FileSpreadsheet } from 'lucide-react';
import { api } from '../api';
import type { BenchmarkReport } from '../types';
import { CodeAnalyticsPanel } from './CodeAnalyticsPanel';

interface ReportsViewProps {
  reports: BenchmarkReport[];
}

export const ReportsView: React.FC<ReportsViewProps> = ({ reports }) => {
  const [selected, setSelected] = useState<BenchmarkReport | null>(reports[0] ?? null);

  useEffect(() => {
    if (reports.length > 0 && (!selected || !reports.some((r) => r.report_id === selected.report_id))) {
      setSelected(reports[0]);
    }
  }, [reports, selected]);

  const execData = selected?.summary?.evaluation ?? selected?.summary?.validation;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Report List */}
      <div className="lg:col-span-4 rounded-xl border border-slate-800/90 bg-[#0b101d] p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Generated Reports ({reports.length})
          </h3>
        </div>
        <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
          {reports.map((rep) => {
            const active = selected?.report_id === rep.report_id;
            return (
              <button
                key={rep.report_id}
                type="button"
                onClick={() => setSelected(rep)}
                className={`w-full text-left p-3 rounded-lg border transition cursor-pointer ${
                  active
                    ? 'bg-[#131d36] border-blue-500/60'
                    : 'bg-[#0f1628] border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono text-slate-400">{rep.report_id}</span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded font-medium ${
                      rep.final_status === 'Passed'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {rep.final_status} ({rep.pass_percentage}%)
                  </span>
                </div>
                <div className="mt-1 text-xs font-semibold text-white line-clamp-2">{rep.title}</div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {new Date(rep.created_at).toLocaleString()}
                </div>
              </button>
            );
          })}
          {!reports.length && (
            <div className="py-12 text-center text-xs text-slate-500">
              Run Validation or AI Evaluation to generate downloadable benchmark reports.
            </div>
          )}
        </div>
      </div>

      {/* Report Detail */}
      <div className="lg:col-span-8 rounded-xl border border-slate-800/90 bg-[#0b101d] p-5">
        {selected ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs font-mono text-blue-400">{selected.report_id}</div>
                <h2 className="text-lg font-bold text-white mt-0.5">{selected.title}</h2>
                <div className="text-xs text-slate-400 mt-1">
                  Repository: <span className="text-slate-200">{selected.repo_name}</span> • Generated{' '}
                  {new Date(selected.created_at).toLocaleString()}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={api.getReportDownloadUrl(selected.report_id, 'json')}
                  download={`${selected.report_id}.json`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition"
                >
                  <FileJson className="w-3.5 h-3.5" /> Export JSON
                </a>
                <a
                  href={api.getReportDownloadUrl(selected.report_id, 'md')}
                  download={`${selected.report_id}.md`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 transition"
                >
                  <Download className="w-3.5 h-3.5" /> Export MD
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#0f1628] border border-slate-800">
                <div className="text-slate-400">Benchmark Status</div>
                <div className="mt-1 font-bold text-white">{selected.final_status}</div>
              </div>
              <div className="p-3 rounded-lg bg-[#0f1628] border border-slate-800">
                <div className="text-slate-400">Score</div>
                <div className="mt-1 font-bold text-emerald-400">{selected.pass_percentage}%</div>
              </div>
              <div className="p-3 rounded-lg bg-[#0f1628] border border-slate-800">
                <div className="text-slate-400">Difficulty</div>
                <div className="mt-1 font-bold text-purple-300">
                  {selected.summary?.task?.difficulty ?? 'Intermediate'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#0f1628] border border-slate-800">
                <div className="text-slate-400">Category</div>
                <div className="mt-1 font-bold text-blue-300">
                  {selected.summary?.task?.category ?? 'Bug fixing'}
                </div>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-lg bg-[#0f1628] border border-slate-800 space-y-1">
                <div className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-blue-400" /> Task Description
                </div>
                <p className="text-slate-300 leading-relaxed">{selected.summary?.task?.description}</p>
              </div>

              <div className="p-3.5 rounded-lg bg-[#0f1628] border border-slate-800 space-y-1">
                <div className="font-semibold text-slate-300">Reference Implementation Summary</div>
                <p className="text-slate-300 leading-relaxed">{selected.summary?.reference_explanation}</p>
              </div>
            </div>

            {execData?.logs && (
              <div className="rounded-xl border border-slate-800 bg-[#070a12] overflow-hidden">
                <div className="px-4 py-2 bg-[#0f1628] border-b border-slate-800 text-xs font-semibold text-slate-300">
                  Execution Logs
                </div>
                <pre className="p-3 text-[11px] font-mono text-slate-300 max-h-56 overflow-y-auto whitespace-pre-wrap">
                  {execData.logs}
                </pre>
              </div>
            )}

            {execData?.analytics && (
              <CodeAnalyticsPanel
                analytics={execData.analytics}
                compareTo={execData.reference_analytics}
                title="Code Quality, Complexity, Bugs & Performance Breakdown"
              />
            )}
          </div>
        ) : (
          <div className="py-20 text-center space-y-2">
            <FileSpreadsheet className="w-8 h-8 text-slate-500 mx-auto" />
            <div className="text-sm text-slate-300">Select a report to preview and export</div>
          </div>
        )}
      </div>
    </div>
  );
};
