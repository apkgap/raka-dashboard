#!/usr/bin/env node
// Give every rendered DOM element a stable id.
//
// Why a codemod and not hand edits: the sweep touches every JSX file, and a
// hand sweep produces inconsistent names and duplicate ids. This script reads
// each file with the TypeScript parser, so it only ever adds an attribute to a
// real JSX opening element and never to a string or a comment.
//
// Naming: <surface>-<tag>-<n>, where surface is derived from the route or the
// component file. Numbering restarts per file and is stable because it follows
// source order.
//
// Attribute choice: an `id` must be unique in the whole document, and a
// component renders many times when it sits inside a `.map()`. A static id
// would duplicate in that case, so this script writes `data-testid` (duplicates
// allowed, ignored by a11y) on every DOM element, and adds a real `id` only on
// page-level landmarks where one instance per page is guaranteed.
//
// Usage:
//   node scripts/add-element-ids.mjs            # apply
//   node scripts/add-element-ids.mjs --dry-run  # print what would change
//   node scripts/add-element-ids.mjs --check    # exit 1 if any element lacks an id

import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
const TARGETS = ["app", "components"];
const SKIP_DIRS = new Set(["ui", "node_modules", ".next", ".next-dev"]);
const SKIP_FILES = new Set(["components/ui/chart.tsx"]);
const HTML_TAG = /^[a-z][a-z0-9]*$/;

// One of these per page is safe to address with a real id; everything else gets
// data-testid only.
const LANDMARK_TAGS = new Set(["main", "header", "footer", "nav", "aside"]);

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const path = join(dir, entry);
    const stats = statSync(path);
    if (stats.isDirectory()) {
      walk(path, out);
    } else if (entry.endsWith(".tsx")) {
      out.push(path);
    }
  }
  return out;
}

function surfaceFor(file) {
  const rel = relative(ROOT, file).split(sep).join("/");
  if (SKIP_FILES.has(rel)) return null;
  const route = rel.match(/^app\/(.*?)\/?page\.tsx$/);
  if (route) {
    const segments = route[1]
      .replace(/\([^)]*\)/g, "")
      .split("/")
      .filter(Boolean)
      .map((segment) => segment.replace(/^\[(.+)\]$/, "$1"));
    return segments.length ? segments.join("-") : "home";
  }
  const component = rel.match(/^components\/(.*)\.tsx$/);
  if (component) return component[1].split("/").join("-");
  return null;
}

function lineStarts(text) {
  const starts = [0];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "\n") starts.push(index + 1);
  }
  return starts;
}

function collect(source, surface) {
  const file = ts.createSourceFile("x.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const inserts = [];
  const counters = new Map();

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(file);
      if (HTML_TAG.test(tag)) {
        const attributes = node.attributes.properties.filter(ts.isJsxAttribute);
        const hasId = attributes.some(
          (property) => property.name.getText(file) === "id",
        );
        const hasTestId = attributes.some(
          (property) => property.name.getText(file) === "data-testid",
        );
        if (!hasTestId) {
          const count = (counters.get(tag) ?? 0) + 1;
          counters.set(tag, count);
          const key = `${surface}-${tag}-${count}`;
          const parts = [` data-testid="${key}"`];
          if (LANDMARK_TAGS.has(tag) && !hasId) {
            parts.unshift(` id="${key}"`);
          }
          inserts.push({ position: node.tagName.getEnd(), text: parts.join("") });
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(file);
  return inserts;
}

function applyInserts(source, inserts) {
  const ordered = [...inserts].sort((left, right) => right.position - left.position);
  let output = source;
  for (const insert of ordered) {
    output = output.slice(0, insert.position) + insert.text + output.slice(insert.position);
  }
  return output;
}

const onlyFlags = process.argv
  .filter((arg) => arg.startsWith("--only="))
  .map((arg) => arg.slice("--only=".length));

const mode = process.argv.includes("--check")
  ? "check"
  : process.argv.includes("--dry-run")
    ? "dry"
    : "apply";

const files = TARGETS.flatMap((dir) => {
  try {
    return walk(join(ROOT, dir));
  } catch {
    return [];
  }
}).sort();

let changed = 0;
let missing = 0;

for (const file of files) {
  const rel = relative(ROOT, file).split(sep).join("/");
  if (onlyFlags.length > 0 && !onlyFlags.some((prefix) => rel.startsWith(prefix))) {
    continue;
  }
  const surface = surfaceFor(file);
  if (!surface) continue;

  const source = readFileSync(file, "utf8");
  const inserts = collect(source, surface);

  if (mode === "check") {
    if (inserts.length > 0) {
      missing += 1;
      console.log(`MISSING ${rel}: ${inserts.length} element(s)`);
    }
    continue;
  }

  if (inserts.length === 0) continue;

  if (mode === "dry") {
    console.log(`${rel}: would add ${inserts.length} id(s)`);
  } else {
    writeFileSync(file, applyInserts(source, inserts), "utf8");
    console.log(`${rel}: +${inserts.length}`);
  }
  changed += 1;
}

if (mode === "check") {
  console.log(`\n${missing} file(s) missing ids`);
  process.exit(missing === 0 ? 0 : 1);
}

console.log(`\n${mode === "dry" ? "would change" : "changed"} ${changed} file(s)`);