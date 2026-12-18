import 'katex/dist/katex.min.css';
import { Calculators } from '@/components/Calculators';
import { SagaLab } from '@/components/SagaLab';

export const metadata = { title: 'Labs' };

export default function Labs() {
  return (
    <div className="page-wide">
      <p className="eyebrow">Interactive labs</p>
      <h1>Labs</h1>
      <p className="lead">
        Educational tools, not benchmarks. The calculators use textbook formulas and the simulator runs the
        repository’s saga code. Their numbers describe the inputs you give them, not any real system.
      </p>
      <Calculators />
      <SagaLab />
    </div>
  );
}
