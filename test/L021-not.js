// L021-not: negation `not expr`, undefined as true (DESIGN.md "Leaves"). Expected
// outcomes are OPA v1.23.0's.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const run = (query, extra = {}) => rego({ query, input: '{"a":true}', ...extra });
const rows = (query, extra) => JSON.parse(run(query, extra)).length;

test('a negated expression holds when it is false or undefined', () => {
  assert.equal(rows('not false'), 1);
  assert.equal(rows('not true'), 0);
  assert.equal(rows('not input.missing = 1'), 1);
  assert.equal(rows('not input.a'), 0);
  assert.equal(rows('not input.b'), 1);
  assert.equal(rows('not 1 == 2'), 1);
  assert.equal(rows('not 1 == 1'), 0);
  assert.equal(rows('not {1, 2}'), 0);
  assert.equal(rows('not (1 == 2)'), 1);
});

test('nothing a negated expression binds escapes it', () => {
  assert.equal(rows('x := 1; not x = 2; x == 1'), 1);
  assert.throws(() => run('not x = 1'), /var x is unsafe/);
});

test('the explicit body and group of future.keywords.not', () => {
  const modules = ['package test\nimport future.keywords.not\np if { not { input.a; input.b } }\nq if { not { input.a } }'];
  assert.equal(rows('data.test.p = x', { modules }), 1);
  assert.equal(rows('data.test.q = x', { modules }), 0);
  const grouped = ['package test\nimport future.keywords\np if { not (input.a or input.b) }'];
  assert.equal(rows('data.test.p = x', { modules: grouped }), 0);
  assert.equal(rows('data.test.p = x', { modules: grouped, input: '{}' }), 1);
});

test('a negated literal under with', () => {
  const modules = ['package test\np if { not input.a with input as {"b": 1} }'];
  assert.equal(rows('data.test.p = x', { modules }), 1);
});
