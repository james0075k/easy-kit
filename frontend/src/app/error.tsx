'use client';
export default function Oops({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="stack" style={{ paddingTop: '2rem' }}>
      <h1>This page stopped working</h1>
      <p className="muted">Your files were not sent anywhere. Load the page again to carry on.</p>
      <p>
        <button className="btn main" onClick={reset}>
          Load again
        </button>
      </p>
    </div>
  );
}
