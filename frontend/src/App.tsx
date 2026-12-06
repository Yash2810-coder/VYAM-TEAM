import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Code2,
  Cpu,
  FileSpreadsheet,
  FlaskConical,
  FolderGit2,
  LayoutDashboard,
  Library,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { api } from './api';
import type {
  BenchmarkReport,
  BenchmarkTask,
  DashboardStats,
  EvaluationResult,
  NavTab,
  RepositoryAnalysis,
  RuntimeSettings,
} from './types';
import { DashboardView } from './components/DashboardView';
import { RepositoryView } from './components/RepositoryView';
import { TaskGeneratorView } from './components/TaskGeneratorView';
import { TaskLibraryView } from './components/TaskLibraryView';
import { CodeEditorView } from './components/CodeEditorView';
import { TestSuiteView } from './components/TestSuiteView';
import { ValidationView } from './components/ValidationView';
import { AiEvaluationView } from './components/AiEvaluationView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'repository', label: 'Repository', icon: FolderGit2 },
  { id: 'generate-task', label: 'Generate Task', icon: Sparkles },
  { id: 'task-library', label: 'Task Library', icon: Library },
  { id: 'code-editor', label: 'Code Editor', icon: Code2 },
  { id: 'test-suite', label: 'Test Suite', icon: FlaskConical },
  { id: 'validation', label: 'Validation', icon: ShieldCheck },
  { id: 'ai-evaluation', label: 'AI Evaluation', icon: Trophy },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [repositories, setRepositories] = useState<RepositoryAnalysis[]>([]);
  const [activeRepo, setActiveRepo] = useState<RepositoryAnalysis | null>(null);
  const [tasks, setTasks] = useState<BenchmarkTask[]>([]);
  const [activeTask, setActiveTask] = useState<BenchmarkTask | null>(null);
  const [evaluations, setEvaluations] = useState<EvaluationResult[]>([]);
  const [reports, setReports] = useState<BenchmarkReport[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [settings, setSettings] = useState<RuntimeSettings | null>(null);

  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [selectedFileContent, setSelectedFileContent] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: 'info' | 'error'; message: string } | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);

  const notify = (message: string, type: 'info' | 'error' = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4500);
  };

  const refreshAll = useCallback(async () => {
    try {
      const [reposRes, tasksRes, evalsRes, repsRes, statsRes, setRes] = await Promise.all([
        api.listRepositories(),
        api.listTasks(),
        api.listEvaluations(),
        api.listReports(),
        api.getStats(),
        api.getSettings(),
      ]);
      setRepositories(reposRes.repositories);
      setTasks(tasksRes.tasks);
      setEvaluations(evalsRes.evaluations);
      setReports(repsRes.reports);
      setStats(statsRes);
      setSettings(setRes);

      setActiveRepo((prev) => {
        if (prev && reposRes.repositories.some((r) => r.repo_id === prev.repo_id)) {
          return reposRes.repositories.find((r) => r.repo_id === prev.repo_id) ?? null;
        }
        return reposRes.repositories[0] ?? null;
      });
      setActiveTask((prev) => {
        if (prev && tasksRes.tasks.some((t) => t.task_id === prev.task_id)) {
          return tasksRes.tasks.find((t) => t.task_id === prev.task_id) ?? null;
        }
        return tasksRes.tasks[0] ?? null;
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to connect to backend API', 'error');
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleSelectFile = async (path: string) => {
    if (!activeRepo) return;
    try {
      const res = await api.readRepoFile(activeRepo.repo_id, path);
      setSelectedFilePath(path);
      setSelectedFileContent(res.content);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load file', 'error');
    }
  };

  const handleLoadSample = async () => {
    setLoading(true);
    try {
      const res = await api.loadSampleRepo();
      setActiveRepo(res.repository);
      await refreshAll();
      notify(`Loaded sample repository: ${res.repository.name}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load sample repo', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadZip = async (file: File) => {
    setLoading(true);
    try {
      const res = await api.uploadZipRepo(file);
      setActiveRepo(res.repository);
      await refreshAll();
      notify(`Uploaded & analyzed ${res.repository.name}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'ZIP upload failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleImportGitHub = async (url: string, branch?: string) => {
    setLoading(true);
    try {
      const res = await api.importGitHubRepo(url, branch);
      setActiveRepo(res.repository);
      await refreshAll();
      notify(`Cloned & analyzed ${res.repository.name}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'GitHub clone failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleReanalyze = async (repoId: string) => {
    setLoading(true);
    try {
      const res = await api.analyzeRepo(repoId);
      setActiveRepo(res.repository);
      await refreshAll();
      notify(`Re-analyzed ${res.repository.name}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Analysis failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateTask = async (payload: {
    repo_id: string;
    language: string;
    difficulty: string;
    category: string;
    scope: string;
    constraints: string;
    target_file?: string;
  }) => {
    setLoading(true);
    try {
      const res = await api.generateTask(payload);
      setActiveTask(res.task);
      await refreshAll();
      notify(`Generated task: ${res.task.title}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Task generation failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateTask = async (taskId: string, payload: Partial<BenchmarkTask>) => {
    setLoading(true);
    try {
      const res = await api.updateTask(taskId, payload);
      setActiveTask(res.task);
      await refreshAll();
      notify('Task specification saved');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateReference = async (taskId: string, regenerate: boolean) => {
    setLoading(true);
    try {
      const res = await api.generateReference(taskId, regenerate);
      setActiveTask(res.task);
      await refreshAll();
      notify('Reference implementation ready');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reference generation failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateTests = async (taskId: string, regenerate: boolean) => {
    setLoading(true);
    try {
      const res = await api.generateTests(taskId, regenerate);
      setActiveTask(res.task);
      await refreshAll();
      notify(`Generated ${res.test_suite.test_cases.length} pytest cases`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Test generation failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRunValidation = async (taskId: string, includeRegression: boolean) => {
    setLoading(true);
    try {
      const res = await api.runValidation(taskId, includeRegression);
      setActiveTask(res.task);
      await refreshAll();
      notify(`Validation ${res.validation.status}: ${res.validation.passed_tests}/${res.validation.total_tests} passed`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Validation run failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRunEvaluation = async (payload: {
    task_id: string;
    model_name: string;
    target_file: string;
    solution_code: string;
  }) => {
    setLoading(true);
    try {
      const res = await api.runEvaluation(payload);
      await refreshAll();
      notify(`Evaluation complete: ${res.evaluation.evaluation_score}% score`);
      return res.evaluation;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Evaluation failed', 'error');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async (
    payload: Partial<RuntimeSettings> & { api_key?: string; persist_to_env?: boolean }
  ) => {
    try {
      const updated = await api.updateSettings(payload);
      setSettings(updated);
      notify(updated.ai_mode === 'live_llm' ? `Live AI connected (${updated.llm_provider})` : 'Settings updated');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 flex flex-col">
      {/* TOP NAVIGATION */}
      <header className="h-14 border-b border-slate-800/90 bg-[#090e1c] px-4 flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-lg shadow-blue-900/40">
            <Code2 className="w-4 h-4 text-white" />
          </div>
          <div className="leading-tight whitespace-nowrap">
            <div className="text-sm font-bold tracking-tight text-white">NovaCode Bench</div>
            <div className="text-[10px] text-blue-400 font-medium tracking-wider uppercase">
              Coding Task Factory
            </div>
          </div>
        </div>

        {/* Workspace & Project Selectors */}
        <div className="hidden lg:flex items-center gap-2 flex-1 min-w-0 max-w-xl mx-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0f1628] border border-slate-800 text-xs min-w-0 max-w-[230px]">
            <span className="text-slate-500 shrink-0">Workspace:</span>
            <select
              value={activeRepo?.repo_id ?? ''}
              onChange={(e) => {
                const found = repositories.find((r) => r.repo_id === e.target.value);
                if (found) setActiveRepo(found);
              }}
              className="bg-transparent text-slate-200 font-medium focus:outline-none cursor-pointer truncate min-w-0"
            >
              {repositories.map((r) => (
                <option key={r.repo_id} value={r.repo_id} className="bg-[#0f1628]">
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          {activeTask && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0f1628] border border-slate-800 text-xs min-w-0 flex-1">
              <span className="text-slate-500 shrink-0">Task:</span>
              <span className="text-sky-300 truncate font-medium">{activeTask.title}</span>
            </div>
          )}
        </div>

        {/* Status, Notifications, Profile */}
        <div className="flex items-center gap-2.5 relative shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer whitespace-nowrap shrink-0 ${
              settings?.ai_mode === 'live_llm'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-purple-500/15 text-purple-300 border-purple-500/30'
            }`}
          >
            <Cpu className="w-3.5 h-3.5 shrink-0" />
            {settings?.ai_mode === 'live_llm' ? `Live AI (${settings.llm_provider})` : 'Demo Mode Active'}
          </button>

          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            className="relative p-2 rounded-lg bg-[#0f1628] hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {(stats?.recent_activity.length ?? 0) > 0 && (
              <span className="w-2 h-2 rounded-full bg-blue-500 absolute top-1.5 right-1.5" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-12 w-80 rounded-xl border border-slate-800 bg-[#0b101d] shadow-2xl p-3 z-50">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 text-xs font-semibold text-white">
                <span>Pipeline Notifications</span>
                <button type="button" onClick={() => setNotifOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
                {stats?.recent_activity.slice(0, 6).map((a, i) => (
                  <div key={i} className="p-2 rounded bg-[#0f1628] border border-slate-800/80 text-slate-300">
                    <div>{a.message}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{new Date(a.created_at).toLocaleTimeString()}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-800 whitespace-nowrap shrink-0">
            <div className="w-7 h-7 rounded-full bg-blue-600/20 border border-blue-500/40 flex items-center justify-center">
              <User className="w-3.5 h-3.5 text-blue-300" />
            </div>
            <div className="text-[11px] leading-tight">
              <div className="font-semibold text-slate-200">Team YVAM</div>
              <div className="text-slate-500">Hackathon</div>
            </div>
          </div>
        </div>
      </header>

      {/* BODY: SIDEBAR + MAIN WORKSPACE */}
      <div className="flex flex-1 min-h-0">
        {/* LEFT SIDEBAR */}
        <aside className="w-56 shrink-0 border-r border-slate-800/90 bg-[#080c17] p-3 hidden md:flex flex-col justify-between">
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600/25 to-purple-600/20 text-white border border-blue-500/40 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-blue-400' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="rounded-xl border border-slate-800/80 bg-[#0c1222] p-3 text-[11px] space-y-1.5">
            <div className="font-semibold text-slate-200">Benchmark Workflow</div>
            <div className="text-slate-400 leading-relaxed">
              Repo → Analysis → Task → Reference → Pytest → Validate → Evaluate → Report
            </div>
          </div>
        </aside>

        {/* Mobile Nav Bar */}
        <div className="md:hidden fixed bottom-0 inset-x-0 bg-[#090e1c] border-t border-slate-800 flex overflow-x-auto z-30 px-2 py-1.5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] shrink-0 ${
                  activeTab === item.id ? 'bg-blue-600 text-white' : 'text-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* MAIN CONTENT */}
        <main className="flex-1 p-5 lg:p-6 overflow-y-auto pb-20 md:pb-6">
          {toast && (
            <div
              className={`mb-4 px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                toast.type === 'error'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                  : 'bg-blue-500/15 border-blue-500/40 text-blue-200'
              }`}
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{toast.message}</span>
              </div>
              <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              stats={stats}
              onNavigate={setActiveTab}
              onLoadSample={handleLoadSample}
              onSelectRepo={(repoId) => {
                const found = repositories.find((r) => r.repo_id === repoId);
                if (found) setActiveRepo(found);
              }}
            />
          )}

          {activeTab === 'repository' && (
            <RepositoryView
              repositories={repositories}
              activeRepo={activeRepo}
              loading={loading}
              onSelectRepo={(repoId) => {
                const found = repositories.find((r) => r.repo_id === repoId);
                if (found) setActiveRepo(found);
              }}
              onLoadSample={handleLoadSample}
              onUploadZip={handleUploadZip}
              onImportGitHub={handleImportGitHub}
              onReanalyze={handleReanalyze}
              onOpenFileInEditor={async (path) => {
                await handleSelectFile(path);
                setActiveTab('code-editor');
              }}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'generate-task' && (
            <TaskGeneratorView
              repositories={repositories}
              activeRepo={activeRepo}
              activeTask={activeTask}
              loading={loading}
              onGenerateTask={handleGenerateTask}
              onUpdateTask={handleUpdateTask}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'task-library' && (
            <TaskLibraryView
              tasks={tasks}
              activeTask={activeTask}
              onSelectTask={(t) => setActiveTask(t)}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'code-editor' && (
            <CodeEditorView
              activeRepo={activeRepo}
              activeTask={activeTask}
              selectedFilePath={selectedFilePath}
              selectedFileContent={selectedFileContent}
              loading={loading}
              onSelectFile={handleSelectFile}
              onGenerateReference={handleGenerateReference}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'test-suite' && (
            <TestSuiteView
              activeTask={activeTask}
              loading={loading}
              onGenerateTests={handleGenerateTests}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'validation' && (
            <ValidationView
              activeTask={activeTask}
              loading={loading}
              onRunValidation={handleRunValidation}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'ai-evaluation' && (
            <AiEvaluationView
              tasks={tasks}
              activeTask={activeTask}
              evaluations={evaluations}
              loading={loading}
              onSelectTask={(t) => setActiveTask(t)}
              onRunEvaluation={handleRunEvaluation}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'reports' && <ReportsView reports={reports} />}

          {activeTab === 'settings' && (
            <SettingsView settings={settings} onSaveSettings={handleSaveSettings} />
          )}
        </main>
      </div>
    </div>
  );
}
