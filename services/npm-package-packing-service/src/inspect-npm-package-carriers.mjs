import { execFile } from "node:child_process";
import { lstat, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);

function isCarrierPath(path) {
  return typeof path === "string" && !isAbsolute(path) && !path.includes("\\") &&
    !path.includes("\0") && path.split("/").every(part => part && part !== "." && part !== "..");
}

/**
 * Observe the file set npm would pack from one independently assembled package
 * directory. The report is evidence of selection, never evidence of file bytes.
 */
export async function inspectNpmPackageCarriers(directory) {
  if (typeof directory !== "string" || !isAbsolute(directory) || !(await lstat(directory)).isDirectory()) {
    throw new TypeError("npm carrier inspection requires an absolute, non-symlink package directory");
  }

  const configuration = await mkdtemp(join(tmpdir(), "npm-carrier-inspection-"));
  try {
    const options = {
      cwd: directory,
      env: {
        PATH: process.env.PATH,
        HOME: configuration,
        NPM_CONFIG_USERCONFIG: join(configuration, "user.npmrc"),
        NPM_CONFIG_GLOBALCONFIG: join(configuration, "global.npmrc"),
        NPM_CONFIG_CACHE: join(configuration, "cache"),
      },
      maxBuffer: 16 * 1024 * 1024,
    };
    const { stdout } = await execute("npm", [
      "pack", "--dry-run", "--ignore-scripts", "--offline", "--workspaces=false",
      "--json", "--pack-destination", configuration,
    ], options);
    const report = JSON.parse(stdout);
    if (!Array.isArray(report) || report.length !== 1 || !Array.isArray(report[0]?.files)) {
      throw new Error("npm pack returned an invalid package carrier report");
    }
    const paths = report[0].files.map(entry => entry?.path);
    if (
        paths.some(path => !isCarrierPath(path)) || new Set(paths).size !== paths.length ||
        !paths.includes("package.json")) {
      throw new Error("npm pack returned an invalid package carrier report");
    }

    const { stdout: npmVersion } = await execute("npm", ["--version"], options);
    const version = npmVersion.trim();
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(version)) {
      throw new Error("npm returned an invalid version");
    }
    return Object.freeze({ implementation: "npm-pack", version, paths: Object.freeze(paths.sort()) });
  } finally {
    await rm(configuration, { recursive: true, force: true });
  }
}
