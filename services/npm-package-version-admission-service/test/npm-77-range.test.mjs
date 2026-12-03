import assert from 'node:assert/strict';
import test from 'node:test';

import { isNpmSemver77Range, normalizeNpmSemverVersion, selectNpmSemver78Range } from '../src/semver-range.mjs';

test('semver 7.7.2 range admission retains its wildcard, build and comparator grammar', () => {
  const cases = [
    ['', true],
    ['x.2', true],
    ['0.x.2', true],
    ['x.9007199254740992', true],
    ['1.2.3 - 2.0.0-alpha+build', true],
    ['>= v1.2.3 < 2', true],
    ['~> > 1.2.3', true],
    ['1.2.3 || latest', false],
    ['1.2+build', false],
    ['^1.2.3+build++', false],
    ['~> = 1.2.3', false],
    ['^9007199254740991.0.0', false],
    ['1.2.3-01', false],
    ['workspace:^1.2.3', false],
    [undefined, false],
  ];
  for (const [range, admitted] of cases) assert.equal(isNpmSemver77Range(range), admitted, String(range));
  assert.equal(selectNpmSemver78Range([], '0.x.2'), null);
  assert.deepEqual(selectNpmSemver78Range([], '1.2+build'), { version: null });
});

test('semver 7.7.2 admits build identifiers according to the comparator expansion', () => {
  const build = 'segment.'.repeat(60) + 'final';
  assert.equal(isNpmSemver77Range('^1.2.3+' + build), true);
  assert.equal(isNpmSemver77Range('1.2.x+' + build), true);
  assert.equal(isNpmSemver77Range('1.2.3+' + build), false);
  assert.equal(isNpmSemver77Range('1.2.3+' + build + ' - 2.0.0'), false);
  assert.equal(isNpmSemver77Range('1.2.3 - 2.0.0-alpha+' + build), true);
  assert.equal(isNpmSemver77Range('^1.2.3+' + 'a'.repeat(251)), false);
});

test('normalize npm version validity independently of the caller spelling policy', () => {
  const cases = [
    [' v1.2.3-alpha.12+build \n', '1.2.3-alpha.12'],
    ['1.2.3+build', '1.2.3'],
    ['1.2.3-' + 'a'.repeat(250), '1.2.3-' + 'a'.repeat(250)],
    ['1.2.3-' + 'a'.repeat(251), null],
    ['1.2.3-01', null],
    ['9007199254740992.0.0', null],
    ['=1.2.3', null],
    [null, null],
  ];
  for (const [value, expected] of cases) assert.equal(normalizeNpmSemverVersion(value), expected);
});
