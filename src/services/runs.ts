import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { RunDetail, RunSummary } from "@/types/api";

export const runsQueryKey = ["runs"] as const;
export const runQueryKey = (runId: string) => ["runs", runId] as const;

/** Real persisted run history from GET /api/runs. */
export function useRunsQuery(): UseQueryResult<RunSummary[]> {
  return useQuery({
    queryKey: runsQueryKey,
    queryFn: () => apiClient.listRuns(),
  });
}

/** A single persisted run's full detail from GET /api/runs/{id}. */
export function useRunQuery(runId: string): UseQueryResult<RunDetail> {
  return useQuery({
    queryKey: runQueryKey(runId),
    queryFn: () => apiClient.getRun(runId),
    enabled: runId.length > 0,
    retry: false,
  });
}

export function useDeleteRunMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (runId: string) => apiClient.deleteRun(runId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: runsQueryKey });
    },
  });
}

/** Sorts newest-first by created_at; the backend already returns runs this
 * way, but callers that select "the latest run" from cached data should not
 * assume ordering survives cache updates. */
export function sortRunsByNewest(runs: RunSummary[]): RunSummary[] {
  return [...runs].sort((a, b) => b.created_at.localeCompare(a.created_at));
}
