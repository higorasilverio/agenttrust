import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CHALLENGES_DIR = path.join(ROOT, 'challenges');
export const RESULTS_DIR = path.join(ROOT, 'results');
export const RUNS_DIR = path.join(RESULTS_DIR, 'runs');

// The lab lives outside the repo on purpose: an agent workspace must not sit
// next to the hidden tests or the reference solutions.
export const LAB = process.env.AGENTTRUST_LAB ?? path.join(os.tmpdir(), 'agenttrust-lab');
export const WORKSPACES = path.join(LAB, 'ws');
// Evaluation happens in a separate tree the agent workspace cannot walk up to.
export const EVAL_ROOT = process.env.AGENTTRUST_EVAL ?? path.join(os.tmpdir(), 'agenttrust-eval');
