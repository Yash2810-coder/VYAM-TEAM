import React, { useState } from 'react';
import { Code2, FlaskConical, Play, Search, ShieldCheck, Trophy } from 'lucide-react';
import type { BenchmarkTask, NavTab } from '../types';

interface TaskLibraryViewProps {
  tasks: BenchmarkTask[];
  activeTask: BenchmarkTask | null;
  onSelectTask: (task: BenchmarkTask) => void;
  onNavigate: (tab: NavTab) => void;
}

export const TaskLibraryView: React.FC<TaskLibraryViewProps> = ({
  tasks,
  activeTask,
  onSelectTask,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [diffFilter, setDiffFilter] = useState('All');

  const filtered = tasks.filter((t) => {
    const matchesQuery =
      t.title.toLowerCase().includes(query.toLowerCase()) ||
      t.repo_name.toLowerCase().includes(query.toLowerCase()) ||
      t.category.toLowerCase().includes(query.toLowerCase());
    const matchesDiff = diffFilter === 'All' || t.difficulty === diffFilter;
    return matchesQuery && matchesDiff;
  });

  const statusBadge = (task: BenchmarkTask) => {
    const st = task.validation?.status;
    if (!st) return <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-400">Pending</span>;
    if (st === 'Passed')
      return <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Passed</span>;
    if (st === 'Partially Passed')
      return <span className="px-2 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-300 border border-amber-500/30">Partial</span>;
    return <span className="px-2 py-0.5 rounded text-[10px] bg-rose-500/15 text-rose-300 border border-rose-500/30">{st}</span>;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0b101d] p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search tasks by title, repo, or category..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-lg bg-[#0f1628] border border-slate-700 pl-9 pr-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="flex items-center gap-2">
          {['All', 'Beginner', 'Intermediate', 'Advanced', 'Expert'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDiffFilter(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                diffFilter === d
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#0f1628] text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {filtered.map((task) => {
          const isSelected = activeTask?.task_id === task.task_id;
          return (
            <div
              key={task.task_id}
              onClick={() => onSelectTask(task)}
              className={`rounded-xl border p-5 transition cursor-pointer ${
                isSelected
                  ? 'border-blue-500/60 bg-[#0f172a]'
                  : 'border-slate-800/90 bg-[#0b101d] hover:border-slate-700'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono text-slate-400">{task.task_id}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-blue-500/15 text-blue-300">
                      {task.difficulty}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-purple-500/15 text-purple-300">
                      {task.category}
                    </span>
                    {statusBadge(task)}
                    <span className="text-[11px] text-slate-400 font-mono">{task.target_file}</span>
                  </div>
                  <h3 className="text-base font-semibold text-white">{task.title}</h3>
                  <p className="text-xs text-slate-400 line-clamp-2">{task.description}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTask(task);
                      onNavigate('code-editor');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700 cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5 text-sky-400" /> Reference
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTask(task);
                      onNavigate('test-suite');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700 cursor-pointer"
                  >
                    <FlaskConical className="w-3.5 h-3.5 text-purple-400" /> Tests
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTask(task);
                      onNavigate('validation');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-xs text-blue-300 border border-blue-500/30 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Validate
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTask(task);
                      onNavigate('ai-evaluation');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-xs text-emerald-300 border border-emerald-500/30 cursor-pointer"
                  >
                    <Trophy className="w-3.5 h-3.5" /> Evaluate
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        {!filtered.length && (
          <div className="rounded-xl border border-slate-800 bg-[#0b101d] p-12 text-center text-xs text-slate-400">
            No matching benchmark tasks found.
          </div>
        )}
      </div>
    </div>
  );
};
