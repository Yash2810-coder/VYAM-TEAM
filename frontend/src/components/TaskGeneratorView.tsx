import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Edit3, RefreshCw, Save, Sparkles } from 'lucide-react';
import type { BenchmarkTask, NavTab, RepositoryAnalysis } from '../types';

interface TaskGeneratorViewProps {
  repositories: RepositoryAnalysis[];
  activeRepo: RepositoryAnalysis | null;
  activeTask: BenchmarkTask | null;
  loading: boolean;
  onGenerateTask: (payload: {
    repo_id: string;
    language: string;
    difficulty: string;
    category: string;
    scope: string;
    constraints: string;
    target_file?: string;
  }) => Promise<void>;
  onUpdateTask: (taskId: string, payload: Partial<BenchmarkTask>) => Promise<void>;
  onNavigate: (tab: NavTab) => void;
}

const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];
const CATEGORIES = [
  'Bug fixing',
  'Feature implementation',
  'Refactoring',
  'Performance optimization',
  'Code quality',
  'Security improvements',
];

export const TaskGeneratorView: React.FC<TaskGeneratorViewProps> = ({
  repositories,
  activeRepo,
  activeTask,
  loading,
  onGenerateTask,
  onUpdateTask,
  onNavigate,
}) => {
  const [repoId, setRepoId] = useState(activeRepo?.repo_id ?? '');
  const [targetFile, setTargetFile] = useState('');
  const [language, setLanguage] = useState('Python');
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [category, setCategory] = useState('Bug fixing');
  const [scope, setScope] = useState('Pricing & Coupon Edge Cases');
  const [constraints, setConstraints] = useState(
    'Maintain backwards compatibility with existing public function signatures.'
  );

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editExpected, setEditExpected] = useState('');
  const [editReqs, setEditReqs] = useState('');
  const [editCriteria, setEditCriteria] = useState('');

  useEffect(() => {
    if (activeRepo && !repoId) {
      setRepoId(activeRepo.repo_id);
      if (['Python', 'C', 'C++', 'Java'].includes(activeRepo.primary_language)) {
        setLanguage(activeRepo.primary_language);
      }
    }
  }, [activeRepo, repoId]);

  useEffect(() => {
    if (activeTask) {
      setEditTitle(activeTask.title);
      setEditDesc(activeTask.description);
      setEditExpected(activeTask.expected_behavior);
      setEditReqs(activeTask.requirements.join('\n'));
      setEditCriteria(activeTask.acceptance_criteria.join('\n'));
      setEditing(false);
    }
  }, [activeTask]);

  const selectedRepo = repositories.find((r) => r.repo_id === repoId) ?? activeRepo;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoId) return;
    await onGenerateTask({
      repo_id: repoId,
      language,
      difficulty,
      category,
      scope,
      constraints,
      target_file: targetFile || undefined,
    });
  };

  const handleSaveEdit = async () => {
    if (!activeTask) return;
    await onUpdateTask(activeTask.task_id, {
      title: editTitle,
      description: editDesc,
      expected_behavior: editExpected,
      requirements: editReqs.split('\n').map((s) => s.trim()).filter(Boolean),
      acceptance_criteria: editCriteria.split('\n').map((s) => s.trim()).filter(Boolean),
    });
    setEditing(false);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left Form */}
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-5 rounded-xl border border-slate-800/90 bg-[#0b101d] p-5 space-y-4 h-fit"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="w-4 h-4 text-purple-400" />
            AI Task Generation Parameters
          </div>
          <span className="text-[11px] text-slate-400">Step 1 of Pipeline</span>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-300">Target Repository</label>
          <select
            value={repoId}
            onChange={(e) => {
              const id = e.target.value;
              setRepoId(id);
              setTargetFile('');
              const rep = repositories.find((r) => r.repo_id === id);
              if (rep && ['Python', 'C', 'C++', 'Java'].includes(rep.primary_language)) {
                setLanguage(rep.primary_language);
              }
            }}
            className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
          >
            {repositories.map((r) => (
              <option key={r.repo_id} value={r.repo_id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Target Module</label>
            <select
              value={targetFile}
              onChange={(e) => setTargetFile(e.target.value)}
              className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="">Auto-select module</option>
              {selectedRepo?.source_files.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="Python">Python</option>
              <option value="C">C</option>
              <option value="C++">C++</option>
              <option value="Java">Java</option>
              <option value="TypeScript">TypeScript</option>
              <option value="JavaScript">JavaScript</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Task Difficulty</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Task Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-300">Task Scope / Focus Area</label>
          <input
            type="text"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            placeholder="e.g. Coupon validation & rounding edge cases"
            className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-300">Additional Constraints</label>
          <textarea
            rows={3}
            value={constraints}
            onChange={(e) => setConstraints(e.target.value)}
            className="w-full rounded-lg bg-[#0f1628] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
          />
        </div>

        <button
          type="submit"
          disabled={loading || !repoId}
          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-xs font-semibold text-white shadow-lg shadow-blue-900/30 transition inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Sparkles className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Synthesizing Coding Task...' : 'Generate Benchmark Task'}
        </button>
      </form>

      {/* Right Task Specification Preview */}
      <div className="xl:col-span-7 rounded-xl border border-slate-800/90 bg-[#0b101d] p-5 space-y-5">
        {activeTask ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    {activeTask.task_id}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30">
                    {activeTask.difficulty}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">
                    {activeTask.category}
                  </span>
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded border ${
                      activeTask.generation_mode === 'live_llm'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    }`}
                  >
                    {activeTask.generation_mode === 'live_llm' ? 'Live LLM' : 'Demo Mode'}
                  </span>
                </div>
                {editing ? (
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-lg bg-[#0f1628] border border-blue-500 px-3 py-1.5 text-sm font-bold text-white"
                  />
                ) : (
                  <h2 className="text-lg font-bold text-white">{activeTask.title}</h2>
                )}
                <div className="text-xs text-slate-400 font-mono">
                  Target file: <span className="text-sky-300">{activeTask.target_file}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {editing ? (
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Task
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                )}
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSubmit}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Regenerate
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="space-y-4 text-xs">
              <div>
                <h4 className="font-semibold text-slate-300 uppercase tracking-wider text-[11px] mb-1.5">
                  Problem Description
                </h4>
                {editing ? (
                  <textarea
                    rows={3}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full rounded-lg bg-[#0f1628] border border-slate-700 p-2.5 text-slate-200"
                  />
                ) : (
                  <p className="text-slate-300 leading-relaxed bg-[#0f1628] p-3 rounded-lg border border-slate-800">
                    {activeTask.description}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h4 className="font-semibold text-slate-300 uppercase tracking-wider text-[11px] mb-1.5">
                    Requirements
                  </h4>
                  {editing ? (
                    <textarea
                      rows={4}
                      value={editReqs}
                      onChange={(e) => setEditReqs(e.target.value)}
                      className="w-full rounded-lg bg-[#0f1628] border border-slate-700 p-2.5 text-slate-200"
                    />
                  ) : (
                    <ul className="space-y-1.5 bg-[#0f1628] p-3 rounded-lg border border-slate-800">
                      {activeTask.requirements.map((r, i) => (
                        <li key={i} className="flex items-start gap-2 text-slate-300">
                          <span className="text-blue-400 mt-0.5">•</span>
                          <span>{r}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h4 className="font-semibold text-slate-300 uppercase tracking-wider text-[11px] mb-1.5">
                    Acceptance Criteria
                  </h4>
                  {editing ? (
                    <textarea
                      rows={4}
                      value={editCriteria}
                      onChange={(e) => setEditCriteria(e.target.value)}
                      className="w-full rounded-lg bg-[#0f1628] border border-slate-700 p-2.5 text-slate-200"
                    />
                  ) : (
                    <ul className="space-y-1.5 bg-[#0f1628] p-3 rounded-lg border border-slate-800">
                      {activeTask.acceptance_criteria.map((c, i) => (
                        <li key={i} className="flex items-start gap-2 text-slate-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{c}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h4 className="font-semibold text-slate-300 uppercase tracking-wider text-[11px] mb-1.5">
                    Expected Behaviour
                  </h4>
                  {editing ? (
                    <textarea
                      rows={2}
                      value={editExpected}
                      onChange={(e) => setEditExpected(e.target.value)}
                      className="w-full rounded-lg bg-[#0f1628] border border-slate-700 p-2.5 text-slate-200"
                    />
                  ) : (
                    <p className="text-slate-300 bg-[#0f1628] p-3 rounded-lg border border-slate-800">
                      {activeTask.expected_behavior}
                    </p>
                  )}
                </div>

                <div>
                  <h4 className="font-semibold text-slate-300 uppercase tracking-wider text-[11px] mb-1.5">
                    Edge Cases & Constraints
                  </h4>
                  <ul className="space-y-1 bg-[#0f1628] p-3 rounded-lg border border-slate-800 text-slate-300">
                    {activeTask.edge_cases.map((e, i) => (
                      <li key={i}>• {e}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => onNavigate('code-editor')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition cursor-pointer"
              >
                Next: Generate Reference Implementation
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </>
        ) : (
          <div className="py-20 text-center space-y-2">
            <Sparkles className="w-8 h-8 text-purple-400 mx-auto" />
            <div className="text-sm font-medium text-white">No task selected yet</div>
            <p className="text-xs text-slate-400">
              Configure the task parameters on the left and click Generate Benchmark Task.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
