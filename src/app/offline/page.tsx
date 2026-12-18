import { OfflineLibrary } from '@/components/OfflineLibrary';

export const metadata = { title: 'Offline library' };

export default function Offline() {
  return (
    <div className="page">
      <p className="eyebrow">Reading without a network</p>
      <h1>Offline library</h1>
      <p className="lead">
        Lessons you open are saved in this browser, so you can read them on a train or a plane. Saved
        copies do not include the quiz or the tutor, and they stay on this device only.
      </p>
      <OfflineLibrary />
    </div>
  );
}
