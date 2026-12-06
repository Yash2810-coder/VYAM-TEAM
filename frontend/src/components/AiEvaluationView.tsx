import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Play, Sparkles, Terminal, Trophy, XCircle } from 'lucide-react';
import { api } from '../api';
import type { BenchmarkTask, EvaluationResult, NavTab } from '../types';
import { CodeAnalyticsPanel } from './CodeAnalyticsPanel';
import { CodeViewer } from './CodeViewer';

interface AiEvaluationViewProps {
  tasks: BenchmarkTask[];
  activeTask: BenchmarkTask | null;
  evaluations: EvaluationResult[];
  loading: boolean;
  onSelectTask: (task: BenchmarkTask) => void;
  onRunEvaluation: (payload: {
    task_id: string;
    model_name: string;
    target_file: string;
    solution_code: string;
  }) => Promise<EvaluationResult | null>;
  onNavigate: (tab: NavTab) => void;
}

export const AiEvaluationView: React.FC<AiEvaluationViewProps> = ({
  tasks,
  activeTask,
  evaluations,
  loading,
  onSelectTask,
  onRunEvaluation,
  onNavigate,
}) => {
  const [modelName, setModelName] = useState('Candidate-AI-Model');
  const [solutionCode, setSolutionCode] = useState('');
  const [presets, setPresets] = useState<{ id: string; label: string; model_name: string; code: string }[]>([]);
  const [latestEval, setLatestEval] = useState<EvaluationResult | null>(null);
  const [editorTab, setEditorTab] = useState<'submit' | 'diff'>('submit');
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!activeTask) return;
    api
      .getEvalPresets(activeTask.task_id)
      .then((res) => {
        setPresets(res.presets);
        if (res.presets.length > 0 && !solutionCode) {
          setSolutionCode(res.presets[0].code);
          setModelName(res.presets[0].model_name);
        }
      })
      .catch(() => {});
  }, [activeTask?.task_id]);

  useEffect(() => {
    if (activeTask) {
      const match = evaluations.find((e) => e.task_id === activeTask.task_id);
      setLatestEval(match ?? null);
    }
  }, [activeTask?.task_id, evaluations]);

  const handleApplyPreset = (presetId: string) => {
    const found = presets.find((p) => p.id === presetId);
    if (found) {
      setSolutionCode(found.code);
      setModelName(found.model_name);
      setAiNotice(null);
    }
  };

  const handleGenerateWithAi = async () => {
    if (!activeTask) return;
    setGeneratingAi(true);
    setAiNotice(null);
    try {
      const res = await api.generateAiSolution(activeTask.task_id);
      if (res.generated && res.code) {
        setSolutionCode(res.code);
        setModelName(res.model_name);
        setAiNotice(`Generated candidate solution via ${res.model_name}: ${res.summary ?? ''}`);
      } else {
        setAiNotice(res.error || 'Live AI not configured. Connect an API key or Ollama in Settings.');
      }
    } catch (err) {
      setAiNotice(err instanceof Error ? err.message : 'Failed to generate AI solution');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleRun = async () => {
    if (!activeTask || !solutionCode.trim()) return;
    const res = await onRunEvaluation({
      task_id: activeTask.task_id,
      model_name: modelName.trim() || 'Candidate-AI-Model',
      target_file: activeTask.target_file,
      solution_code: solutionCode,
    });
    if (res) setLatestEval(res);
  };

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0b101d] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              AI Model Solution Evaluator
            </h2>
            <p className="text-xs text-slate-400">
              Submit any AI-generated implementation and execute real pytest benchmark + regression tests.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={generatingAi || !activeTask}
              onClick={handleGenerateWithAi}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-600/80 to-blue-600/80 hover:from-purple-500 hover:to-blue-500 text-xs font-semibold text-white border border-purple-400/40 transition cursor-pointer disabled:opacity-50"
            >
              <Sparkles className={`w-3.5 h-3.5 ${generatingAi ? 'animate-spin' : ''}`} />
              {generatingAi ? 'Calling Live AI...' : 'Generate Solution with Live AI'}
            </button>
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleApplyPreset(p.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700 transition cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-purple-400" />
                {p.label}
              </button>
            ))}
          </div>
        </div>
        {aiNotice && (
          <div className="p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/30 text-xs text-blue-200">
            {aiNotice}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5 space-y-1">
            <label className="text-xs text-slate-400">Benchmark Task</label>
            <select
              value={activeTask?.task_id ?? ''}
              onChange={(e) => {
                const found = tasks.find((t) => t.task_id === e.target.value);
                if (found) {
                  setSolutionCode('');
                  onSelectTask(found);
                }
              }}
              className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-xs text-slate-100"
            >
              {tasks.map((t) => (
                <option key={t.task_id} value={t.task_id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 space-y-1">
            <label className="text-xs text-slate-400">Evaluated Model / Candidate Name</label>
            <input
              type="text"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-xs text-slate-100"
            />
          </div>

          <div className="md:col-span-3 flex gap-2">
            <button
              type="button"
              disabled={loading || !activeTask}
              onClick={handleRun}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {loading ? 'Evaluating...' : 'Run Evaluation'}
            </button>
          </div>
        </div>
      </div>

      {/* Editor Tabs */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEditorTab('submit')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                editorTab === 'submit' ? 'bg-blue-600 text-white' : 'bg-[#0b101d] text-slate-300 border border-slate-800'
              }`}
            >
              Candidate Solution ({activeTask?.target_file ?? 'code'})
            </button>
            <button
              type="button"
              disabled={!latestEval}
              onClick={() => setEditorTab('diff')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40 ${
                editorTab === 'diff' ? 'bg-purple-600 text-white' : 'bg-[#0b101d] text-slate-300 border border-slate-800'
              }`}
            >
              Diff vs Reference Implementation
            </button>
          </div>
          {latestEval && (
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 cursor-pointer"
            >
              View Generated Report <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {editorTab === 'submit' ? (
          <CodeViewer
            value={solutionCode}
            onChange={setSolutionCode}
            readOnly={false}
            language={
              activeTask?.target_file.endsWith('.c')
                ? 'c'
                : activeTask?.target_file.endsWith('.cpp')
                ? 'cpp'
                : activeTask?.target_file.endsWith('.java')
                ? 'java'
                : 'python'
            }
            title={`Editable Candidate Code — ${activeTask?.target_file ?? ''}`}
            badge="Editable"
            height="340px"
          />
        ) : (
          <CodeViewer
            value={latestEval?.diff_vs_reference ?? ''}
            readOnly
            language="diff"
            title="Diff: Reference Implementation vs Candidate Solution"
            height="340px"
          />
        )}
      </div>

      {/* Evaluation Results */}
      {latestEval && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-4">
              <div className="text-[11px] text-slate-400">Evaluation Score</div>
              <div className="mt-1 text-2xl font-bold text-blue-400">{latestEval.evaluation_score}%</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-4">
              <div className="text-[11px] text-slate-400">Total Tests</div>
              <div className="mt-1 text-2xl font-bold text-white">{latestEval.total_tests}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-4">
              <div className="text-[11px] text-slate-400">Passed</div>
              <div className="mt-1 text-2xl font-bold text-emerald-400">{latestEval.passed_tests}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-4">
              <div className="text-[11px] text-slate-400">Failed</div>
              <div className="mt-1 text-2xl font-bold text-rose-400">{latestEval.failed_tests}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-4">
              <div className="text-[11px] text-slate-400">Execution Time</div>
              <div className="mt-1 text-xl font-bold text-sky-400">{latestEval.execution_time_ms} ms</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-4">
              <div className="text-[11px] text-slate-400">Verification</div>
              <div className={`mt-2 inline-flex items-center gap-1 text-xs font-semibold ${latestEval.status === 'Passed' ? 'text-emerald-400' : 'text-amber-300'}`}>
                <CheckCircle2 className="w-3.5 h-3.5" /> {latestEval.status}
              </div>
            </div>
          </div>

          {latestEval.error_summary && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-1.5 text-xs">
              <div className="font-semibold text-rose-200 flex items-center gap-2">
                <XCircle className="w-4 h-4 text-rose-400" />
                Compiler / Runtime Error Diagnostics ({latestEval.status})
              </div>
              <pre className="font-mono text-[11px] text-rose-100 whitespace-pre-wrap">{latestEval.error_summary}</pre>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-800 bg-[#0b101d] overflow-hidden">
              <div className="px-4 py-2.5 bg-[#0f1628] border-b border-slate-800 text-xs font-semibold text-white">
                Test Breakdown ({latestEval.model_name})
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-800/70">
                {latestEval.test_results.map((tr, i) => (
                  <div key={i} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-mono text-slate-200">{tr.name}</div>
                      <div className="text-[11px] text-slate-500">{tr.actual_result}</div>
                    </div>
                    {tr.status === 'passed' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Pass
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-400 shrink-0">
                        <XCircle className="w-3.5 h-3.5" /> Fail
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#070a12] overflow-hidden">
              <div className="px-4 py-2.5 bg-[#0f1628] border-b border-slate-800 flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Terminal className="w-3.5 h-3.5 text-purple-400" /> Evaluation Pytest Logs
              </div>
              <pre className="p-3 text-[11px] font-mono text-slate-300 max-h-64 overflow-y-auto whitespace-pre-wrap">
                {latestEval.logs}
              </pre>
            </div>
          </div>

          {latestEval.ai_review && (
            <div className="rounded-xl border border-purple-500/30 bg-[#111428] p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-purple-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-purple-400" /> Live AI Code Review Verdict
                </span>
                <span className="font-mono text-[11px] text-purple-300">{latestEval.ai_review.model}</span>
              </div>
              <p className="text-slate-200">{latestEval.ai_review.verdict}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div>
                  <div className="text-[11px] font-semibold text-emerald-300 mb-1">Strengths</div>
                  <ul className="space-y-1 text-slate-300">
                    {latestEval.ai_review.strengths.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-amber-300 mb-1">Issues & Next Step</div>
                  <ul className="space-y-1 text-slate-300">
                    {latestEval.ai_review.issues.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                  <div className="mt-1.5 text-sky-300">{latestEval.ai_review.next_step}</div>
                </div>
              </div>
            </div>
          )}

          {latestEval.analytics && (
            <CodeAnalyticsPanel
              analytics={latestEval.analytics}
              compareTo={latestEval.reference_analytics}
              title={`Candidate Analytics vs Reference — ${latestEval.model_name}`}
            />
          )}
        </div>
      )}
    </div>
  );
};
