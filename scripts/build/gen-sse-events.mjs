#!/usr/bin/env node
/**
 * SSE event contract generator (W6/W7: single source = src/shared/sse-events.json).
 *
 * Emits:
 *   - src/tui/internal/protocol/kinds_gen.go   (Go Kind constants)
 *   - src/tui/internal/protocol/decode_gen.go  (Go payload decode/apply functions)
 *   - src/shared/sse-events.generated.ts       (TS event names + payload types/map)
 *
 * Payload schema format (per event `payload`):
 *   - `"string" | "null" | "any"` shorthand, or
 *   - `{ "type": "object", "fields": { "<wireKey>": FieldSpec, ... }, "required"?: [...] }`,
 *   - `{ "type": "string", "go": "Text" }` etc.
 *
 * FieldSpec:
 *   - shorthand primitive: "string" | "int" | "int64" | "number" | "bool" |
 *     "string[]" | "raw" | "any" | "any[]" | "null"
 *   - object: { type, go?, goStruct?, pointer?, nullable?, fields?, required? }
 *     `go` names an `Event` struct field in protocol.go (validated here).
 *     `goStruct` decodes the nested object with encoding/json into that Event
 *     field (optionally as a pointer).
 *
 * Run: node scripts/build/gen-sse-events.mjs (or `npm run gen:sse-events`)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROTOCOL_GO = path.join(root, 'src/tui/internal/protocol/protocol.go');

const SCALAR_TYPES = new Set([
  'string',
  'int',
  'int64',
  'number',
  'bool',
  'string[]',
  'raw',
  'any',
  'any[]',
  'null',
]);
const GO_ASSIGNABLE = new Set(['string', 'int', 'int64', 'bool', 'string[]', 'raw']);

function normSpec(spec, where) {
  if (typeof spec === 'string') {
    if (spec !== 'object' && !SCALAR_TYPES.has(spec)) {
      throw new Error(`sse-events.json: ${where}: bad field type ${JSON.stringify(spec)}`);
    }
    return { type: spec };
  }
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    throw new Error(`sse-events.json: ${where}: field spec must be string or object`);
  }
  if (typeof spec.type !== 'string') {
    throw new Error(`sse-events.json: ${where}: field spec missing type`);
  }
  if (spec.type !== 'object' && !SCALAR_TYPES.has(spec.type)) {
    throw new Error(`sse-events.json: ${where}: bad field type ${JSON.stringify(spec.type)}`);
  }
  if (spec.type === 'object' && (!spec.fields || typeof spec.fields !== 'object' || Array.isArray(spec.fields))) {
    throw new Error(`sse-events.json: ${where}: object field requires fields map`);
  }
  if (spec.go !== undefined && (typeof spec.go !== 'string' || !/^[A-Z][A-Za-z0-9]*$/.test(spec.go))) {
    throw new Error(`sse-events.json: ${where}: bad go target ${JSON.stringify(spec.go)}`);
  }
  if (spec.goStruct !== undefined && (typeof spec.goStruct !== 'string' || !/^[A-Z][A-Za-z0-9]*$/.test(spec.goStruct))) {
    throw new Error(`sse-events.json: ${where}: bad goStruct ${JSON.stringify(spec.goStruct)}`);
  }
  if (spec.goStruct !== undefined && spec.type !== 'object') {
    throw new Error(`sse-events.json: ${where}: goStruct only valid on object fields`);
  }
  if (spec.required !== undefined) {
    if (!Array.isArray(spec.required)) {
      throw new Error(`sse-events.json: ${where}: required must be an array`);
    }
    if (spec.type !== 'object') {
      throw new Error(`sse-events.json: ${where}: required only valid on object`);
    }
    for (const r of spec.required) {
      if (!spec.fields || !(r in spec.fields)) {
        throw new Error(`sse-events.json: ${where}: required key ${JSON.stringify(r)} not in fields`);
      }
    }
  }
  if (spec.type === 'object' && spec.fields) {
    for (const [k, v] of Object.entries(spec.fields)) {
      validateFieldNorm(v, `${where}.${k}`);
    }
  }
  return spec;
}

function validateFieldNorm(spec, where) {
  const norm = normSpec(spec, where);
  if (norm.go !== undefined) {
    if (norm.type === 'object') {
      if (!norm.goStruct) {
        throw new Error(`sse-events.json: ${where}: object field with go requires goStruct`);
      }
    } else if (!GO_ASSIGNABLE.has(norm.type)) {
      throw new Error(`sse-events.json: ${where}: go mapping unsupported for type ${norm.type}`);
    }
  }
  if (norm.goStruct !== undefined && norm.fields) {
    for (const [k, v] of Object.entries(norm.fields)) {
      const sub = normSpec(v, `${where}.${k}`);
      if (sub.go !== undefined || sub.goStruct !== undefined) {
        throw new Error(`sse-events.json: ${where}.${k}: goStruct object cannot map nested Go fields`);
      }
    }
  }
}

function parseEventFields(source) {
  const m = source.match(/type Event struct \{([\s\S]*?)\n\}/);
  if (!m) throw new Error('protocol.go: cannot locate `type Event struct`');
  const fields = new Set();
  for (const line of m[1].split('\n')) {
    const fm = line.match(/^\t([A-Z][A-Za-z0-9]*)\s+/);
    if (fm) fields.add(fm[1]);
  }
  return fields;
}

function collectGoTargets(spec, out = []) {
  if (!spec || typeof spec !== 'object') return out;
  if (spec.go !== undefined) {
    out.push(spec.go);
    if (spec.goStruct && !spec.pointer) out.push(spec.goStruct);
  }
  if (spec.fields) {
    for (const v of Object.values(spec.fields)) {
      const n = normSpec(v, 'nested');
      collectGoTargets(n, out);
    }
  }
  return out;
}

export function loadManifest() {
  const p = path.join(root, 'src/shared/sse-events.json');
  const { events } = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (!Array.isArray(events) || events.length === 0) {
    throw new Error('sse-events.json: `events` array required');
  }
  const eventFields = fs.existsSync(PROTOCOL_GO) ? parseEventFields(fs.readFileSync(PROTOCOL_GO, 'utf8')) : null;
  const names = new Set();
  const consts = new Set();
  for (const e of events) {
    if (typeof e.name !== 'string' || !/^[a-z0-9-]+:[a-z0-9-]+$/.test(e.name)) {
      throw new Error(`sse-events.json: bad event name ${JSON.stringify(e.name)}`);
    }
    if (typeof e.goConst !== 'string' || !/^Kind[A-Za-z0-9]+$/.test(e.goConst)) {
      throw new Error(`sse-events.json: bad goConst ${JSON.stringify(e.goConst)} for ${e.name}`);
    }
    if (!['critical', 'coalescible', 'droppable'].includes(e.priority)) {
      throw new Error(`sse-events.json: bad priority ${JSON.stringify(e.priority)} for ${e.name}`);
    }
    if (names.has(e.name) || consts.has(e.goConst)) {
      throw new Error(`sse-events.json: duplicate ${e.name}/${e.goConst}`);
    }
    names.add(e.name);
    consts.add(e.goConst);
    if (e.payload === undefined) {
      throw new Error(`sse-events.json: event ${e.name} missing payload schema`);
    }
    const payload = normSpec(e.payload, `${e.name}.payload`);
    if (payload.type === 'object' && payload.fields) {
      for (const [k, v] of Object.entries(payload.fields)) {
        validateFieldNorm(v, `${e.name}.payload.${k}`);
      }
    }
    if (eventFields) {
      for (const target of collectGoTargets(payload)) {
        if (!eventFields.has(target)) {
          throw new Error(`sse-events.json: ${e.name}: Go target ${target} not in protocol.go Event struct`);
        }
      }
    }
  }
  return [...events].sort((a, b) => a.name.localeCompare(b.name));
}

export function renderGo(events) {
  const pad = Math.max(...events.map((e) => e.goConst.length));
  const lines = events.map((e) => `\t${e.goConst.padEnd(pad)} Kind = ${JSON.stringify(e.name)}`);
  return (
    '// Code generated by scripts/build/gen-sse-events.mjs from src/shared/sse-events.json. DO NOT EDIT.\n\n' +
    'package protocol\n\n' +
    'const (\n' +
    lines.join('\n') +
    '\n)\n'
  );
}

function payloadTypeName(e) {
  return `SsePayload${e.goConst.replace(/^Kind/, '')}`;
}

function applyFuncName(e) {
  return `apply${e.goConst.replace(/^Kind/, '')}Payload`;
}

function goVarName(field) {
  return field.replace(/[^A-Za-z0-9]/g, '_');
}

function collectGoAssignments(payload, evExpr, dataExpr, out, varNames) {
  if (payload.type === 'string') {
    if (payload.go) out.push(`\t${evExpr}.${payload.go} = strValue(${dataExpr})`);
    return;
  }
  if (payload.type !== 'object') return;
  for (const [key, rawSpec] of Object.entries(payload.fields ?? {})) {
    const spec = normSpec(rawSpec, key);
    const jsonKey = JSON.stringify(key);
    if (spec.type === 'object') {
      const v = `${varNames.prefix}_${goVarName(key)}`;
      if (spec.goStruct) {
        const target = `${evExpr}.${spec.go}`;
        const assign = spec.pointer ? `${target} = &v` : `${target} = v`;
        out.push(
          `\tif raw := rawField(${dataExpr}, ${jsonKey}); len(raw) > 0 && string(raw) != "null" {\n` +
            `\t\tvar v ${spec.goStruct}\n` +
            `\t\tif json.Unmarshal(raw, &v) == nil {\n` +
            `\t\t\t${assign}\n` +
            `\t\t}\n` +
            `\t}`,
        );
        continue;
      }
      const nestedVars = { prefix: v };
      const nested = [];
      collectGoAssignments(spec, evExpr, v, nested, nestedVars);
      if (nested.length > 0) {
        out.push(
          `\tif ${v} := rawField(${dataExpr}, ${jsonKey}); len(${v}) > 0 {\n` +
            nested.map((line) => `\t${line}\n`).join('') +
            `\t}`,
        );
      }
      continue;
    }
    if (!spec.go) continue;
    const fieldExpr = `${dataExpr}`;
    const rhs =
      spec.type === 'string'
        ? `strField(${fieldExpr}, ${jsonKey})`
        : spec.type === 'int'
          ? `intField(${fieldExpr}, ${jsonKey})`
          : spec.type === 'int64'
            ? `int64(intField(${fieldExpr}, ${jsonKey}))`
            : spec.type === 'bool'
              ? `boolField(${fieldExpr}, ${jsonKey})`
              : spec.type === 'string[]'
                ? `strSliceField(${fieldExpr}, ${jsonKey})`
                : spec.type === 'raw'
                  ? `rawField(${fieldExpr}, ${jsonKey})`
                  : null;
    if (rhs) out.push(`\t${evExpr}.${spec.go} = ${rhs}`);
  }
}

export function renderGoDecode(events) {
  const cases = [];
  const funcs = [];
  for (const e of events) {
    const payload = normSpec(e.payload, `${e.name}.payload`);
    const assignments = [];
    collectGoAssignments(payload, 'ev', 'data', assignments, { prefix: 'inner' });
    if (assignments.length === 0) continue;
    const fn = applyFuncName(e);
    cases.push(`\tcase ${e.goConst}:\n\t\t${fn}(ev, data)`);
    funcs.push(`func ${fn}(ev *Event, data json.RawMessage) {\n${assignments.join('\n')}\n}`);
  }
  return (
    '// Code generated by scripts/build/gen-sse-events.mjs from src/shared/sse-events.json. DO NOT EDIT.\n\n' +
    'package protocol\n\n' +
    'import "encoding/json"\n\n' +
    '// applyEventPayload 按 EventKind 应用生成的负载字段映射；未知事件保持空操作。\n' +
    'func applyEventPayload(ev *Event, data json.RawMessage) {\n' +
    '\tswitch ev.Kind {\n' +
    cases.join('\n') +
    '\n\t}\n' +
    '}\n\n' +
    funcs.join('\n\n') +
    '\n'
  );
}

function tsType(spec, indent = 0) {
  const base =
    spec.type === 'string'
      ? 'string'
      : spec.type === 'int' || spec.type === 'int64' || spec.type === 'number'
        ? 'number'
        : spec.type === 'bool'
          ? 'boolean'
          : spec.type === 'string[]'
            ? 'string[]'
            : spec.type === 'raw' || spec.type === 'any'
              ? 'unknown'
              : spec.type === 'any[]'
                ? 'unknown[]'
                : spec.type === 'null'
                  ? 'null'
                  : spec.type === 'object'
                    ? renderTsObject(spec, indent)
                    : 'unknown';
  if (spec.nullable && base !== 'null') return `${base} | null`;
  return base;
}

function renderTsObject(spec, indent) {
  const required = new Set(spec.required ?? []);
  const innerPad = ' '.repeat(indent + 2);
  const closePad = ' '.repeat(indent);
  const lines = [];
  for (const [key, raw] of Object.entries(spec.fields ?? {})) {
    const sub = normSpec(raw, key);
    const opt = required.has(key) ? '' : '?';
    lines.push(`${innerPad}${key}${opt}: ${tsType(sub, indent + 2)};`);
  }
  return `{\n${lines.join('\n')}\n${closePad}}`;
}

export function renderTs(events) {
  const names = events.map((e) => `  '${e.name}',`).join('\n');
  const prios = events.map((e) => `  '${e.name}': '${e.priority}',`).join('\n');
  const payloadTypes = [];
  const mapLines = [];
  for (const e of events) {
    const spec = normSpec(e.payload, `${e.name}.payload`);
    const typeName = payloadTypeName(e);
    if (spec.type === 'object') {
      const body = renderTsObject(spec, 0);
      payloadTypes.push(`export interface ${typeName} ${body}`);
    } else {
      payloadTypes.push(`export type ${typeName} = ${tsType(spec)};`);
    }
    mapLines.push(`  '${e.name}': ${typeName};`);
  }
  return (
    '// Code generated by scripts/build/gen-sse-events.mjs from src/shared/sse-events.json. DO NOT EDIT.\n\n' +
    'export const SSE_EVENT_NAMES = [\n' +
    names +
    '\n] as const;\n\n' +
    'export type SseEventName = (typeof SSE_EVENT_NAMES)[number];\n\n' +
    "export type SseEventPriority = 'critical' | 'coalescible' | 'droppable';\n\n" +
    'export const SSE_EVENT_PRIORITIES: Readonly<Record<SseEventName, SseEventPriority>> = Object.freeze({\n' +
    prios +
    '\n});\n\n' +
    payloadTypes.join('\n\n') +
    '\n\nexport interface SseEventPayloadMap {\n' +
    mapLines.join('\n') +
    '\n}\n\n' +
    'export type SseEventPayload<K extends SseEventName> = SseEventPayloadMap[K];\n'
  );
}

function main() {
  const events = loadManifest();
  fs.writeFileSync(path.join(root, 'src/tui/internal/protocol/kinds_gen.go'), renderGo(events));
  fs.writeFileSync(path.join(root, 'src/tui/internal/protocol/decode_gen.go'), renderGoDecode(events));
  fs.writeFileSync(path.join(root, 'src/shared/sse-events.generated.ts'), renderTs(events));
  console.log(`gen-sse-events: wrote ${events.length} events`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
