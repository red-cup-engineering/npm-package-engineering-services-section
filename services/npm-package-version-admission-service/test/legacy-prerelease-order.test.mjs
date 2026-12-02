import assert from "node:assert/strict";
import test from "node:test";
import {
  compareVersions,
  compareVersionsWithLegacyNumericPrerelease,
  highestSatisfying,
  highestSatisfyingWithLegacyNumericPrerelease,
  satisfies,
  satisfiesWithLegacyNumericPrerelease,
} from "../src/semver-range.mjs";

test("the snapshot compatibility comparison preserves historical numeric ties", () => {
  const lower = "1.2.3-999999999999999999.z";
  const higher = "1.2.3-1000000000000000000.a";
  assert.equal(compareVersionsWithLegacyNumericPrerelease(lower, higher), 0);
  assert.equal(Math.sign(compareVersions(lower, higher)), -1);
  assert.equal(compareVersionsWithLegacyNumericPrerelease("1.2.3-1", "1.2.3-2"), -1);
  assert.equal(compareVersionsWithLegacyNumericPrerelease("1.2.3+old", "1.2.3+new"), 0);
});


test("legacy range decisions preserve npm semver 7 admission and selection", () => {
  const lower = "1.2.3-999999999999999999.z";
  const higher = "1.2.3-1000000000000000000.a";
  assert.equal(satisfiesWithLegacyNumericPrerelease(lower, higher), true);
  assert.equal(satisfies(lower, higher), false);
  assert.equal(satisfiesWithLegacyNumericPrerelease("1.2.4-1", higher), false);
  assert.equal(satisfiesWithLegacyNumericPrerelease(lower, "^1.2.3"), false);

  const range = `>=${lower} <=${higher}`;
  assert.equal(highestSatisfyingWithLegacyNumericPrerelease([lower, higher], range), lower);
  assert.equal(highestSatisfyingWithLegacyNumericPrerelease([higher, lower], range), higher);
  assert.equal(highestSatisfying([lower, higher], range), higher);
});
