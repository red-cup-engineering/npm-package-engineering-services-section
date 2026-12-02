import assert from "node:assert/strict";
import test from "node:test";
import {
  compareVersions,
  compareVersionsWithLegacyNumericPrerelease,
} from "../src/semver-range.mjs";

test("the snapshot compatibility comparison preserves historical numeric ties", () => {
  const lower = "1.2.3-999999999999999999.z";
  const higher = "1.2.3-1000000000000000000.a";
  assert.equal(compareVersionsWithLegacyNumericPrerelease(lower, higher), 0);
  assert.equal(Math.sign(compareVersions(lower, higher)), -1);
  assert.equal(compareVersionsWithLegacyNumericPrerelease("1.2.3-1", "1.2.3-2"), -1);
  assert.equal(compareVersionsWithLegacyNumericPrerelease("1.2.3+old", "1.2.3+new"), 0);
});
