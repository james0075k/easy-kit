'use client';
import { useEffect, useRef, useState } from 'react';
import type { Shot } from '@/engines/files/scan';
import { join, readCode, type LinkState } from '@/lib/phone-link';
import { Icon } from './Icon';
import { Camera } from './runners/Camera';
import Scan from './runners/Scan';
import { errorText } from './ui';

type Photo = Shot & { at: 'waiting' | 'sent' | 'bad' };
const label = { waiting: 'Waiting', sent: 'On the computer', bad: 'Could not be read' };

/** The phone's side: takes photos and sends each one. If that fails, the phone can finish the PDF itself. */
export function PhoneCamera() {
  const [state, setState] = useState<LinkState>('joining'),
    [bad, setBad] = useState(''),
    [photos, setPhotos] = useState<Photo[]>([]),
    link = useRef<Awaited<ReturnType<typeof join>> | null>(null),
    begun = useRef(false),
    sending = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    const code = readCode(location.hash);
    // The key has done its job. Keep it out of the phone's history.
    history.replaceState(history.state, '', location.pathname);
    if (!code) {
      setBad('Open this page by scanning the code in Scan to PDF on your computer.');
      return;
    }
    join(code, setState).then(
      (l) => (link.current = l),
      (e) => setBad(errorText(e)),
    );
    addEventListener('pagehide', () => link.current?.stop());
  }, []);
  // A locked phone drops the connection, so ask the screen to stay on.
  useEffect(() => {
    if (state !== 'connected') return;
    let lock: WakeLockSentinel | undefined,
      on = true;
    const hold = () => {
      if (document.visibilityState === 'visible')
        navigator.wakeLock?.request('screen').then(
          (l) => (on ? (lock = l) : void l.release()),
          () => {},
        );
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      on = false;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, [state]);
  useEffect(() => {
    const p = photos.find((x) => x.at === 'waiting');
    if (state !== 'connected' || !p || sending.current || !link.current) return;
    sending.current = true;
    link.current.send(p.blob).then(
      (ok) => {
        sending.current = false;
        setPhotos((l) => l.map((x) => (x.url === p.url ? { ...x, at: ok ? 'sent' : 'bad' } : x)));
      },
      // The connection has gone. The page says so, and the photo stays here.
      () => {},
    );
  }, [photos, state]);

  const sent = photos.filter((p) => p.at === 'sent').length,
    left = photos.filter((p) => p.at !== 'sent'),
    over = !!bad || state === 'closed' || state === 'failed';
  if (over)
    return (
      <div className="stack">
        <p className={`msg${state === 'closed' && !left.length ? '' : ' bad'}`} role="alert">
          <Icon name="info" />
          <span>
            {bad ||
              (state === 'failed'
                ? 'This phone could not reach the computer. Put both on the same Wi-Fi, or connect the computer to this phone’s hotspot, then make a new code.'
                : left.length
                  ? `The connection closed. ${sent} of ${photos.length} photos reached the computer. The rest are below.`
                  : sent
                    ? `All done. ${sent === 1 ? 'Your photo is' : `All ${sent} photos are`} on the computer. You can close this page.`
                    : 'The computer closed the connection.')}
          </span>
        </p>
        {!(state === 'closed' && sent && !left.length) && (
          <>
            <p>You can also make the PDF here on this phone.</p>
            <Scan onPhone start={left.map((p) => p.blob)} />
          </>
        )}
      </div>
    );
  return (
    <div className="stack">
      <p className="msg" role="status">
        <Icon name={state === 'connected' ? 'check' : 'smartphone'} />
        <span>
          {state !== 'connected'
            ? 'Connecting to your computer… You can start taking photos.'
            : photos.length
              ? `Connected. ${sent} of ${photos.length} on the computer.`
              : 'Connected to your computer. Take a photo of each page.'}
        </span>
      </p>
      <Camera
        next={photos.length + 1}
        grey={false}
        onShot={(s) => setPhotos((l) => [...l, { ...s, at: 'waiting' }])}
      />
      {photos.length > 0 && (
        <ul className="pages">
          {photos.map((p, i) => (
            <li key={p.url} className="page">
              <div className="paper">
                <img src={p.url} alt={`Photo ${i + 1}`} style={{ maxHeight: 180 }} />
              </div>
              <span>{label[p.at]}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">Keep this page open. Save the PDF on the computer when you have every page.</p>
    </div>
  );
}
