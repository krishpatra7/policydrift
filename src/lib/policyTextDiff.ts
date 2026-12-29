export type DiffLineType = "unchanged" | "added" | "removed" | "modified";

export interface DiffLine {
  type: DiffLineType;
  oldLineNumber: number | null;
  newLineNumber: number | null;
  oldText: string | null;
  newText: string | null;
}

/** Line-level LCS diff between two full policy documents. */
export function diffPolicyText(oldPolicy: string, newPolicy: string): DiffLine[] {
  const oldLines = oldPolicy.split("\n");
  const newLines = newPolicy.split("\n");
  const n = oldLines.length;
  const m = newLines.length;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i]![j]! =
        oldLines[i] === newLines[j]
          ? table[i + 1]![j + 1]! + 1
          : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (oldLines[i] === newLines[j]) {
      out.push({
        type: "unchanged",
        oldLineNumber: i + 1,
        newLineNumber: j + 1,
        oldText: oldLines[i]!,
        newText: newLines[j]!,
      });
      i++;
      j++;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) {
      out.push({
        type: "removed",
        oldLineNumber: i + 1,
        newLineNumber: null,
        oldText: oldLines[i]!,
        newText: null,
      });
      i++;
    } else {
      out.push({
        type: "added",
        oldLineNumber: null,
        newLineNumber: j + 1,
        oldText: null,
        newText: newLines[j]!,
      });
      j++;
    }
  }
  while (i < n) {
    out.push({
      type: "removed",
      oldLineNumber: i + 1,
      newLineNumber: null,
      oldText: oldLines[i]!,
      newText: null,
    });
    i++;
  }
  while (j < m) {
    out.push({
      type: "added",
      oldLineNumber: null,
      newLineNumber: j + 1,
      oldText: null,
      newText: newLines[j]!,
    });
    j++;
  }

  const merged: DiffLine[] = [];
  for (let k = 0; k < out.length; k++) {
    const cur = out[k]!;
    const next = out[k + 1];
    if (cur.type === "removed" && next && next.type === "added") {
      merged.push({
        type: "modified",
        oldLineNumber: cur.oldLineNumber,
        newLineNumber: next.newLineNumber,
        oldText: cur.oldText,
        newText: next.newText,
      });
      k++;
    } else {
      merged.push(cur);
    }
  }
  return merged;
}
