import assert from "node:assert/strict";
import test from "node:test";
import { isRange, normalizeNpmSemver78Version, satisfiesNpmSemver78Range, selectNpmSemver78Range } from "../src/semver-range.mjs";

const versions = [
  "not-a-version", "0.0.0", "0.1.0", "1.0.0", "1.2.0", "1.2.3-dev.2", "1.2.3-dev.9",
  "1.2.3+first", "1.2.3", "1.2.4", "1.3.0", "2.0.0", "3.0.0",
  "1.2.3-999999999999999999.z", "1.2.3-1000000000000000000.a",
];

test("registry range decisions match npm semver 7.8.5", () => {
  // Expected results are validRange(input) followed by maxSatisfying(versions, range).
  const cases = [
    ["latest", null],
    ["1.x.2", null],
    ["x.2.x", null],
    ["^1.x.2", { version: "1.3.0" }],
    ["1.x.2 - 2", { version: "2.0.0" }],
    ["1.2+valid", { version: "1.2.4" }],
    ["^1.2.3+build", { version: "1.3.0" }],
    ["1.2+valid - v 1.3", { version: "1.3.0" }],
    ["1.2.3+first+second", { version: "1.2.3+first" }],
    ["1.2.3+build.", null],
    ["=v1.2.3", { version: "1.2.3+first" }],
    ["*1.2.3", { version: "1.2.3+first" }],
    ["vv1.2.3", null],
    ["vv1.2", { version: "1.2.4" }],
    ["~ = 1.2", { version: "1.2.4" }],
    ["~> = 1.2", null],
    [">== 1.2", null],
    ["> =1.2", { version: "3.0.0" }],
    ["<* || >=4.0.0", { version: null }],
    ["^1.2.3-dev.2 <1.2.3", { version: "1.2.3-dev.9" }],
    ["=1.2.3-1000000000000000000.a", { version: versions.at(-2) }],
    ["*", { version: "3.0.0" }],
  ];
  for (const [input, expected] of cases) {
    assert.deepEqual(selectNpmSemver78Range(versions, input), expected, input);
  }
});

test("registry compatibility leaves existing range admission in place", () => {
  assert.equal(isRange("1.x.2"), true);
  assert.equal(isRange("1.2+valid"), false);
});

test("exact normalization preserves npm version spelling and drops build metadata", () => {
  assert.equal(normalizeNpmSemver78Version(" v1.2.3-dev.2+first "), "1.2.3-dev.2");
  assert.equal(normalizeNpmSemver78Version("1.2.3-1000000000000000000.a"), versions.at(-1));
  assert.equal(normalizeNpmSemver78Version("=1.2.3"), null);
  assert.equal(normalizeNpmSemver78Version("1.2"), null);
});

test("direct admission retains npm semver 7.8.5 prerelease branches", () => {
  const prerelease = "1.2.3-dev.2";
  for (const range of [
    ">=v0.0.0 || 1.2.3-dev.2",
    "1.2.3-dev.2 || >=v0.0.0+build",
    "v0.0.0 - * || 1.2.3-dev.2",
  ]) {
    assert.equal(satisfiesNpmSemver78Range(prerelease, range), true, range);
    assert.deepEqual(selectNpmSemver78Range([prerelease], range), { version: null }, range);
    assert.equal(satisfiesNpmSemver78Range("1.2.3-dev.3", range), false, range);
  }
  assert.equal(satisfiesNpmSemver78Range(prerelease, ">=0.0.0 || 1.2.3-dev.2"), false);
  assert.equal(satisfiesNpmSemver78Range("1.2.3", "1.x.2"), false);
  assert.equal(satisfiesNpmSemver78Range("1.2.3+metadata", "^1.2"), true);
  assert.equal(satisfiesNpmSemver78Range(versions.at(-2), versions.at(-1)), true);
  assert.equal(satisfiesNpmSemver78Range(undefined, "*"), false);
});
