import type { Agent } from "@/types/policyDrift";
import { agents } from "./mockData";

export function getAgents(): Agent[] {
  return agents;
}

export function getAgentById(id: string): Agent | undefined {
  return agents.find((a) => a.id === id);
}
