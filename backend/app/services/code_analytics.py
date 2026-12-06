"""Multi-language code quality, Big-O time/space complexity, bug, and performance analyzer."""

import ast
import re
from pathlib import Path
from typing import Any, Dict, List, Optional


class _ComplexityVisitor(ast.NodeVisitor):
    """Analyze loop nesting depth, recursion, sorting, and allocations inside a Python function."""

    def __init__(self, func_name: str) -> None:
        self.func_name = func_name
        self.loop_depth = 0
        self.max_loop_depth = 0
        self.branch_count = 0
        self.has_sort = False
        self.has_recursion = False
        self.allocations = 0
        self.nested_allocations = 0
        self.bare_excepts = 0
        self.equality_none = 0

    def visit_For(self, node: ast.For) -> None:
        self.loop_depth += 1
        self.max_loop_depth = max(self.max_loop_depth, self.loop_depth)
        self.branch_count += 1
        self.generic_visit(node)
        self.loop_depth -= 1

    def visit_AsyncFor(self, node: ast.AsyncFor) -> None:
        self.loop_depth += 1
        self.max_loop_depth = max(self.max_loop_depth, self.loop_depth)
        self.branch_count += 1
        self.generic_visit(node)
        self.loop_depth -= 1

    def visit_While(self, node: ast.While) -> None:
        self.loop_depth += 1
        self.max_loop_depth = max(self.max_loop_depth, self.loop_depth)
        self.branch_count += 1
        self.generic_visit(node)
        self.loop_depth -= 1

    def visit_If(self, node: ast.If) -> None:
        self.branch_count += 1
        self.generic_visit(node)

    def visit_ExceptHandler(self, node: ast.ExceptHandler) -> None:
        self.branch_count += 1
        if node.type is None:
            self.bare_excepts += 1
        self.generic_visit(node)

    def visit_BoolOp(self, node: ast.BoolOp) -> None:
        self.branch_count += max(len(node.values) - 1, 1)
        self.generic_visit(node)

    def visit_Compare(self, node: ast.Compare) -> None:
        for op, comp in zip(node.ops, node.comparators):
            if isinstance(op, (ast.Eq, ast.NotEq)) and isinstance(comp, ast.Constant) and comp.value in (None, True, False):
                self.equality_none += 1
        self.generic_visit(node)

    def visit_Call(self, node: ast.Call) -> None:
        if isinstance(node.func, ast.Name):
            if node.func.id == "sorted":
                self.has_sort = True
            elif node.func.id == self.func_name:
                self.has_recursion = True
            elif node.func.id in {"list", "dict", "set"}:
                self.allocations += 1
                if self.loop_depth > 0:
                    self.nested_allocations += 1
        elif isinstance(node.func, ast.Attribute):
            if node.func.attr == "sort":
                self.has_sort = True
            elif node.func.attr == self.func_name:
                self.has_recursion = True
        self.generic_visit(node)

    def visit_ListComp(self, node: ast.ListComp) -> None:
        self.allocations += 1
        self.max_loop_depth = max(self.max_loop_depth, self.loop_depth + len(node.generators))
        if self.loop_depth > 0:
            self.nested_allocations += 1
        self.generic_visit(node)

    def visit_DictComp(self, node: ast.DictComp) -> None:
        self.allocations += 1
        self.max_loop_depth = max(self.max_loop_depth, self.loop_depth + len(node.generators))
        self.generic_visit(node)

    def visit_SetComp(self, node: ast.SetComp) -> None:
        self.allocations += 1
        self.max_loop_depth = max(self.max_loop_depth, self.loop_depth + len(node.generators))
        self.generic_visit(node)


def _estimate_big_o(visitor: _ComplexityVisitor) -> tuple[str, str]:
    if visitor.has_recursion and visitor.max_loop_depth >= 1:
        time_o = "O(2^n)"
    elif visitor.has_recursion:
        time_o = "O(n)"
    elif visitor.max_loop_depth >= 3:
        time_o = f"O(n^{visitor.max_loop_depth})"
    elif visitor.max_loop_depth == 2:
        time_o = "O(n^2)"
    elif visitor.has_sort:
        time_o = "O(n log n)"
    elif visitor.max_loop_depth == 1:
        time_o = "O(n)"
    else:
        time_o = "O(1)"

    if visitor.nested_allocations > 0 or (visitor.max_loop_depth >= 2 and visitor.allocations > 0):
        space_o = "O(n^2)"
    elif visitor.has_recursion or visitor.allocations > 0:
        space_o = "O(n)"
    else:
        space_o = "O(1)"
    return time_o, space_o


def _rank_complexity(big_o: str) -> int:
    order = {"O(1)": 1, "O(log n)": 2, "O(n)": 3, "O(n log n)": 4, "O(n^2)": 5, "O(n^3)": 6, "O(2^n)": 7}
    return order.get(big_o, 4)


def detect_language_from_path(file_path: str) -> str:
    ext = Path(file_path).suffix.lower()
    if ext in {".c", ".h"}:
        return "C"
    if ext in {".cpp", ".cc", ".cxx", ".hpp"}:
        return "C++"
    if ext == ".java":
        return "Java"
    return "Python"


def _build_perf_summary(
    test_results: Optional[List[Dict[str, Any]]],
    execution_time_ms: Optional[float],
    loc: int,
) -> Dict[str, Any]:
    durations = [float(t["duration_ms"]) for t in (test_results or []) if t.get("duration_ms") is not None]
    avg_test_ms = round(sum(durations) / len(durations), 2) if durations else None
    slowest = max((test_results or []), key=lambda t: float(t.get("duration_ms") or 0.0), default=None)
    return {
        "execution_time_ms": execution_time_ms,
        "avg_test_duration_ms": avg_test_ms,
        "slowest_test": slowest["name"] if slowest else None,
        "slowest_test_ms": slowest.get("duration_ms") if slowest else None,
        "loc": loc,
    }


def _analyze_brace_language(
    code: str,
    file_path: str,
    language: str,
    test_results: Optional[List[Dict[str, Any]]] = None,
    execution_time_ms: Optional[float] = None,
) -> Dict[str, Any]:
    """Static complexity, bug, and quality analyzer for C, C++, and Java source files."""
    lines = code.splitlines()
    loc = len([ln for ln in lines if ln.strip() and not ln.strip().startswith(("//", "/*", "*"))])
    long_lines = [i + 1 for i, ln in enumerate(lines) if len(ln) > 120]

    bugs: List[Dict[str, Any]] = []
    suggestions: List[Dict[str, Any]] = []
    functions: List[Dict[str, Any]] = []

    # Check common language-specific bugs & risks
    for idx, ln in enumerate(lines, start=1):
        stripped = ln.strip()
        if language in {"C", "C++"}:
            if re.search(r"\b(gets|strcpy|strcat|sprintf)\s*\(", stripped):
                bugs.append(
                    {
                        "severity": "critical",
                        "title": f"Unsafe unbounded C buffer call at line {idx}",
                        "detail": "Replace `gets`/`strcpy`/`sprintf` with bounded `fgets`/`strncpy`/`snprintf` to prevent buffer overflow.",
                        "line": idx,
                    }
                )
            if "malloc(" in stripped and "NULL" not in code and "nullptr" not in code:
                bugs.append(
                    {
                        "severity": "high",
                        "title": f"Unchecked `malloc` allocation at line {idx}",
                        "detail": "Check whether the returned pointer is NULL before dereferencing.",
                        "line": idx,
                    }
                )
            if language == "C++" and re.search(r"\bnew\s+\w+", stripped) and "delete" not in code:
                suggestions.append(
                    {
                        "priority": "medium",
                        "title": f"Prefer smart pointers (`std::unique_ptr`) over raw `new` (line {idx})",
                        "detail": "RAII containers prevent memory leaks on early returns or exceptions.",
                    }
                )
        elif language == "Java":
            if re.search(r'==\s*"[^"]*"|"[^"]*"\s*==', stripped):
                bugs.append(
                    {
                        "severity": "high",
                        "title": f"String reference comparison with `==` at line {idx}",
                        "detail": "Use `.equals(...)` instead of `==` when comparing Java String values.",
                        "line": idx,
                    }
                )
            if re.search(r"catch\s*\([^)]+\)\s*\{\s*\}", stripped):
                bugs.append(
                    {
                        "severity": "medium",
                        "title": f"Empty `catch` block swallowing exception at line {idx}",
                        "detail": "Log or rethrow exceptions rather than silently ignoring failures.",
                        "line": idx,
                    }
                )

    # Extract functions/methods and estimate loop nesting depth per function
    if language == "Java":
        fn_pattern = re.compile(
            r"^\s*(?:public|private|protected)?\s*(?:static\s+)?[\w<>\[\]]+\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{"
        )
    else:
        fn_pattern = re.compile(
            r"^\s*(?:[\w:*&<>]+\s+)+([A-Za-z_]\w*(?:::[A-Za-z_]\w*)?)\s*\(([^;{}]*)\)\s*(?:const\s*)?\{"
        )

    i = 0
    worst_time = "O(1)"
    worst_space = "O(1)"
    total_cc = 1
    doc_count = 0

    while i < len(lines):
        match = fn_pattern.match(lines[i])
        if match and match.group(1) not in {"if", "for", "while", "switch", "catch"}:
            fn_name = match.group(1)
            start_line = i + 1
            brace_depth = lines[i].count("{") - lines[i].count("}")
            j = i + 1
            while j < len(lines) and brace_depth > 0:
                brace_depth += lines[j].count("{") - lines[j].count("}")
                j += 1
            body_lines = lines[i:j]
            body_text = "\n".join(body_lines)

            # Estimate loop nesting in function body
            cur_loop = 0
            max_loop = 0
            loop_braces: List[int] = []
            b_depth = 0
            branches = 0
            for bl in body_lines[1:]:
                s = bl.strip()
                if re.match(r"^(for|while)\s*\(", s):
                    cur_loop += 1
                    max_loop = max(max_loop, cur_loop)
                    loop_braces.append(b_depth)
                    branches += 1
                elif re.match(r"^(if|else if|case|catch)\b", s):
                    branches += 1
                b_depth += bl.count("{") - bl.count("}")
                while loop_braces and b_depth <= loop_braces[-1]:
                    loop_braces.pop()
                    cur_loop = max(0, cur_loop - 1)

            has_sort = any(tok in body_text for tok in ("qsort(", "std::sort(", "Arrays.sort(", "Collections.sort("))
            short_name = fn_name.split("::")[-1]
            has_rec = len(re.findall(rf"\b{re.escape(short_name)}\s*\(", body_text)) > 1
            has_alloc = any(tok in body_text for tok in ("malloc(", "calloc(", "new ", "std::vector", "ArrayList", "HashMap"))

            if has_rec and max_loop >= 1:
                time_o = "O(2^n)"
            elif has_rec:
                time_o = "O(n)"
            elif max_loop >= 3:
                time_o = f"O(n^{max_loop})"
            elif max_loop == 2:
                time_o = "O(n^2)"
            elif has_sort:
                time_o = "O(n log n)"
            elif max_loop == 1:
                time_o = "O(n)"
            else:
                time_o = "O(1)"

            space_o = "O(n)" if (has_rec or has_alloc) else "O(1)"
            if _rank_complexity(time_o) > _rank_complexity(worst_time):
                worst_time = time_o
            if _rank_complexity(space_o) > _rank_complexity(worst_space):
                worst_space = space_o

            has_doc = i > 0 and ("*/" in lines[i - 1] or lines[i - 1].strip().startswith("//"))
            if has_doc:
                doc_count += 1
            cc = 1 + branches
            total_cc += max(cc - 1, 0)

            functions.append(
                {
                    "name": fn_name,
                    "line": start_line,
                    "lines": max(len(body_lines), 1),
                    "cyclomatic_complexity": cc,
                    "time_complexity": time_o,
                    "space_complexity": space_o,
                    "has_docstring": has_doc,
                    "has_type_hints": True,  # C/C++/Java are statically typed
                }
            )
            i = max(j, i + 1)
            continue
        i += 1

    # Add failed test cases as functional bugs
    failed_tests = [t for t in (test_results or []) if t.get("status") in {"failed", "error"}]
    for ft in failed_tests:
        bugs.append(
            {
                "severity": "high",
                "title": f"Failing {language} test: `{ft['name']}`",
                "detail": ft.get("actual_result") or "Assertion or runtime failure.",
                "line": None,
            }
        )

    if failed_tests:
        suggestions.append(
            {
                "priority": "high",
                "title": f"Resolve {len(failed_tests)} failing {language} test(s)",
                "detail": "Check compiler diagnostics, boundary checks, and error messages in the execution log.",
            }
        )
    if long_lines:
        suggestions.append(
            {
                "priority": "low",
                "title": f"Wrap {len(long_lines)} long line(s) (>120 chars)",
                "detail": f"Lines {', '.join(map(str, long_lines[:5]))} exceed 120 characters.",
            }
        )

    doc_cov = round((doc_count / len(functions)) * 100.0, 1) if functions else 50.0
    if doc_cov < 60.0 and functions:
        suggestions.append(
            {
                "priority": "low",
                "title": f"Add brief doc comments above {language} functions ({doc_cov}%)",
                "detail": "Document preconditions, error return codes/exceptions, and ownership rules.",
            }
        )

    avg_cc = total_cc / max(len(functions), 1)
    maintainability = max(25.0, min(100.0, 100.0 - max(0.0, avg_cc - 4.0) * 5.0 - len(long_lines) * 1.5))
    reliability = max(
        10.0,
        min(
            100.0,
            100.0 - sum(18.0 if b["severity"] == "critical" else 12.0 if b["severity"] == "high" else 6.0 for b in bugs),
        ),
    )
    if test_results:
        passed_cnt = sum(1 for t in test_results if t.get("status") == "passed")
        reliability = round((reliability * 0.45) + ((passed_cnt / max(len(test_results), 1)) * 100.0 * 0.55), 1)
    readability = max(40.0, min(100.0, 72.0 + (doc_cov * 0.25) - len(long_lines) * 1.0))
    overall = round((maintainability * 0.30) + (reliability * 0.45) + (readability * 0.25), 1)
    grade = "A+" if overall >= 95 else "A" if overall >= 88 else "B" if overall >= 75 else "C" if overall >= 60 else "D"

    if not bugs and not suggestions:
        suggestions.append(
            {
                "priority": "low",
                "title": f"Clean {language} implementation",
                "detail": "Static checks passed with balanced complexity and zero unsafe patterns detected.",
            }
        )

    return {
        "file_path": file_path,
        "language": language,
        "quality_score": overall,
        "grade": grade,
        "maintainability_score": round(maintainability, 1),
        "reliability_score": round(reliability, 1),
        "readability_score": round(readability, 1),
        "time_complexity": worst_time,
        "space_complexity": worst_space,
        "complexity_explanation": (
            f"Estimated {language} worst-case time complexity {worst_time} and space complexity {worst_space} "
            f"across {len(functions)} function(s)."
        ),
        "cyclomatic_complexity": total_cc,
        "loc": loc,
        "total_lines": len(lines),
        "function_count": len(functions),
        "docstring_coverage": doc_cov,
        "type_hint_coverage": 100.0,
        "bugs": bugs,
        "suggestions": suggestions,
        "functions": functions,
        "performance": _build_perf_summary(test_results, execution_time_ms, loc),
    }


def analyze_python_code(
    code: str,
    file_path: str = "module.py",
    test_results: Optional[List[Dict[str, Any]]] = None,
    execution_time_ms: Optional[float] = None,
) -> Dict[str, Any]:
    """Perform static AST quality scoring, Big-O complexity estimation, bug detection, and suggestions."""
    lines = code.splitlines()
    loc = len([ln for ln in lines if ln.strip() and not ln.strip().startswith("#")])
    total_lines = len(lines)
    long_lines = [i + 1 for i, ln in enumerate(lines) if len(ln) > 110]

    bugs: List[Dict[str, Any]] = []
    suggestions: List[Dict[str, Any]] = []
    function_metrics: List[Dict[str, Any]] = []

    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        return {
            "file_path": file_path,
            "language": "Python",
            "quality_score": 15.0,
            "grade": "F",
            "maintainability_score": 10.0,
            "reliability_score": 0.0,
            "readability_score": 35.0,
            "time_complexity": "N/A",
            "space_complexity": "N/A",
            "complexity_explanation": "SyntaxError prevented AST complexity parsing.",
            "cyclomatic_complexity": 0,
            "loc": loc,
            "total_lines": total_lines,
            "function_count": 0,
            "docstring_coverage": 0.0,
            "type_hint_coverage": 0.0,
            "bugs": [
                {
                    "severity": "critical",
                    "title": f"SyntaxError at line {exc.lineno or 1}",
                    "detail": exc.msg or "Invalid Python syntax",
                    "line": exc.lineno,
                }
            ],
            "suggestions": [
                {
                    "priority": "high",
                    "title": "Fix Python syntax error",
                    "detail": f"Resolve syntax error near line {exc.lineno or 1}: {exc.msg}.",
                }
            ],
            "functions": [],
            "performance": _build_perf_summary(test_results, execution_time_ms, loc),
        }

    has_module_doc = ast.get_docstring(tree) is not None
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in {"eval", "exec"}:
            bugs.append(
                {
                    "severity": "critical",
                    "title": f"Unsafe dynamic execution `{node.func.id}()`",
                    "detail": f"Avoid calling `{node.func.id}()` on line {node.lineno}; it introduces arbitrary code execution risk.",
                    "line": node.lineno,
                }
            )

    func_nodes = [n for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
    total_cyclomatic = 1
    documented_funcs = 0
    typed_funcs = 0
    worst_time = "O(1)"
    worst_space = "O(1)"

    for fn in func_nodes:
        visitor = _ComplexityVisitor(fn.name)
        visitor.visit(fn)
        cc = 1 + visitor.branch_count
        total_cyclomatic += max(cc - 1, 0)
        time_o, space_o = _estimate_big_o(visitor)

        if _rank_complexity(time_o) > _rank_complexity(worst_time):
            worst_time = time_o
        if _rank_complexity(space_o) > _rank_complexity(worst_space):
            worst_space = space_o

        has_doc = ast.get_docstring(fn) is not None
        if has_doc:
            documented_funcs += 1

        args_no_self = [a for a in fn.args.args if a.arg not in {"self", "cls"}]
        has_hints = (fn.returns is not None) or (
            len(args_no_self) > 0 and all(a.annotation is not None for a in args_no_self)
        )
        if has_hints:
            typed_funcs += 1

        for default in fn.args.defaults:
            if isinstance(default, (ast.List, ast.Dict, ast.Set)):
                bugs.append(
                    {
                        "severity": "high",
                        "title": f"Mutable default argument in `{fn.name}`",
                        "detail": f"Line {fn.lineno}: Use `None` as default and instantiate inside `{fn.name}`.",
                        "line": fn.lineno,
                    }
                )

        if visitor.bare_excepts > 0:
            bugs.append(
                {
                    "severity": "medium",
                    "title": f"Bare `except:` block in `{fn.name}`",
                    "detail": f"Line {fn.lineno}: Catch specific exceptions instead of bare `except:` which masks interrupts.",
                    "line": fn.lineno,
                }
            )

        if visitor.equality_none > 0:
            suggestions.append(
                {
                    "priority": "low",
                    "title": f"Use `is` / `is not` for singleton comparisons in `{fn.name}`",
                    "detail": f"Prefer `x is None` over `x == None` near line {fn.lineno}.",
                }
            )

        for idx, stmt in enumerate(fn.body[:-1]):
            if isinstance(stmt, (ast.Return, ast.Raise)):
                nxt = fn.body[idx + 1]
                bugs.append(
                    {
                        "severity": "medium",
                        "title": f"Unreachable code in `{fn.name}`",
                        "detail": f"Statement at line {nxt.lineno} is unreachable after `return`/`raise` on line {stmt.lineno}.",
                        "line": nxt.lineno,
                    }
                )
                break

        fn_lines = (getattr(fn, "end_lineno", fn.lineno) - fn.lineno) + 1
        if fn_lines > 45:
            suggestions.append(
                {
                    "priority": "medium",
                    "title": f"Refactor long function `{fn.name}` ({fn_lines} lines)",
                    "detail": "Split into smaller single-purpose helper functions to improve maintainability.",
                }
            )
        if cc > 10:
            suggestions.append(
                {
                    "priority": "medium",
                    "title": f"High cyclomatic complexity ({cc}) in `{fn.name}`",
                    "detail": "Reduce nested conditionals using early returns or lookup tables.",
                }
            )

        function_metrics.append(
            {
                "name": fn.name,
                "line": fn.lineno,
                "lines": fn_lines,
                "cyclomatic_complexity": cc,
                "time_complexity": time_o,
                "space_complexity": space_o,
                "has_docstring": has_doc,
                "has_type_hints": has_hints,
            }
        )

    failed_tests = [t for t in (test_results or []) if t.get("status") in {"failed", "error"}]
    for ft in failed_tests:
        bugs.append(
            {
                "severity": "high",
                "title": f"Failing benchmark test: `{ft['name']}`",
                "detail": ft.get("actual_result") or "Assertion failed during test execution.",
                "line": None,
            }
        )

    doc_cov = round((documented_funcs / len(func_nodes)) * 100.0, 1) if func_nodes else (100.0 if has_module_doc else 0.0)
    hint_cov = round((typed_funcs / len(func_nodes)) * 100.0, 1) if func_nodes else 100.0

    if doc_cov < 80.0 and func_nodes:
        suggestions.append(
            {
                "priority": "low",
                "title": f"Improve docstring coverage ({doc_cov}%)",
                "detail": "Add concise docstrings to public functions describing parameters, return values, and exceptions.",
            }
        )
    if hint_cov < 80.0 and func_nodes:
        suggestions.append(
            {
                "priority": "low",
                "title": f"Add Python type annotations ({hint_cov}% coverage)",
                "detail": "Annotate function parameters and return types to catch contract mismatches earlier.",
            }
        )
    if long_lines:
        suggestions.append(
            {
                "priority": "low",
                "title": f"Wrap {len(long_lines)} long line(s) (>110 chars)",
                "detail": f"Lines {', '.join(map(str, long_lines[:5]))} exceed 110 characters.",
            }
        )
    if failed_tests:
        suggestions.append(
            {
                "priority": "high",
                "title": f"Fix {len(failed_tests)} failing test case(s)",
                "detail": "Inspect failed assertions in the Test Breakdown and align boundary/validation logic with the specification.",
            }
        )

    avg_cc = total_cyclomatic / max(len(func_nodes), 1)
    maintainability = max(20.0, min(100.0, 100.0 - max(0.0, avg_cc - 4.0) * 6.0 - len(long_lines) * 1.5))
    reliability = max(
        10.0,
        min(
            100.0,
            100.0 - sum(18.0 if b["severity"] == "critical" else 12.0 if b["severity"] == "high" else 6.0 for b in bugs),
        ),
    )
    readability = max(25.0, min(100.0, 55.0 + (doc_cov * 0.25) + (hint_cov * 0.20) - len(long_lines) * 1.0))

    if test_results:
        passed_cnt = sum(1 for t in test_results if t.get("status") == "passed")
        pass_ratio = passed_cnt / max(len(test_results), 1)
        reliability = round((reliability * 0.45) + (pass_ratio * 100.0 * 0.55), 1)

    overall = round((maintainability * 0.30) + (reliability * 0.45) + (readability * 0.25), 1)
    grade = "A+" if overall >= 95 else "A" if overall >= 88 else "B" if overall >= 75 else "C" if overall >= 60 else "D"

    if not bugs and not suggestions:
        suggestions.append(
            {
                "priority": "low",
                "title": "Code adheres to clean quality & complexity standards",
                "detail": "Low cyclomatic complexity, strong type/docstring coverage, and zero static anti-patterns detected.",
            }
        )

    explanation = (
        f"Worst-case time complexity is {worst_time} and space complexity is {worst_space} "
        f"across {len(func_nodes)} analyzed function(s) (max loop nesting & allocation depth)."
    )

    return {
        "file_path": file_path,
        "language": "Python",
        "quality_score": overall,
        "grade": grade,
        "maintainability_score": round(maintainability, 1),
        "reliability_score": round(reliability, 1),
        "readability_score": round(readability, 1),
        "time_complexity": worst_time,
        "space_complexity": worst_space,
        "complexity_explanation": explanation,
        "cyclomatic_complexity": total_cyclomatic,
        "loc": loc,
        "total_lines": total_lines,
        "function_count": len(func_nodes),
        "docstring_coverage": doc_cov,
        "type_hint_coverage": hint_cov,
        "bugs": bugs,
        "suggestions": suggestions,
        "functions": function_metrics,
        "performance": _build_perf_summary(test_results, execution_time_ms, loc),
    }


def analyze_code(
    code: str,
    file_path: str = "module.py",
    language: Optional[str] = None,
    test_results: Optional[List[Dict[str, Any]]] = None,
    execution_time_ms: Optional[float] = None,
) -> Dict[str, Any]:
    """Dispatch static code analytics for Python, C, C++, or Java."""
    lang = language or detect_language_from_path(file_path)
    if lang in {"C", "C++", "Java"}:
        return _analyze_brace_language(code, file_path, lang, test_results, execution_time_ms)
    return analyze_python_code(code, file_path, test_results, execution_time_ms)


def analyze_repository_quality(repo_dir: Path, source_files: List[str]) -> Dict[str, Any]:
    """Run static quality, complexity, and bug audit across all supported source files in a repository."""
    file_reports: List[Dict[str, Any]] = []
    all_bugs: List[Dict[str, Any]] = []
    for rel in source_files[:25]:
        fpath = (repo_dir / rel).resolve()
        if not fpath.is_file():
            continue
        lang = detect_language_from_path(rel)
        if Path(rel).suffix.lower() not in {".py", ".c", ".h", ".cpp", ".cc", ".cxx", ".hpp", ".java"}:
            continue
        code = fpath.read_text(encoding="utf-8", errors="ignore")
        rep = analyze_code(code, rel, lang)
        file_reports.append(
            {
                "file_path": rel,
                "language": rep.get("language", lang),
                "quality_score": rep["quality_score"],
                "grade": rep["grade"],
                "time_complexity": rep["time_complexity"],
                "space_complexity": rep["space_complexity"],
                "bug_count": len(rep["bugs"]),
                "suggestion_count": len(rep["suggestions"]),
                "bugs": rep["bugs"],
                "suggestions": rep["suggestions"],
            }
        )
        for b in rep["bugs"]:
            all_bugs.append({**b, "file": rel})

    avg_score = (
        round(sum(f["quality_score"] for f in file_reports) / len(file_reports), 1) if file_reports else 0.0
    )
    return {
        "files_analyzed": len(file_reports),
        "average_quality_score": avg_score,
        "total_bugs": len(all_bugs),
        "bugs": all_bugs,
        "file_reports": file_reports,
    }
