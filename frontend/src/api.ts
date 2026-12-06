import type {
  BenchmarkReport,
  BenchmarkTask,
  CodeAnalytics,
  DashboardStats,
  EvaluationResult,
  ProjectAudit,
  ReferenceImplementation,
  RepositoryAnalysis,
  RuntimeSettings,
  TestSuiteData,
  ValidationResult,
} from './types';

const rawApiBase = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
const API_BASE = rawApiBase
  ? rawApiBase.endsWith('/api')
    ? rawApiBase
    : `${rawApiBase}/api`
  : '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: options?.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...options,
  });
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    if (contentType.includes('application/json')) {
      try {
        const err = await res.json();
        message = err.detail || err.message || message;
      } catch {
        // ignore json parse error
      }
    }
    throw new Error(message);
  }
  if (!contentType.includes('application/json')) {
    throw new Error(
      `Backend API unreachable at ${API_BASE}${path}. Set VITE_API_BASE_URL in Vercel to your deployed FastAPI backend URL.`
    );
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<{ status: string; ai_mode: string; docker_available: boolean; git_available: boolean }>('/health'),
  getSettings: () => request<RuntimeSettings>('/settings'),
  updateSettings: (
    payload: Partial<RuntimeSettings> & { api_key?: string; persist_to_env?: boolean }
  ) =>
    request<RuntimeSettings>('/settings', { method: 'POST', body: JSON.stringify(payload) }),
  testAiConnection: () =>
    request<{
      connected: boolean;
      ai_mode: string;
      provider: string;
      model: string;
      reply?: string;
      error?: string | null;
    }>('/settings/test-connection', { method: 'POST' }),

  getStats: () => request<DashboardStats>('/stats'),

  listRepositories: () => request<{ repositories: RepositoryAnalysis[] }>('/repositories'),
  loadSampleRepo: () => request<{ repository: RepositoryAnalysis }>('/repository/load-sample', { method: 'POST' }),
  uploadZipRepo: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ repository: RepositoryAnalysis }>('/repository/upload', { method: 'POST', body: form });
  },
  importGitHubRepo: (url: string, branch?: string) =>
    request<{ repository: RepositoryAnalysis }>('/repository/import-github', {
      method: 'POST',
      body: JSON.stringify({ url, branch: branch || null }),
    }),
  analyzeRepo: (repo_id: string) =>
    request<{ repository: RepositoryAnalysis }>('/repository/analyze', {
      method: 'POST',
      body: JSON.stringify({ repo_id }),
    }),
  evaluateProject: (repo_id: string) =>
    request<{ repo_id: string; repo_name: string; audit: ProjectAudit }>('/repository/evaluate-project', {
      method: 'POST',
      body: JSON.stringify({ repo_id }),
    }),
  readRepoFile: (repo_id: string, path: string) =>
    request<{ repo_id: string; path: string; content: string }>(
      `/repository/${encodeURIComponent(repo_id)}/file?path=${encodeURIComponent(path)}`
    ),

  listTasks: () => request<{ tasks: BenchmarkTask[] }>('/tasks'),
  getTask: (task_id: string) => request<{ task: BenchmarkTask }>(`/tasks/${encodeURIComponent(task_id)}`),
  generateTask: (payload: {
    repo_id: string;
    language: string;
    difficulty: string;
    category: string;
    scope: string;
    constraints: string;
    target_file?: string;
  }) => request<{ task: BenchmarkTask }>('/task/generate', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (task_id: string, payload: Partial<BenchmarkTask>) =>
    request<{ task: BenchmarkTask }>(`/tasks/${encodeURIComponent(task_id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  generateReference: (task_id: string, regenerate = false) =>
    request<{ task: BenchmarkTask; reference: ReferenceImplementation }>('/code/reference', {
      method: 'POST',
      body: JSON.stringify({ task_id, regenerate }),
    }),

  analyzeCode: (code: string, file_path = 'module.py', language?: string) =>
    request<{ analytics: CodeAnalytics }>('/code/analyze', {
      method: 'POST',
      body: JSON.stringify({ code, file_path, language }),
    }),

  generateTests: (task_id: string, regenerate = false) =>
    request<{ task: BenchmarkTask; test_suite: TestSuiteData }>('/tests/generate', {
      method: 'POST',
      body: JSON.stringify({ task_id, regenerate }),
    }),

  runValidation: (task_id: string, include_regression = true) =>
    request<{ task: BenchmarkTask; validation: ValidationResult; report: BenchmarkReport }>('/validation/run', {
      method: 'POST',
      body: JSON.stringify({ task_id, include_regression }),
    }),

  getEvalPresets: (task_id: string) =>
    request<{
      target_file: string;
      presets: { id: string; label: string; model_name: string; code: string }[];
    }>(`/evaluation/presets/${encodeURIComponent(task_id)}`),

  generateAiSolution: (task_id: string) =>
    request<{
      generated: boolean;
      generation_mode: string;
      model_name: string;
      code: string | null;
      summary?: string;
      error?: string | null;
    }>('/evaluation/generate-solution', {
      method: 'POST',
      body: JSON.stringify({ task_id }),
    }),

  runEvaluation: (payload: {
    task_id: string;
    model_name: string;
    target_file: string;
    solution_code: string;
  }) =>
    request<{ evaluation: EvaluationResult; report: BenchmarkReport }>('/evaluation/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listEvaluations: () => request<{ evaluations: EvaluationResult[] }>('/evaluations'),
  listReports: () => request<{ reports: BenchmarkReport[] }>('/reports'),
  getReport: (report_id: string) => request<{ report: BenchmarkReport }>(`/reports/${encodeURIComponent(report_id)}`),
  getReportDownloadUrl: (report_id: string, format: 'json' | 'md') =>
    `${API_BASE}/reports/${encodeURIComponent(report_id)}/download?format=${format}`,
};
