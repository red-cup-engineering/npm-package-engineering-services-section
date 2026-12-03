/** npm version precedence and dependency range admission. */
const numericIdentifier = "(?:0|[1-9]\\d*)";
const prereleaseIdentifier = "(?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*)";
const buildMetadata = /\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*/gu;
const suffix = "(?:-(" + prereleaseIdentifier + "(?:\\." + prereleaseIdentifier
  + ")*))?(?:\\+[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?";
const component = numericIdentifier + "|[xX*]";
const version = new RegExp(
  "^(" + numericIdentifier + ")\\.(" + numericIdentifier + ")\\.(" + numericIdentifier + ")" + suffix + "$", "u",
);
const partialVersion = new RegExp(
  "^v?(" + component + ")(?:\\.(" + component + "))?(?:\\.(" + component + "))?" + suffix + "$", "u",
);
// The older grammar bounds each identifier. Expansion can discard build metadata
// or wildcard components before the bound on an exact comparator is applied.
const legacyNumeric = "(?:0|[1-9]\\d{0,256})";
const legacyComponent = legacyNumeric + "|[xX*]";
const legacyPrerelease = "(?:" + legacyNumeric + "|\\d{0,256}[A-Za-z-][0-9A-Za-z-]{0,250})";
const legacyBuild = "[0-9A-Za-z-]{1,250}";
const legacyPartialVersion = new RegExp(
  "^(" + legacyComponent + ")(?:\\.(" + legacyComponent + ")(?:\\.(" + legacyComponent + ")"
  + "(?:-(" + legacyPrerelease + "(?:\\." + legacyPrerelease + ")*))?"
  + "(?:\\+" + legacyBuild + "(?:\\." + legacyBuild + ")*)?)?)?$", "u",
);
const at = (major, minor, patch, prerelease = []) => ({ major, minor, patch, prerelease });
const zero = at(0, 0, 0);
const empty = at(0, 0, 0, ["0"]);

function readVersion(text) {
  if (typeof text !== "string" || text.length > 256) return null;
  const match = version.exec(text);
  if (match?.[0] !== text) return null;
  const [major, minor, patch] = match.slice(1, 4).map(Number);
  if (![major, minor, patch].every(Number.isSafeInteger)) return null;
  return at(major, minor, patch, match[4]?.split("."));
}

/** Require exact spelling within npm's length and numeric bounds. */
export function isExactVersion(text) {
  return readVersion(text) !== null;
}

/** Read a numeric-bounded npm version, including its optional v prefix. */
export function parseVersion(text) {
  if (typeof text !== "string" || text.length > 256) return null;
  return readVersion(text.trim().replace(/^v/u, ""));
}

function compareIdentifier(left, right, legacyNumericPrerelease) {
  const leftNumeric = /^\d+$/u.test(left);
  const rightNumeric = /^\d+$/u.test(right);
  if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
  if (leftNumeric && legacyNumericPrerelease) return Math.sign(Number(left) - Number(right));
  if (leftNumeric && left.length !== right.length) return left.length - right.length;
  return left < right ? -1 : left > right ? 1 : 0;
}

function compare(left, right, legacyNumericPrerelease = false) {
  for (const key of ["major", "minor", "patch"]) {
    if (left[key] !== right[key]) return left[key] - right[key];
  }
  if (!left.prerelease.length || !right.prerelease.length) {
    return right.prerelease.length - left.prerelease.length;
  }
  for (let index = 0; index < Math.min(left.prerelease.length, right.prerelease.length); index++) {
    const a = left.prerelease[index], b = right.prerelease[index];
    if (a !== b) return compareIdentifier(a, b, legacyNumericPrerelease);
  }
  return left.prerelease.length - right.prerelease.length;
}

/** Compare version precedence. Build metadata carries provenance only. */
export function compareVersions(a, b) {
  return compareParsedVersions(a, b, false);
}

/** Reproduce the numeric prerelease comparison used by npm's semver 7 for archived snapshots. */
export function compareVersionsWithLegacyNumericPrerelease(a, b) {
  return compareParsedVersions(a, b, true);
}

function compareParsedVersions(a, b, legacyNumericPrerelease) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) throw new TypeError("Expected two npm versions");
  return compare(left, right, legacyNumericPrerelease);
}

/** A partial version uses null for each wildcard position. */
function readPartial(text, npmVersion) {
  if (npmVersion !== 77 && text.length > 256) return null;
  const pattern = npmVersion === 77 ? legacyPartialVersion : partialVersion;
  const match = pattern.exec(npmVersion !== undefined ? text.replace(/^[v=\s]+/u, "") : text);
  if (!match) return null;
  const part = value => value === undefined || /^[xX*]$/u.test(value) ? null : Number(value);
  let [major, minor, patch] = match.slice(1, 4).map(part);
  const originalParts = [major, minor, patch];
  const misplacedWildcard = (major === null && minor !== null) || (minor === null && patch !== null);
  if (major === null) minor = null;
  if (minor === null) patch = null;
  const usedParts = npmVersion !== undefined ? [major, minor, patch] : originalParts;
  if (!usedParts.every(value => value === null || Number.isSafeInteger(value))) return null;
  if (match[3] === undefined && (match[4] || text.includes("+"))) return null;
  return { ...at(major, minor, patch, patch === null ? [] : match[4]?.split(".")), misplacedWildcard };
}

function nextPartial(major, minor, prerelease = ["0"]) {
  return minor === null ? at(major + 1, 0, 0, prerelease) : at(major, minor + 1, 0, prerelease);
}

function hyphenRange(low, high) {
  const lower = [">=", at(low.major ?? 0, low.minor ?? 0, low.patch ?? 0, low.prerelease)];
  if (high.major === null) return [lower];
  return [lower, high.patch === null ? ["<", nextPartial(high.major, high.minor)] : ["<=", high]];
}

function comparator(operator, parsed) {
  const { major, minor, patch, prerelease } = parsed;
  if (major === null) return operator === "<" || operator === ">" ? [["<", empty]] : [];
  const low = at(major, minor ?? 0, patch ?? 0, prerelease);
  if (operator === "^") {
    let upper;
    if (major > 0 || minor === null) upper = nextPartial(major, null);
    else if (minor > 0 || patch === null) upper = nextPartial(major, minor);
    else upper = at(0, 0, patch + 1, ["0"]);
    return [[">=", low], ["<", upper]];
  }
  if (operator === "~" || operator === "~>") return [[">=", low], ["<", nextPartial(major, minor)]];
  if (operator === "=" && patch === null) return [[">=", low], ["<", nextPartial(major, minor)]];
  if (operator === ">" && patch === null) return [[">=", nextPartial(major, minor, [])]];
  if (operator === "<=" && patch === null) return [["<", nextPartial(major, minor)]];
  if (operator === "<" && patch === null) return [["<", at(major, minor ?? 0, 0, ["0"])]];
  return [[operator, low]];
}

function readNpmHyphenEndpoint(text, upper, npmVersion) {
  const parsed = readPartial(text, npmVersion);
  if (!parsed || parsed.patch === null) return parsed;
  if (upper && parsed.prerelease.length) {
    return npmVersion !== 77 || precedenceSpelling(parsed).length <= 256 ? parsed : null;
  }
  return parseVersion(text) ? parsed : null;
}

function readComparator(token, npmVersion) {
  const split = /^(>=|<=|>|<|=|\^|~>?)?(.*)$/u;
  const [, operator = "=", version] = split.exec(token);
  const approximate = operator === "^" || operator === "~" || operator === "~>";
  const parsed = readPartial(version, npmVersion);
  if (npmVersion === 77 && approximate && parsed?.patch != null && precedenceSpelling(parsed).length > 256) return null;
  if (parsed && (npmVersion === undefined || approximate || ((npmVersion === 77 || !parsed.misplacedWildcard)
    && (parsed.patch === null || parseVersion(version))))) return { parsed, operator, version };
  if (npmVersion === undefined) return null;
  // npm applies star removal before checking an otherwise unrecognized comparator.
  const afterStar = token.replace(/(?:<|>)?=?\*/u, "");
  if (token === afterStar) return null;
  const [, remainingOperator = "=", remainingVersion] = split.exec(afterStar);
  const remaining = parseVersion(remainingVersion);
  return remaining && !["^", "~", "~>"].includes(remainingOperator)
    ? { parsed: remaining, operator: remainingOperator, version: remainingVersion } : null;
}

function readComparatorSet(alternative, npmVersion, direct = false) {
  const usual = alternative.trim();
  const normalizedSpace = npmVersion === undefined ? usual : usual.replace(/\s+/gu, " ");
  const text = npmVersion === 78 ? normalizedSpace.replace(buildMetadata, "").trim()
    // In the older grammar an extra > after a spaced ~> can be consumed by comparator trimming.
    : npmVersion === 77 ? normalizedSpace.replace(/(^| )~> >(?==? ?[v=]*[0-9xX*])/gu, "$1~>")
    : normalizedSpace;
  if (!text) return { terms: [], namesPrerelease: false };
  const endpoints = text.split(npmVersion !== undefined ? " - " : /\s+-\s+/u);
  if (endpoints.length === 2) {
    const [lower, upper] = endpoints;
    const low = npmVersion !== undefined ? readNpmHyphenEndpoint(lower, false, npmVersion) : readPartial(lower);
    const high = npmVersion !== undefined ? readNpmHyphenEndpoint(upper, true, npmVersion) : readPartial(upper);
    if (!low || !high) return null;
    const terms = hyphenRange(low, high);
    if (direct && low.patch !== null && lower.startsWith("v")) terms[0].push(true);
    return { terms, namesPrerelease: Boolean(low.prerelease.length || high.prerelease.length) };
  }
  const terms = [];
  let namesPrerelease = false;
  // npm trims a standalone comparator before tilde ranges. With a spaced
  // second operator, ~> = 1 leaves a malformed comparator, unlike ~ = 1.
  if (npmVersion !== undefined && /(?:^| )~> = /u.test(text)) return null;
  const comparatorText = npmVersion !== undefined
    ? text.replace(/(^|\s)((?:~>?|\^)=|>=|<=|>|<|=)\s+(?=[v=]*[0-9xX*])/gu, "$1$2")
      .replace(/(\^|~>?)\s+/gu, "$1")
    : text.replace(/(>=|<=|>|<|=|\^|~>?)\s+/gu, "$1");
  for (const token of comparatorText.split(/\s+/u)) {
    const reading = readComparator(token, npmVersion);
    if (!reading) return null;
    const { parsed, operator, version } = reading;
    namesPrerelease ||= parsed.prerelease.length > 0;
    const expanded = comparator(operator, parsed);
    if (direct && operator === ">=" && version.startsWith("v") && parsed.patch !== null) expanded[0].push(true);
    terms.push(...expanded);
  }
  return { terms, namesPrerelease };
}

function readRange(range, npmVersion, direct = false) {
  if (typeof range !== "string") return null;
  const alternatives = range.split("||").map(alternative => readComparatorSet(alternative, npmVersion, direct));
  if (alternatives.some(alternative => alternative === null || alternative.terms.some(([, bound]) => (
    ![bound.major, bound.minor, bound.patch].every(Number.isSafeInteger)
  )))) return null;
  // npm strips >=0.0.0 before canonicalizing comparator spelling. A literal
  // >=v0.0.0 remains in a direct test, so it cannot swallow prerelease branches.
  const normalized = alternatives.map(({ terms }) => terms.filter(([operator, bound, retainZero]) =>
    retainZero || operator !== ">=" || compare(bound, zero) !== 0));
  return {
    sets: normalized.some(set => set.length === 0) ? [[]] : normalized,
    namesPrerelease: alternatives.some(alternative => alternative.namesPrerelease),
  };
}

function rangeSets(range) {
  return readRange(range)?.sets ?? null;
}

function matchesComparator(current, [operator, bound], legacyNumericPrerelease) {
  const order = compare(current, bound, legacyNumericPrerelease);
  if (operator === "=") return order === 0;
  if (operator === ">=") return order >= 0;
  if (operator === "<=") return order <= 0;
  return operator === ">" ? order > 0 : order < 0;
}

function satisfiesSets(current, sets, legacyNumericPrerelease) {
  return sets.some(set => set.every(term => matchesComparator(current, term, legacyNumericPrerelease))
    && (!current.prerelease.length || set.some(([, bound]) => bound.prerelease.length
      && bound.major === current.major && bound.minor === current.minor && bound.patch === current.patch)));
}

/** Whether a version meets one of the range's alternatives. */
export function satisfies(current, range) {
  return satisfiesRange(current, range, false);
}

/** Apply npm semver 7 comparison when receiving a historical range decision. */
export function satisfiesWithLegacyNumericPrerelease(current, range) {
  return satisfiesRange(current, range, true);
}

function satisfiesRange(current, range, legacyNumericPrerelease) {
  const parsed = typeof current === "string" ? parseVersion(current) : current;
  const sets = rangeSets(range);
  return Boolean(parsed && sets && satisfiesSets(parsed, sets, legacyNumericPrerelease));
}

/** Whether the input is an npm range, including unrestricted wildcards. */
export function isRange(range) {
  return rangeSets(range) !== null;
}

/** Exclude ranges npm normalizes to a wildcard, even inside a disjunction. */
export function isBoundedRange(range) {
  const sets = rangeSets(range);
  return sets !== null && sets.every(set => set.length > 0);
}

/** Read a single exact range, including npm's optional = and v prefixes. */
export function exactVersion(range) {
  if (typeof range !== "string") return null;
  const text = range.trim().replace(/^(?:=\s*)?v?/u, "");
  return isExactVersion(text) ? text : null;
}

/** Whether a valid npm range has an authored prerelease endpoint. Synthetic
 * exclusive bounds and version-shaped build metadata do not count. */
export const rangeNamesPrerelease = (range) => readRange(range)?.namesPrerelease ?? false;

/** Choose the highest admitted version. Keep the first spelling at equal precedence. */
export function highestSatisfying(versions, range) {
  return selectHighest(versions, range, false);
}

/** Keep the same first version at an npm semver 7 numeric prerelease tie. */
export function highestSatisfyingWithLegacyNumericPrerelease(versions, range) {
  return selectHighest(versions, range, true);
}

/** Whether strict semver 7.7.2 accepts this npm dependency range. */
export function isNpmSemver77Range(range) {
  return readRange(range, 77) !== null;
}

/** Normalize a valid npm version to its precedence spelling. */
export function normalizeNpmSemverVersion(text) {
  const parsed = parseVersion(text);
  return parsed ? precedenceSpelling(parsed) : null;
}

function precedenceSpelling({ major, minor, patch, prerelease }) {
  const base = `${major}.${minor}.${patch}`;
  return prerelease.length ? `${base}-${prerelease.join(".")}` : base;
}

export const normalizeNpmSemver78Version = normalizeNpmSemverVersion;

/** Read npm semver 7.8 range admission and select the first highest release.
 * A null result is an invalid range, so registry callers can try a dist-tag.
 * A valid range with no matching version returns { version: null }.
 */
export function selectNpmSemver78Range(versions, range) {
  const sets = readRange(range, 78)?.sets;
  return sets ? { version: highestUnderSets(versions, sets, true) } : null;
}

/** Test one string version against the authored npm semver 7.8 range.
 * Unlike registry selection, this does not reparse the formatted range.
 */
export function satisfiesNpmSemver78Range(version, range) {
  const parsed = parseVersion(version);
  const sets = readRange(range, 78, true)?.sets;
  return Boolean(parsed && sets && satisfiesSets(parsed, sets, true));
}

function selectHighest(versions, range, legacyNumericPrerelease) {
  const sets = rangeSets(range);
  return sets ? highestUnderSets(versions, sets, legacyNumericPrerelease) : null;
}

function highestUnderSets(versions, sets, legacyNumericPrerelease) {
  let selected = null;
  let best;
  for (const candidate of versions) {
    const parsed = parseVersion(candidate);
    if (parsed && satisfiesSets(parsed, sets, legacyNumericPrerelease) && (!best || compare(parsed, best, legacyNumericPrerelease) > 0)) {
      selected = candidate;
      best = parsed;
    }
  }
  return selected;
}
