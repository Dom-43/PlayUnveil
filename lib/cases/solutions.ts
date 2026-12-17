import "server-only";
import type { CaseSolution } from "../case-types";
import { midnightTransferSolution } from "./midnight-transfer.solution";
import { tipJarSolution } from "./tip-jar.solution";

const allSolutions: CaseSolution[] = [tipJarSolution, midnightTransferSolution];

export function getSolution(caseId: string): CaseSolution | undefined {
  return allSolutions.find((s) => s.caseId === caseId);
}
