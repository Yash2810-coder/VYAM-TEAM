import React from 'react';
import { ArrowRight, CheckCircle2, Clock, FlaskConical, RefreshCw, Sparkles, XCircle } from 'lucide-react';
import type { BenchmarkTask, NavTab } from '../types';
import { CodeViewer } from './CodeViewer';

interface TestSuiteViewProps {
  activeTask: BenchmarkTask | null;
  loading: boolean;
  onGenerateTests: (taskId: string, regenerate: boolean) => Promise<void>;
  onNavigate: (tab: NavTab) => void;
}

export const TestSuiteView: React.FC<TestSuiteViewProps> = ({
  activeTask,
  loading,
  onGenerateTests,
  onNavigate,
}) => {
  const suite = activeTask?.test_suite;
  const latestResults = activeTask?.validation?.test_results ?? [];
  const resultMap = new Map(latestResults.map((r) => [r.name, r]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0b101d] p-4">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-purple-400" />
            Automated Benchmark Test Suite ({activeTask?.language ?? 'Multi-Language'})
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {activeTask ? `Task: ${activeTask.title}` : 'Select a benchmark task to generate automated tests.'}
          </p>
        </div>
        {activeTask && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => onGenerateTests(activeTask.task_id, Boolean(suite))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              {suite ? <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> : <Sparkles className="w-3.5 h-3.5" />}
              {suite ? 'Regenerate Pytest Suite' : 'Generate Pytest Suite'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('validation')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
            >
              Proceed to Validation <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {suite ? (
        <>
          {/* Structured Test Cases Table */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0b101d] overflow-hidden">
            <div className="px-4 py-3 bg-[#0f1628] border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold text-white">
                Generated Test Cases ({suite.test_cases.length})
              </span>
              <span className="text-[11px] font-mono text-slate-400">{suite.test_file_name}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-slate-800 bg-[#0b101d]">
                  <tr>
                    <th className="py-2.5 px-4">Test Name</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3">Expected Result</th>
                    <th className="py-2.5 px-3">Actual Result</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {suite.test_cases.map((tc) => {
                    const live = resultMap.get(tc.name);
                    const status = live?.status ?? tc.status ?? 'pending';
                    const actual = live?.actual_result ?? tc.actual_result ?? 'Not executed yet';
                    return (
                      <tr key={tc.name} className="hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-mono text-sky-300 break-all max-w-[190px]">{tc.name}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 text-[10px] uppercase">
                            {tc.category}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-300 min-w-[180px]">{tc.description}</td>
                        <td className="py-2.5 px-3 text-slate-300 min-w-[150px]">{tc.expected_result}</td>
                        <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px] min-w-[140px]">{actual}</td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {status === 'passed' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Passed
                            </span>
                          ) : status === 'failed' || status === 'error' ? (
                            <span className="inline-flex items-center gap-1 text-rose-400 font-medium">
                              <XCircle className="w-3.5 h-3.5" /> {status}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400">
                              <Clock className="w-3.5 h-3.5" /> Pending
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <CodeViewer
            value={suite.test_code}
            language={
              suite.test_file_name.endsWith('.c')
                ? 'c'
                : suite.test_file_name.endsWith('.cpp')
                ? 'cpp'
                : suite.test_file_name.endsWith('.java')
                ? 'java'
                : 'python'
            }
            title={`tests/${suite.test_file_name}`}
            badge={suite.generation_mode === 'live_llm' ? 'Live LLM' : `Demo ${activeTask?.language ?? ''} Suite`}
            height="360px"
          />
        </>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-16 text-center space-y-3">
          <FlaskConical className="w-8 h-8 text-purple-400 mx-auto" />
          <div className="text-sm font-medium text-white">No test suite generated yet</div>
          {activeTask && (
            <button
              type="button"
              onClick={() => onGenerateTests(activeTask.task_id, false)}
              className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-xs font-semibold text-white cursor-pointer"
            >
              Generate Pytest Suite Now
            </button>
          )}
        </div>
      )}
    </div>
  );
};
