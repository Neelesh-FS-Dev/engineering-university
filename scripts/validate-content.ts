import { validateContent } from '../src/lib/content';

const issues = validateContent();
const errors = issues.filter((i) => i.level === 'error');
const warnings = issues.filter((i) => i.level === 'warning');

for (const w of warnings) console.warn(`warn   ${w.file}: ${w.message}`);
for (const e of errors) console.error(`error  ${e.file}: ${e.message}`);
console.log(`content: ${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
