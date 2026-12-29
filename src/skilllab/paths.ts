import os from 'node:os';
import path from 'node:path';
import { RESULTS_DIR, ROOT } from '../paths.ts';

export const EVALS_DIR = path.join(ROOT, 'evals', 'skilllab');
export const SKILLS_DIR = path.join(ROOT, 'skills', 'clarify-requirements');
export const SKILLLAB_RESULTS = path.join(RESULTS_DIR, 'skilllab');
export const TOOLCHAIN_DIR = path.join(ROOT, 'docker', 'eval');
export const HARNESS_DIR = path.join(ROOT, 'src', 'skilllab');

// Both trees live outside the repo: an agent workspace must not sit next to private scenario files.
export const SL_LAB = process.env.AGENTTRUST_SKILLLAB_LAB ?? path.join(os.tmpdir(), 'agenttrust-skilllab-lab');
export const SL_WORKSPACES = path.join(SL_LAB, 'ws');
export const SL_EVAL = process.env.AGENTTRUST_SKILLLAB_EVAL ?? path.join(os.tmpdir(), 'agenttrust-skilllab-eval');

export const SKILL_NAME = 'clarify-requirements';
