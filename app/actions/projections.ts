'use server';
/**
 * Projection actions (TASK_BOARD T3.7). Wrappers over lib/server/projection.ts.
 */
import {
  computeProjection,
  deleteScenario as deleteScenarioImpl,
  listScenarios as listScenariosImpl,
  saveScenario as saveScenarioImpl,
} from '@/lib/server/projection';
import type { ProjectionInput, ProjectionResult, ProjectionScenarioView } from '@/lib/types';

export async function getProjection(input: ProjectionInput): Promise<ProjectionResult> {
  return computeProjection(input);
}

export async function listScenarios(): Promise<ProjectionScenarioView[]> {
  return listScenariosImpl();
}

export async function saveScenario(
  input: ProjectionInput & { name: string },
): Promise<{ id: string }> {
  return saveScenarioImpl(input);
}

export async function deleteScenario(id: string): Promise<void> {
  return deleteScenarioImpl(id);
}
