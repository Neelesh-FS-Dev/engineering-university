import { loadContent } from '@/lib/content';
import { ScenarioList } from '@/components/ScenarioList';

export const metadata = { title: 'Engineering scenarios' };

export default function Scenarios() {
  const { scenarios, manifest } = loadContent();
  const rows = scenarios.map((s) => ({ id: s.id, title: s.title, difficulty: s.difficulty, module: s.module, scale_assumptions: s.scale_assumptions }));
  const modules = manifest.modules
    .filter((m) => scenarios.some((s) => s.module === m.slug))
    .map((m) => ({ slug: m.slug, title: m.title }));
  return (
    <div className="page">
      <p className="eyebrow">Real-world engineering scenarios</p>
      <h1>Scenarios</h1>
      <p className="lead">
        Each scenario states its scale assumptions, a naive approach, why it fails, and the fix.
        {' '}{scenarios.length} written so far.
      </p>
      <ScenarioList scenarios={rows} modules={modules} />
    </div>
  );
}
