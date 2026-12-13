#!/usr/bin/env node
// Give every rendered DOM element a stable `data-testid`, `id` and class.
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
// Uniqueness: an `id` must be unique in the whole document. A component renders
// many times when it sits inside a `.map()`, so an element below an element that
// already carries `key={expr}` gets `id={`<name>-${expr}`}` instead of a static
// value. Everything else gets the plain static id.
//
// Classes: an element with no `className` also gets one carrying its name, so
// every element on the page can be reached by id, test id or class.
//
// Usage:
//   node scripts/add-element-ids.mjs            # apply
//   node scripts/add-element-ids.mjs --dry-run  # print what would change
//   node scripts/add-element-ids.mjs --check    # exit 1 if anything is missing

import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
const TARGETS = ["app", "components"];
const SKIP_DIRS = new Set(["ui", "node_modules", ".next", ".next-dev"]);
const SKIP_FILES = new Set(["components/ui/chart.tsx"]);
const HTML_TAG = /^[a-z][a-z0-9]*$/;
// Components that render one DOM element and pass `id`/`className` straight
// through: they count as elements here so the rendered tag is addressable too.
const PASS_THROUGH = new Set([
  // Our own wrappers that render one DOM element and spread the props through.
  "Alert",
  "AlertDescription",
  "AlertTitle",
  "Badge",
  "Button",
  "Card",
  "CardContent",
  "CardDescription",
  "CardFooter",
  "CardHeader",
  "CardTitle",
  "ChartContainer",
  "ChartLegend",
  "ChartLegendContent",
  "ChartTooltipContent",
  "Input",
  "Label",
  "Link",
  "SelectContent",
  "SelectGroup",
  "SelectItem",
  "SelectLabel",
  "SelectSeparator",
  "SelectTrigger",
  "SelectValue",
  "Separator",
  "SheetClose",
  "SheetContent",
  "SheetDescription",
  "SheetFooter",
  "SheetHeader",
  "SheetTitle",
  "SheetTrigger",
  "Skeleton",
  "Table",
  "TableBody",
  "TableCell",
  "TableHead",
  "TableHeader",
  "TableRow",
  "TabsContent",
  "TabsList",
  "TabsTrigger",
  "Textarea",
]);

/** Remix icons render a single <svg>, so they take the attributes as well. */
const ICON_TAG = /^Ri[A-Z][A-Za-z0-9]*(Line|Fill)$/;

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
  // The `key={expr}` of the closest enclosing keyed element: anything below it
  // repeats, so its id has to be built from that expression.
  const keyStack = [];

  function attribute(opening, name) {
    return opening.attributes.properties
      .filter(ts.isJsxAttribute)
      .find((property) => property.name.getText(file) === name);
  }

  function decorate(opening) {
    const tag = opening.tagName.getText(file);
    if (!HTML_TAG.test(tag) && !PASS_THROUGH.has(tag) && !ICON_TAG.test(tag)) return;

    const testIdAttribute = attribute(opening, "data-testid");
    const idAttribute = attribute(opening, "id");
    const classAttribute = attribute(opening, "className");
    let base = testIdAttribute?.initializer?.getText(file).replace(/^"|"$/g, "");

    if (!base) {
      const count = (counters.get(tag) ?? 0) + 1;
      counters.set(tag, count);
      base = `${surface}-${tag}-${count}`;
    }

    const keyExpr = keyStack[keyStack.length - 1] ?? null;
    const parts = [];
    if (!testIdAttribute) parts.push(` data-testid="${base}"`);
    if (!idAttribute) {
      parts.push(keyExpr ? ` id={\`${base}-$\{${keyExpr}}\`}` : ` id="${base}"`);
    }
    if (!classAttribute) parts.push(` className="${base}"`);
    if (parts.length > 0) {
      inserts.push({ position: opening.tagName.getEnd(), text: parts.join("") });
    }
  }

  function visit(node) {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      // A keyed element repeats, so its own id is dynamic as well.
      const keyAttribute = attribute(opening, "key");
      const pushedKey =
        keyAttribute?.initializer && ts.isJsxExpression(keyAttribute.initializer);
      if (pushedKey) {
        keyStack.push(keyAttribute.initializer.expression?.getText(file) ?? null);
      }
      decorate(opening);
      if (ts.isJsxElement(node)) {
        for (const child of node.children) visit(child);
      }
      if (pushedKey) keyStack.pop();
      return;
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
    console.log(`${rel}: would add ${inserts.length} attribute set(s)`);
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