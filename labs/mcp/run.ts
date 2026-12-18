import { runLab } from './lab';

const approve = process.argv.includes('--approve');
const outcome = await runLab({ approve });
for (const m of outcome.messages) console.log(`[${m.role}] ${m.content}`);
console.log(`status: ${outcome.status}`);
