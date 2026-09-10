import type { TestCase, TestSuite } from "@/types/policyDrift";
import { testCases, testSuites } from "./mockData";

export function getTestSuites(): TestSuite[] {
  return testSuites;
}

export function getTestSuiteById(id: string): TestSuite | undefined {
  return testSuites.find((s) => s.id === id);
}

export function getTestCases(suiteId?: string): TestCase[] {
  return suiteId ? testCases.filter((c) => c.suiteId === suiteId) : testCases;
}

export function getTestCaseById(id: string): TestCase | undefined {
  return testCases.find((c) => c.id === id);
}
