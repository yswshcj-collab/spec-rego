// L021-not: Negation: `not expr`, undefined as true (DESIGN.md "Leaves"). A negated literal
// holds once, under the bindings around it unchanged, exactly when the expression it negates
// has no solution there: a `false` value, an undefined ref and a call that is undefined all
// leave it holding, and nothing the expression would have bound escapes the negation.
//
// The shared core already answers a negated `Expr` in front of this leaf (core/negation.js,
// with the terms OPA's compiler lifts out of the expression evaluated outside the `not`, and
// a module that imports the keyword evaluating all of it inside instead), as the membership
// and logic leaves answer theirs. This leaf registers the syntax and the `Not` evaluator the
// design assigns it, so the leaf has landed for the leaves that ask (a `with` over a negated
// literal is then read through evalLiteral, not through their own fallback), and reads the
// literal itself: one plain expression, or, where the module enables it, the explicit body
// or group of `not { … }` / `not (…)` (future.keywords.not, future.keywords, rego.v2),
// which the logic leaf's `not` entry reads as an `And`/`Or` with `negated` set. Without
// that import a `{` is a set or object term and a `(` a parenthesised term, as OPA reads
// them, and the logic entry answers that plain reading itself.

import { evalLiteral, intercept } from '../core/eval.js';
import { defineNode, defineSyntax, syntaxOf } from '../core/registry.js';
import { ASSIGN, UNIFY } from '../core/syntax.js';
import { makeBuiltinRef, tryCommaIn } from '../parser/expr.js';

// One plain expression literal after the `not` token: a term (the comma form of `in`
// included), then `=` or `:=` and a second term, as the parser core reads an expression.
function parseNegated(p, token) {
  if (p.at('{') || p.at('(')) {
    const logicNot = syntaxOf('logic', 'not');
    if (logicNot !== undefined) return logicNot(p, null, token);
  }
  let term = tryCommaIn(p, p.parseTerm(0));
  if (p.at('=') || p.at(':=')) {
    const op = p.next();
    const right = p.parseTerm(0);
    const fn = makeBuiltinRef(op.value === ':=' ? ASSIGN : UNIFY);
    term = { kind: 'Call', text: p.text(token), fn, args: [term, right], target: null, infix: op.value };
  }
  return { kind: 'Expr', text: p.text(token), term, negated: true, with: [] };
}

defineSyntax('literal', 'not', parseNegated);

// The envs under which a negated literal holds: `env` once when the literal without its
// negation has no solution under it. The first solution settles it, so the rest of the
// expression is never read once one is found.
function* evalNot(literal, env) {
  const solutions = evalLiteral({ ...literal, negated: false }, env)[Symbol.iterator]();
  const found = !solutions.next().done;
  solutions.return?.();
  if (!found) yield env;
}

defineNode('Not', evalNot);

// In front of the core's answer for a negated literal of any other kind; a negated `Expr`
// is the shared core's (core/negation.js), a negated `And`/`Or` the logic leaf's, and both
// stand in front of this by registration order, answering through `next` only what is theirs.
intercept('literal', 'Not', (literal, env, next) => (
  literal.kind === 'Expr' || literal.kind === 'And' || literal.kind === 'Or' ? next() : evalNot(literal, env)
));
