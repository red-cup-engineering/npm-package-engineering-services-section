import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { inspectNpmPackageCarriers } from "@red-cup-engineering/npm-package-packing-service/inspect-carriers";

async function fixture(t, manifest, files) {
  const directory = await mkdtemp(join(tmpdir(), "npm-carrier-fixture-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const original = { name: "package-carrier-fixture", version: "1.0.0", ...manifest };
  for (const [path, text] of Object.entries({ "package.json": JSON.stringify(original), ...files })) {
    const destination = join(directory, path);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, text);
  }

  return directory;
}

test("observes includes, nested ignores, and npm's automatic carrier set", async t => {
  const directory = await fixture(t, {
    files: ["src", "!src/working.js"],
    main: "entry.js",
    bin: { run: "bin/run.js" },
  }, {
    "README.md": "",
    LICENSE: "",
    "entry.js": "",
    "bin/run.js": "",
    ".npmignore": "src/kept.js\n",
    "src/.npmignore": "hidden.js\n",
    "src/kept.js": "",
    "src/hidden.js": "",
    "src/working.js": "",
    "node_modules/vendor/index.js": "",
    "excluded.js": "",
  });

  assert.deepEqual((await inspectNpmPackageCarriers(directory)).paths, [
    "LICENSE", "README.md", "bin/run.js", "entry.js", "package.json", "src/kept.js",
  ]);
});

test("uses Git ignore fallback and never runs npm lifecycle hooks", async t => {
  const directory = await fixture(t, {
    scripts: { prepack: "node lifecycle.js", prepare: "node lifecycle.js", postpack: "node lifecycle.js" },
  }, {
    ".gitignore": "discard.js\n",
    "discard.js": "",
    "entry.js": "",
    "lifecycle.js": 'require("node:fs").writeFileSync("lifecycle-ran", "unexpected")',
  });
  const before = await readdir(directory);
  const observed = await inspectNpmPackageCarriers(directory);

  assert.equal(observed.implementation, "npm-pack");
  assert.match(observed.version, /^\d+\.\d+\.\d+/);
  assert.deepEqual(observed.paths, ["entry.js", "lifecycle.js", "package.json"]);
  assert.deepEqual(await readdir(directory), before);
});
