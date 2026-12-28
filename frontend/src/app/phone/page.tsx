import type { Metadata } from 'next';
import { Icon } from '@/components/Icon';
import { PhoneCamera } from '@/components/PhoneCamera';
export const metadata: Metadata = {
  title: 'Scan with your phone',
  description: 'Take photos here and they appear on your computer.',
  robots: { index: false },
};
export default function Phone() {
  return (
    <>
      <header className="title">
        <h1>Scan with your phone</h1>
      </header>
      <section className="work glass" aria-label="Scan with your phone">
        <PhoneCamera />
      </section>
      <p className="where">
        <Icon name="smartphone" />
        Your photos go straight to your computer. Our server only introduces the two devices and never sees
        the photos.
      </p>
    </>
  );
}
