"""Pydantic schemas for NovaCode Bench API."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class GitHubImportRequest(BaseModel):
    url: str = Field(..., description="Public GitHub repository URL")
    branch: Optional[str] = None


class AnalyzeRepoRequest(BaseModel):
    repo_id: str


class FileNode(BaseModel):
    name: str
    path: str
    type: str  # "file" or "directory"
    language: Optional[str] = None
    size: int = 0
    is_test: bool = False
    children: Optional[List["FileNode"]] = None


class SymbolInfo(BaseModel):
    name: str
    kind: str  # "function" | "class" | "method"
    file: str
    line: int
    signature: str
    docstring: Optional[str] = None


class RepositoryAnalysis(BaseModel):
    repo_id: str
    name: str
    source_type: str  # "sample" | "zip" | "github"
    source_url: Optional[str] = None
    created_at: str
    languages: Dict[str, int]
    primary_language: str
    total_files: int
    source_files_count: int
    test_files_count: int
    total_lines: int
    source_files: List[str]
    test_files: List[str]
    symbols: List[SymbolInfo]
    file_tree: List[FileNode]
    existing_test_status: Optional[str] = None


class TaskGenerateRequest(BaseModel):
    repo_id: str
    language: str = "Python"
    difficulty: str = "Intermediate"
    category: str = "Bug fixing"
    scope: str = "Pricing & Coupon Edge Cases"
    constraints: str = "Maintain backwards compatibility with existing CartItem and OrderSummary interfaces."
    target_file: Optional[str] = None


class TaskUpdateRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    requirements: Optional[List[str]] = None
    acceptance_criteria: Optional[List[str]] = None
    technical_constraints: Optional[List[str]] = None
    expected_behavior: Optional[str] = None
    edge_cases: Optional[List[str]] = None
    difficulty: Optional[str] = None
    category: Optional[str] = None


class ReferenceCodeRequest(BaseModel):
    task_id: str
    regenerate: bool = False


class CodeAnalyzeRequest(BaseModel):
    code: str
    file_path: str = "module.py"
    language: Optional[str] = None


class TestGenerateRequest(BaseModel):
    task_id: str
    regenerate: bool = False


class ValidationRunRequest(BaseModel):
    task_id: str
    include_regression: bool = True


class EvaluationRunRequest(BaseModel):
    task_id: str
    model_name: str = "Candidate-AI-Model"
    target_file: str
    solution_code: str


class TestCaseMeta(BaseModel):
    name: str
    category: str  # "normal" | "edge" | "negative" | "boundary" | "regression"
    description: str
    expected_result: str
    actual_result: Optional[str] = None
    status: str = "pending"  # "passed" | "failed" | "error" | "pending"
    duration_ms: Optional[float] = None


class ReferenceImplementation(BaseModel):
    target_file: str
    original_code: str
    modified_code: str
    patch: str
    explanation: str
    files_affected: List[str]
    generation_mode: str = "demo"
    analytics: Optional[Dict[str, Any]] = None
    original_analytics: Optional[Dict[str, Any]] = None


class TestSuiteData(BaseModel):
    test_file_name: str
    test_code: str
    test_cases: List[TestCaseMeta]
    generation_mode: str = "demo"


class ValidationResult(BaseModel):
    status: str  # "Passed" | "Failed" | "Partially Passed" | "Error"
    total_tests: int
    passed_tests: int
    failed_tests: int
    pass_percentage: float
    execution_time_ms: float
    isolation_mode: str  # "docker" | "restricted_subprocess"
    isolation_note: str
    logs: str
    test_results: List[TestCaseMeta]
    validated_at: str
    is_real_execution: bool = True
    compile_time_ms: Optional[float] = None
    error_summary: Optional[str] = None
    analytics: Optional[Dict[str, Any]] = None


class BenchmarkTask(BaseModel):
    task_id: str
    repo_id: str
    repo_name: str
    title: str
    description: str
    language: str
    difficulty: str
    category: str
    scope: str
    requirements: List[str]
    acceptance_criteria: List[str]
    technical_constraints: List[str]
    expected_behavior: str
    edge_cases: List[str]
    target_file: str
    generation_mode: str  # "demo" | "live_llm"
    created_at: str
    reference: Optional[ReferenceImplementation] = None
    test_suite: Optional[TestSuiteData] = None
    validation: Optional[ValidationResult] = None


class EvaluationResult(BaseModel):
    eval_id: str
    task_id: str
    task_title: str
    model_name: str
    target_file: str
    submitted_code: str
    total_tests: int
    passed_tests: int
    failed_tests: int
    pass_percentage: float
    evaluation_score: float
    execution_time_ms: float
    compile_time_ms: Optional[float] = None
    error_summary: Optional[str] = None
    status: str
    isolation_mode: str
    is_real_execution: bool
    logs: str
    test_results: List[TestCaseMeta]
    diff_vs_reference: str
    created_at: str
    analytics: Optional[Dict[str, Any]] = None
    reference_analytics: Optional[Dict[str, Any]] = None
    ai_review: Optional[Dict[str, Any]] = None


class BenchmarkReport(BaseModel):
    report_id: str
    title: str
    repo_id: str
    repo_name: str
    task_id: str
    task_title: str
    eval_id: Optional[str] = None
    final_status: str
    evaluation_score: Optional[float] = None
    pass_percentage: float
    is_demo_baseline: bool = False
    created_at: str
    summary: Dict[str, Any]
