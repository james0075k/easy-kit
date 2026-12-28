'use client';
import { Art } from '@/components/Art';
export default function Oops({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="blank">
      <Art name="broken" />
      <div>
        <h1>This page stopped working</h1>
        <p className="muted">Load the page again to carry on. You may need to choose your files again.</p>
        <p style={{ marginTop: '1rem' }}>
          <button className="btn main" onClick={reset}>
            Load again
          </button>
        </p>
      </div>
    </div>
  );
}
