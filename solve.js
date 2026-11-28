// solve.js — a faster drop-in for makefun-diff 1.0.0.
// Returns exactly makefun-diff's answer for every input, byte for byte: the
// same line splitting, the same Myers greedy search (common prefix, then common
// suffix, then the search with make.fun's deletion-wins tie-break and no edge
// pruning), the same patch format. Faster because lines are interned to
// integer ids once per case (the search compares ints, not strings) and the
// search keeps V arrays of int32 old-positions instead of allocating a path
// object per step; the edit script is rebuilt by backtracking the stored V
// arrays. Nothing is cached between cases: every run() call is self-contained.
const FORMAT = 'makefun-diff/1';
const CONTEXT = 3;
const KEEP = 0;
const DELETE = 1;
const INSERT = 2;

/** A text's lines as integer ids; strings[id] is the line (with its "\n", unless the last line has none). */
function tokenize(text, intern, strings) {
  const arr = [];
  let start = 0;
  for (;;) {
    const idx = text.indexOf('\n', start);
    if (idx === -1) break;
    const line = text.slice(start, idx + 1);
    let id = intern.get(line);
    if (id === undefined) { id = strings.length; intern.set(line, id); strings.push(line); }
    arr.push(id);
    start = idx + 1;
  }
  if (start < text.length) {
    const line = text.slice(start);
    let id = intern.get(line);
    if (id === undefined) { id = strings.length; intern.set(line, id); strings.push(line); }
    arr.push(id);
  }
  return Int32Array.from(arr);
}

// ---------------------------------------------------------------- Myers's search (V arrays + backtrack)

/**
 * The runs of the edit script of A into B: [{ kind, count }], in order.
 * A and B are Int32Array slices of line ids. Mirrors makefun-diff's editRuns
 * decision for decision: for d = 0, 1, ... and each diagonal k, the furthest
 * point is the deletion's (from k-1) or the insertion's (from k+1), whichever
 * lies further into the old text, the deletion when both reach one point; a
 * move past either text's end is no candidate; no edge diagonal is pruned.
 * V arrays are stored per depth so the winning path can be backtracked.
 */
function editRuns(A, B) {
  const n = A.length;
  const m = B.length;
  if (n === 0 && m === 0) return [];
  const Vs = [];
  // d = 0: the snake from (-1, -1) along diagonal 0.
  const v0 = new Int32Array(1);
  let x = -1;
  let y = -1;
  while (x + 1 < n && y + 1 < m && A[x + 1] === B[y + 1]) { x++; y++; }
  v0[0] = x;
  Vs.push(v0);
  if (x + 1 >= n && y + 1 >= m) return x + 1 > 0 ? [{ kind: KEEP, count: x + 1 }] : [];
  for (let d = 1; ; d++) {
    const V = new Int32Array(d + 1);
    const Vp = Vs[d - 1];
    for (let k = -d; k <= d; k += 2) {
      const j = (k + d) >> 1;
      const xDel = j - 1 >= 0 ? Vp[j - 1] : -2;
      const xIns = j < Vp.length ? Vp[j] : -2;
      const canRemove = xDel !== -2 && xDel + 1 < n;
      const canAdd = xIns !== -2 && xIns - k < m;
      if (!canRemove && !canAdd) { V[j] = -2; continue; }
      const byDel = canRemove ? xDel + 1 : -2;
      const byIns = canAdd ? xIns : -2;
      let xx = byDel >= byIns ? xDel + 1 : xIns;
      let yy = xx - k;
      while (xx + 1 < n && yy + 1 < m && A[xx + 1] === B[yy + 1]) { xx++; yy++; }
      V[j] = xx;
      if (xx + 1 >= n && yy + 1 >= m) {
        Vs.push(V);
        return backtrack(Vs, d, k, n, m);
      }
    }
    Vs.push(V);
  }
}

/**
 * Rebuild the winning edit script's runs from the stored V arrays.
 * Walks back from (D, kFinal): at each depth the same deletion-vs-insertion
 * choice is recomputed from V[d-1], the snake before the edit is the kept run,
 * then the single edit. Runs are collected in reverse and flipped at the end.
 */
function backtrack(Vs, D, kFinal, n, m) {
  const rev = [];
  const pushRev = (kind, count) => {
    if (count <= 0) return;
    const last = rev[rev.length - 1];
    if (last !== undefined && last.kind === kind) last.count += count;
    else rev.push({ kind, count });
  };
  let k = kFinal;
  let x = Vs[D][(kFinal + D) >> 1];
  for (let d = D; d >= 1; d--) {
    const Vp = Vs[d - 1];
    const j = (k + d) >> 1;
    const xDel = j - 1 >= 0 ? Vp[j - 1] : -2;
    const xIns = j < Vp.length ? Vp[j] : -2;
    const canRemove = xDel !== -2 && xDel + 1 < n;
    const canAdd = xIns !== -2 && xIns - k < m;
    const byDel = canRemove ? xDel + 1 : -2;
    const byIns = canAdd ? xIns : -2;
    let x0;
    let isDel;
    if (byDel >= byIns) { x0 = xDel + 1; isDel = true; }
    else { x0 = xIns; isDel = false; }
    pushRev(KEEP, x - x0);
    pushRev(isDel ? DELETE : INSERT, 1);
    if (isDel) { k = k - 1; x = xDel; }
    else { k = k + 1; x = xIns; }
  }
  pushRev(KEEP, x + 1);
  return rev.reverse();
}

// ---------------------------------------------------------------- the patch

/** A line as the patch writes it: its op, the line, a newline, and "%" on a line of its own when it had none. */
function written(op, line) {
  return line.endsWith('\n') ? `${op}${line}` : `${op}${line}\n%\n`;
}

/** make.fun's own patch of input.old into input.new. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const intern = new Map();
  const strings = [];
  const a = tokenize(input.old, intern, strings);
  const b = tokenize(input.new, intern, strings);
  const n = a.length;
  const m = b.length;
  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;
  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  runs.push(...editRuns(a.subarray(prefix, n - suffix), b.subarray(prefix, m - suffix)));
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  // The change runs: each a stretch of deletions and insertions between two kept lines, at old line o and new line p.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes.at(-1);
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks.at(-1);
    const prev = h?.at(-1);
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }
  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h.at(-1);
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written('=', strings[a[at]]));
      for (let i = 0; i < c.dels; i++) out.push(written('-', strings[a[c.o + i]]));
      for (let i = 0; i < c.ins; i++) out.push(written('+', strings[b[c.p + i]]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', strings[a[at]]));
  }
  return out.join('');
}
