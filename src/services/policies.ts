import type { DiffLine, Policy, PolicyChange, PolicyDiff, PolicyVersion } from "@/types/policyDrift";
import { policies, policyChanges, policyVersions } from "./mockData";

export function getPolicies(): Policy[] {
  return policies;
}

export function getPolicyById(id: string): Policy | undefined {
  return policies.find((p) => p.id === id);
}

export function getPolicyVersions(policyId: string): PolicyVersion[] {
  return policyVersions
    .filter((v) => v.policyId === policyId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function getPolicyVersion(policyId: string, version: string): PolicyVersion | undefined {
  return policyVersions.find((v) => v.policyId === policyId && v.version === version);
}

export function getPolicyChanges(policyId: string, from: string, to: string): PolicyChange[] {
  return policyChanges.filter(
    (c) => c.policyId === policyId && c.fromVersion === from && c.toVersion === to,
  );
}

export function getAllPolicyChanges(): PolicyChange[] {
  return policyChanges;
}

/** Simple LCS line diff between two documents. */
function diffLines(oldLines: string[], newLines: string[]): DiffLine[] {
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

  // Collapse adjacent removed/added pairs into a single "modified" row.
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

export function getPolicyDiff(policyId: string, from: string, to: string): PolicyDiff | undefined {
  const policy = getPolicyById(policyId);
  const fromVersion = getPolicyVersion(policyId, from);
  const toVersion = getPolicyVersion(policyId, to);
  if (!policy || !fromVersion || !toVersion) return undefined;
  return {
    policy,
    from: fromVersion,
    to: toVersion,
    changes: getPolicyChanges(policyId, from, to),
    lines: diffLines(fromVersion.lines, toVersion.lines),
  };
}
