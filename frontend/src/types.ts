export type NavTab =
  | 'dashboard'
  | 'repository'
  | 'generate-task'
  | 'task-library'
  | 'code-editor'
  | 'test-suite'
  | 'validation'
  | 'ai-evaluation'
  | 'reports'
  | 'settings';

export interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  language?: string | null;
  size: number;
  is_test: boolean;
  children?: FileNode[] | null;
}

export interface SymbolInfo {
  name: string;
  kind: string;
  file: string;
  line: number;
  signature: string;
  docstring?: string | null;
}

export interface RepositoryAnalysis {
  repo_id: string;
  name: string;
  source_type: string;
  source_url?: string | null;
  created_at: string;
  languages: Record<string, number>;
  primary_language: string;
  total_files: number;
  source_files_count: number;
  test_files_count: number;
  total_lines: number;
  source_files: string[];
  test_files: string[];
  symbols: SymbolInfo[];
  file_tree: FileNode[];
  existing_test_status?: string | null;
}

export interface TestCaseMeta {
  name: string;
  category: string;
  description: string;
  expected_result: string;
  actual_result?: string | null;
  status: string;
  duration_ms?: number | null;
}

export interface CodeBug {
  severity: 'critical' | 'high' | 'medium' | 'low' | string;
  title: string;
  detail: string;
  line?: number | null;
}

export interface CodeSuggestion {
  priority: 'high' | 'medium' | 'low' | string;
  title: string;
  detail: string;
}

export interface FunctionMetric {
  name: string;
  line: number;
  lines: number;
  cyclomatic_complexity: number;
  time_complexity: string;
  space_complexity: string;
  has_docstring: boolean;
  has_type_hints: boolean;
}

export interface CodeAnalytics {
  file_path: string;
  quality_score: number;
  grade: string;
  maintainability_score: number;
  reliability_score: number;
  readability_score: number;
  time_complexity: string;
  space_complexity: string;
  complexity_explanation: string;
  cyclomatic_complexity: number;
  loc: number;
  total_lines?: number;
  function_count: number;
  docstring_coverage: number;
  type_hint_coverage: number;
  bugs: CodeBug[];
  suggestions: CodeSuggestion[];
  functions: FunctionMetric[];
  performance: {
    execution_time_ms?: number | null;
    avg_test_duration_ms?: number | null;
    slowest_test?: string | null;
    slowest_test_ms?: number | null;
    loc: number;
  };
}

export interface ReferenceImplementation {
  target_file: string;
  original_code: string;
  modified_code: string;
  patch: string;
  explanation: string;
  files_affected: string[];
  generation_mode: string;
  analytics?: CodeAnalytics | null;
  original_analytics?: CodeAnalytics | null;
}

export interface TestSuiteData {
  test_file_name: string;
  test_code: string;
  test_cases: TestCaseMeta[];
  generation_mode: string;
}

export interface ValidationResult {
  status: 'Passed' | 'Failed' | 'Partially Passed' | 'Compilation Error' | 'Runtime Error' | 'Timeout' | 'Error';
  total_tests: number;
  passed_tests: number;
  failed_tests: number;
  pass_percentage: number;
  execution_time_ms: number;
  compile_time_ms?: number | null;
  error_summary?: string | null;
  isolation_mode: string;
  isolation_note: string;
  logs: string;
  test_results: TestCaseMeta[];
  validated_at: string;
  is_real_execution: boolean;
  analytics?: CodeAnalytics | null;
}

export interface BenchmarkTask {
  task_id: string;
  repo_id: string;
  repo_name: string;
  title: string;
  description: string;
  language: string;
  difficulty: string;
  category: string;
  scope: string;
  requirements: string[];
  acceptance_criteria: string[];
  technical_constraints: string[];
  expected_behavior: string;
  edge_cases: string[];
  target_file: string;
  generation_mode: string;
  created_at: string;
  reference?: ReferenceImplementation | null;
  test_suite?: TestSuiteData | null;
  validation?: ValidationResult | null;
}

export interface EvaluationResult {
  eval_id: string;
  task_id: string;
  task_title: string;
  model_name: string;
  target_file: string;
  submitted_code: string;
  total_tests: number;
  passed_tests: number;
  failed_tests: number;
  pass_percentage: number;
  evaluation_score: number;
  execution_time_ms: number;
  compile_time_ms?: number | null;
  error_summary?: string | null;
  status: string;
  isolation_mode: string;
  is_real_execution: boolean;
  logs: string;
  test_results: TestCaseMeta[];
  diff_vs_reference: string;
  created_at: string;
  analytics?: CodeAnalytics | null;
  reference_analytics?: CodeAnalytics | null;
  ai_review?: {
    model: string;
    verdict: string;
    strengths: string[];
    issues: string[];
    next_step: string;
  } | null;
}

export interface BenchmarkReport {
  report_id: string;
  title: string;
  repo_id: string;
  repo_name: string;
  task_id: string;
  task_title: string;
  eval_id?: string | null;
  final_status: string;
  evaluation_score?: number | null;
  pass_percentage: number;
  is_demo_baseline: boolean;
  created_at: string;
  summary: Record<string, any>;
}

export interface DashboardStats {
  kpis: {
    total_repositories: number;
    generated_tasks: number;
    successful_validations: number;
    failed_validations: number;
    average_evaluation_score: number;
    average_score_is_demo: boolean;
    total_reports: number;
    average_quality_score?: number;
    average_execution_time_ms?: number;
    total_bugs_detected?: number;
  };
  charts: {
    tasks_by_category: { category: string; count: number }[];
    test_pass_fail: {
      passed: number;
      failed: number;
      is_demo_baseline: boolean;
      demo_passed: number;
      demo_failed: number;
    };
    model_performance: { model: string; score: number; is_demo: boolean }[];
    performance_runs?: {
      label: string;
      execution_time_ms: number;
      quality_score: number;
      pass_percentage: number;
    }[];
    complexity_distribution?: { complexity: string; count: number }[];
  };
  recent_repositories: {
    repo_id: string;
    name: string;
    primary_language: string;
    source_files_count: number;
    test_files_count: number;
    source_type: string;
  }[];
  recent_activity: {
    event_type: string;
    message: string;
    is_demo: boolean;
    created_at: string;
  }[];
}

export interface RuntimeSettings {
  novacode_mode: string;
  ai_mode: 'demo' | 'live_llm';
  has_api_key: boolean;
  llm_provider: string;
  llm_model: string;
  llm_base_url?: string;
  last_ai_error?: string | null;
  prefer_docker_sandbox: boolean;
  docker_available: boolean;
  git_available: boolean;
  toolchains?: {
    python: boolean;
    c: boolean;
    cpp: boolean;
    java: boolean;
  };
  test_timeout_seconds: number;
}

export interface ProjectAudit {
  files_analyzed: number;
  average_quality_score: number;
  total_bugs: number;
  bugs: (CodeBug & { file: string })[];
  file_reports: {
    file_path: string;
    language: string;
    quality_score: number;
    grade: string;
    time_complexity: string;
    space_complexity: string;
    bug_count: number;
    suggestion_count: number;
    bugs: CodeBug[];
    suggestions: CodeSuggestion[];
  }[];
}
