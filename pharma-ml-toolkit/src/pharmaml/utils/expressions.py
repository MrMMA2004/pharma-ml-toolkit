"""Restricted interpreter for numeric expressions used by scientific DSLs.

Only arithmetic, simple comparisons, and explicitly supplied functions are
accepted. The AST allowlist rejects attribute access, indexing,
comprehensions, lambdas, imports, and arbitrary calls before evaluation.
"""

from __future__ import annotations

import ast
import math
import operator
from collections.abc import Collection, Mapping
from dataclasses import dataclass
from typing import Any, Callable, cast

import numpy as np

_BINARY_OPERATORS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}
_UNARY_OPERATORS = {ast.UAdd: operator.pos, ast.USub: operator.neg}
_COMPARE_OPERATORS = {
    ast.Eq: operator.eq,
    ast.NotEq: operator.ne,
    ast.Lt: operator.lt,
    ast.LtE: operator.le,
    ast.Gt: operator.gt,
    ast.GtE: operator.ge,
}


@dataclass(frozen=True)
class NumericExpression:
    """An AST accepted by the numeric-expression allowlist."""

    tree: ast.Expression


def compile_numeric_expression(
    expression: str,
    *,
    allowed_names: Collection[str],
    allowed_functions: Collection[str],
    max_chars: int = 4096,
    max_nodes: int = 128,
) -> NumericExpression:
    """Parse and validate a numeric expression without compiling Python code.

    Names must be declared variables or explicitly whitelisted functions.
    Calls are allowed only to a bare whitelisted function name and cannot
    use keyword or star arguments. All attribute access, subscripting,
    comprehensions, lambdas, containers, and statements fail closed.
    """
    if not isinstance(expression, str) or not expression.strip():
        raise ValueError("numeric expression must be a non-empty string")
    if len(expression) > max_chars:
        raise ValueError(f"numeric expression exceeds {max_chars} characters")
    try:
        tree = ast.parse(expression, mode="eval")
    except SyntaxError as exc:
        raise ValueError(f"invalid numeric expression: {exc.msg}") from exc
    if not isinstance(tree, ast.Expression):
        raise TypeError("numeric expression must parse as a single expression")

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
            if type(node.op) not in _BINARY_OPERATORS:
                raise ValueError("unsupported arithmetic operator")
            if (
                isinstance(node.op, ast.Pow)
                and isinstance(node.right, ast.Constant)
                and isinstance(node.right.value, (int, float))
                and abs(node.right.value) > 1000
            ):
                raise ValueError("literal exponent magnitude is limited to 1000")
            continue
        if isinstance(node, ast.UnaryOp):
            if type(node.op) not in _UNARY_OPERATORS:
                raise ValueError("unsupported unary operator")
            continue
        if isinstance(node, ast.Compare):
            if not all(type(op) in _COMPARE_OPERATORS for op in node.ops):
                raise ValueError("unsupported comparison operator")
            continue
        if isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id not in functions:
                raise ValueError(
                    "only explicitly whitelisted function calls are allowed"
                )
            if node.keywords or any(isinstance(arg, ast.Starred) for arg in node.args):
                raise ValueError("keyword and star arguments are not allowed")
            if len(node.args) > 32:
                raise ValueError(
                    "numeric functions are limited to 32 positional arguments"
                )
            continue
        if type(node) in (*_BINARY_OPERATORS, *_UNARY_OPERATORS, *_COMPARE_OPERATORS):
            continue
        raise ValueError(
            f"unsupported numeric-expression syntax: {type(node).__name__}"
        )

    return NumericExpression(tree=tree)


def _evaluate_node(
    node: ast.AST,
    variables: Mapping[str, Any],
    functions: Mapping[str, Any],
) -> Any:
    if isinstance(node, ast.Constant):
        return node.value
    if isinstance(node, ast.Name):
        if node.id in variables:
            return variables[node.id]
        if node.id in functions:
            return functions[node.id]
        raise NameError(f"unknown numeric-expression name {node.id!r}")
    if isinstance(node, ast.BinOp):
        binary_operation = _BINARY_OPERATORS.get(type(node.op))
        if binary_operation is None:
            raise ValueError("unsupported arithmetic operator")
        left = _evaluate_node(node.left, variables, functions)
        right = _evaluate_node(node.right, variables, functions)
        if isinstance(node.op, ast.Pow):
            try:
                exponent = np.asarray(right, dtype=float)
            except (TypeError, ValueError, OverflowError) as exc:
                raise ValueError("exponent must contain finite numeric values") from exc
            if not np.isfinite(exponent).all() or np.any(np.abs(exponent) > 1000):
                raise ValueError("runtime exponent magnitude is limited to 1000")
        return binary_operation(left, right)
    if isinstance(node, ast.UnaryOp):
        unary_operation = _UNARY_OPERATORS.get(type(node.op))
        if unary_operation is None:
            raise ValueError("unsupported unary operator")
        return cast(Callable[[Any], Any], unary_operation)(
            _evaluate_node(node.operand, variables, functions)
        )
    if isinstance(node, ast.Compare):
        left = _evaluate_node(node.left, variables, functions)
        result: Any = None
        for operator_node, comparator in zip(node.ops, node.comparators):
            compare_operation = _COMPARE_OPERATORS.get(type(operator_node))
            if compare_operation is None:
                raise ValueError("unsupported comparison operator")
            right = _evaluate_node(comparator, variables, functions)
            current = compare_operation(left, right)
            result = current if result is None else operator.and_(result, current)
            left = right
        return result
    if isinstance(node, ast.Call):
        if not isinstance(node.func, ast.Name) or node.func.id not in functions:
            raise ValueError("only explicitly whitelisted function calls are allowed")
        function = functions[node.func.id]
        if not callable(function) or node.keywords:
            raise ValueError("invalid numeric function call")
        args = [_evaluate_node(arg, variables, functions) for arg in node.args]
        return function(*args)
    raise ValueError(f"unsupported numeric-expression syntax: {type(node).__name__}")


def evaluate_numeric_expression(
    expression: NumericExpression,
    *,
    variables: Mapping[str, Any],
    functions: Mapping[str, Any],
) -> Any:
    """Evaluate a validated numeric-expression tree without Python eval."""
    if not isinstance(expression, NumericExpression):
        raise TypeError("expression must be returned by compile_numeric_expression")
    return _evaluate_node(expression.tree.body, variables, functions)
