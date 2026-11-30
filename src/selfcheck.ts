import { checkChallenge } from './check.ts';
import { ensureLab } from './lab.ts';
import { listChallenges } from './workspace.ts';

ensureLab();

let failed = false;
for (const challenge of listChallenges()) {
  const check = await checkChallenge(challenge);
  const status = check.problems.length === 0 ? 'OK  ' : 'FAIL';
  console.log(`${status} ${challenge}: ${check.hiddenTotal} hidden tests, flawed solution fails ${check.flawedFailures}`);
  for (const problem of check.problems) {
    failed = true;
    console.log(`     - ${problem}`);
  }
}
process.exit(failed ? 1 : 0);
