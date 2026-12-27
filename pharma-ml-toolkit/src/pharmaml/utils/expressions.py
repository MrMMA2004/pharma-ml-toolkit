"""Restricted compiler for numeric expressions used by scientific DSLs.

Only arithmetic and explicitly supplied functions are accepted. The AST
allowlist rejects attribute access, indexing, comprehensions, lambdas,
imports, and arbitrary calls before any expression can be evaluated.
"""

from __future__ import annotations

import ast
import math
from collections.abc import Collection, Mapping
from types import CodeType
from typing import Any

_BINARY_OPERATORS = (
    ast.Add, ast.Sub, ast.Mult, ast.Div, ast.FloorDiv, ast.Mod, ast.Pow,
)
_UNARY_OPERATORS = (ast.UAdd, ast.USub)
_COMPARE_OPERATORS = (ast.Eq, ast.NotEq, ast.Lt, ast.LtE, ast.Gt, ast.GtE)


def compile_numeric_expression(
    expression: str,
    *,
    allowed_names: Collection[str],
    allowed_functions: Collection[str],
    max_chars: int = 4096,
    max_nodes: int = 128,
) -> CodeType:
    """Parse and compile a numeric expression after strict AST validation.

    Names must be declared variables or explicitly whitelisted functions.
    Calls are allowed only to a bare whitelisted function name and cannot
    use keyword or star arguments. All attribute access, subscripting,
    comprehensions, lambdas, containers, and statements fail
    closed.
    """
    if not isinstance(expression, str) or not expression.strip():
        raise ValueError("numeric expression must be a non-empty string")
    if len(expression) > max_chars:
        raise ValueError(f"numeric expression exceeds {max_chars} characters")
    try:
        tree = ast.parse(expression, mode="eval")
    except SyntaxError as exc:
        raise ValueError(f"invalid numeric expression: {exc.msg}") from exc

    nodes = list(ast.walk(tree))
    if len(nodes) > max_nodes:
        raise ValueError(f"numeric expression exceeds {max_nodes} AST nodes")

    names = set(allowed_names)
    functions = set(allowed_functions)
    for node in nodes:
        if isinstance(node, (ast.Expression, ast.Load)):
            continue
        if isinstance(node, ast.Constant):
            if type(node.value) not in (int, float):
                raise ValueError("only integer and floating-point literals are allowed")
            if type(node.value) is int and node.value.bit_length() > 256:
                raise ValueError("integer literals are limited to 256 bits")
            if type(node.value) is float and not math.isfinite(node.value):
                raise ValueError("non-finite floating-point literals are not allowed")
            continue
        if isinstance(node, ast.Name):
            if node.id.startswith("__"):
                raise ValueError("dunder names are not allowed")
            if node.id not in names and node.id not in functions:
                raise NameError(f"unknown numeric-expression name {node.id!r}")
            continue
        if isinstance(node, ast.BinOp):
            if not isinstance(node.op, _BINARY_OPERATORS):
                raise ValueError("unsupported arithmetic operator")
            if (
                isinstance(node.op, ast.Pow)
                and isinstance(node.right, ast.Constant)
                and type(node.right.value) in (int, float)
                and abs(node.right.value) > 1000
            ):
                raise ValueError("literal exponent magnitude is limited to 1000")
            continue
        if isinstance(node, ast.UnaryOp):
            if not isinstance(node.op, _UNARY_OPERATORS):
                raise ValueError("unsupported unary operator")
            continue
        if isinstance(node, ast.Compare):
            if not all(isinstance(operator, _COMPARE_OPERATORS) for operator in node.ops):
                raise ValueError("unsupported comparison operator")
            continue
        if isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id not in functions:
                raise ValueError("only explicitly whitelisted function calls are allowed")
            if node.keywords or any(isinstance(arg, ast.Starred) for arg in node.args):
                raise ValueError("keyword and star arguments are not allowed")
            if len(node.args) > 32:
                raise ValueError("numeric functions are limited to 32 positional arguments")
            continue
        if isinstance(node, (*_BINARY_OPERATORS, *_UNARY_OPERATORS, *_COMPARE_OPERATORS)):
            continue
        raise ValueError(f"unsupported numeric-expression syntax: {type(node).__name__}")

    return compile(tree, "<pharmaml-numeric-expression>", "eval")


def evaluate_numeric_expression(
    code: CodeType,
    *,
    variables: Mapping[str, Any],
    functions: Mapping[str, Any],
) -> Any:
    """Evaluate only code returned by compile_numeric_expression."""
    return eval(code, {"__builtins__": {}, **functions}, dict(variables))
