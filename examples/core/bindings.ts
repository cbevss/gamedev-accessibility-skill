// Target: engine-neutral TypeScript. Status: tested (tests/core.test.ts).
// Integrate: run checkBindings() when the player confirms a rebind (reject or offer a swap) and in CI over the
// default binding set. Input names are opaque strings such as "key:W", "pad:south" or "mouse:left"; map your engine's
// control paths to them. Modifiers are ordinary inputs that must be held (a chord).

export type Mode = "press" | "hold" | "toggle";

export interface Binding {
  action: string;
  /** Input context in which the binding is active, such as "gameplay" or "menu". */
  context: string;
  /** Inputs that must all be down. One entry for a plain button; several for a chord. */
  inputs: readonly string[];
  mode?: Mode;
}

export interface Rules {
  /** Parent contexts that are active together with a child. Example: { vehicle: ["gameplay"] } */
  parents?: Readonly<Record<string, readonly string[]>>;
  /** Pairs of actions that may share an input in the same context (for example context-sensitive interact and talk). */
  allowShared?: readonly (readonly [string, string])[];
  /** Inputs that cannot be bound: reserved by the platform or by pause/system menus. */
  reserved?: readonly string[];
  /** Actions that need at least one binding for the game to be completable. */
  required?: readonly string[];
  /** Chords with more simultaneous inputs than this need a single-input alternative for the same action. Default 2. */
  maxSimultaneous?: number;
}

export interface Issue {
  kind: "conflict" | "shadowed-by-chord" | "reserved" | "unbound-required" | "chord-too-wide" | "empty-binding" | "hold-and-tap";
  severity: "error" | "warning";
  actions: string[];
  detail: string;
}

const key = (inputs: readonly string[]): string => [...inputs].sort().join("+");

function contextsShared(a: string, b: string, parents: Rules["parents"]): boolean {
  if (a === b) return true;
  return (parents?.[a] ?? []).includes(b) || (parents?.[b] ?? []).includes(a);
}

function allowed(a: string, b: string, rules: Rules): boolean {
  return (rules.allowShared ?? []).some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

export function checkBindings(bindings: readonly Binding[], rules: Rules = {}): Issue[] {
  const issues: Issue[] = [];
  const maxSim = rules.maxSimultaneous ?? 2;
  const reserved = new Set(rules.reserved ?? []);
  for (const b of bindings) {
    if (b.inputs.length === 0 || b.inputs.some((i) => i.trim() === "")) {
      issues.push({ kind: "empty-binding", severity: "error", actions: [b.action], detail: `${b.action} has an empty input` });
      continue;
    }
    for (const i of b.inputs) {
      if (reserved.has(i)) issues.push({ kind: "reserved", severity: "error", actions: [b.action], detail: `${i} is reserved` });
    }
    if (b.inputs.length > maxSim) {
      const alt = bindings.some((o) => o !== b && o.action === b.action && o.context === b.context && o.inputs.length === 1);
      if (!alt) issues.push({ kind: "chord-too-wide", severity: "warning", actions: [b.action], detail: `${b.action} needs ${b.inputs.length} simultaneous inputs and has no single-input alternative` });
    }
  }
  for (let i = 0; i < bindings.length; i++) {
    for (let j = i + 1; j < bindings.length; j++) {
      const a = bindings[i] as Binding;
      const b = bindings[j] as Binding;
      if (a.action === b.action || a.inputs.length === 0 || b.inputs.length === 0) continue;
      if (!contextsShared(a.context, b.context, rules.parents)) continue;
      if (allowed(a.action, b.action, rules)) continue;
      const ka = key(a.inputs);
      const kb = key(b.inputs);
      if (ka === kb) {
        issues.push({ kind: "conflict", severity: "error", actions: [a.action, b.action], detail: `${ka} is bound to both ${a.action} and ${b.action} in ${a.context}/${b.context}` });
        continue;
      }
      const sa = new Set(a.inputs);
      const sb = new Set(b.inputs);
      const aInB = [...sa].every((x) => sb.has(x));
      const bInA = [...sb].every((x) => sa.has(x));
      if (aInB || bInA) {
        const [small, big] = aInB ? [a, b] : [b, a];
        issues.push({ kind: "shadowed-by-chord", severity: "warning", actions: [small.action, big.action], detail: `${small.action} (${key(small.inputs)}) fires while ${big.action} (${key(big.inputs)}) is being pressed` });
      }
    }
  }
  // The same single input used as press and hold for one action pair in one context cannot be told apart reliably.
  for (let i = 0; i < bindings.length; i++) {
    for (let j = i + 1; j < bindings.length; j++) {
      const a = bindings[i] as Binding;
      const b = bindings[j] as Binding;
      if (a.action !== b.action && a.context === b.context && key(a.inputs) === key(b.inputs) && a.inputs.length > 0 && (a.mode ?? "press") !== (b.mode ?? "press") && (a.mode === "hold" || b.mode === "hold") && !allowed(a.action, b.action, rules)) {
        issues.push({ kind: "hold-and-tap", severity: "warning", actions: [a.action, b.action], detail: `${key(a.inputs)} is used for tap and hold actions; the tap must wait for release` });
      }
    }
  }
  const bound = new Set(bindings.filter((b) => b.inputs.length > 0).map((b) => b.action));
  for (const r of rules.required ?? []) {
    if (!bound.has(r)) issues.push({ kind: "unbound-required", severity: "error", actions: [r], detail: `${r} has no binding` });
  }
  return issues;
}

/** Applies a rebind and returns the new list. With swap, the displaced action takes the old inputs of the rebound one. */
export function rebind(bindings: readonly Binding[], action: string, context: string, inputs: readonly string[], rules: Rules = {}, swap = false): { bindings: Binding[]; displaced: string[] } {
  if (inputs.length === 0) throw new RangeError("inputs must not be empty");
  const target = bindings.find((b) => b.action === action && b.context === context);
  if (!target) throw new RangeError(`no binding for ${action} in ${context}`);
  const k = key(inputs);
  const displaced = bindings.filter((b) => b !== target && b.action !== action && contextsShared(b.context, context, rules.parents) && key(b.inputs) === k && !allowed(b.action, action, rules));
  const old = target.inputs;
  const out = bindings.map((b): Binding => {
    if (b === target) return { ...b, inputs: [...inputs] };
    if (displaced.includes(b)) return { ...b, inputs: swap ? [...old] : [] };
    return b;
  });
  return { bindings: out, displaced: displaced.map((d) => d.action) };
}
