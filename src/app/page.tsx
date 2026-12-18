import Link from 'next/link';
import { loadContent } from '@/lib/content';
import { ProgressPanel } from '@/components/ProgressPanel';
import { SyncPanel } from '@/components/SyncPanel';

export default function Dashboard() {
  const { lessons, manifest, scenarios } = loadContent();
  const published = lessons.filter((l) => l.status === 'published');
  const interviewCount = lessons.reduce((n, l) => n + l.interview.length, 0);

  return (
    <div className="page">
      <p className="eyebrow">Personal engineering curriculum</p>
      <h1>Dashboard</h1>
      <p className="lead">
        {manifest.modules.length} modules planned across 30 days. {lessons.length} lessons written,
        {' '}{published.length} published, {scenarios.length} scenarios, {interviewCount} interview questions.
      </p>
      <ProgressPanel totalLessons={lessons.length} />
      <SyncPanel />
      <p style={{ marginTop: 24 }}>
        <Link href="/roadmap">Open the 30-day roadmap →</Link>
      </p>
    </div>
  );
}
