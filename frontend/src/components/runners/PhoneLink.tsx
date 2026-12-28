'use client';
import { useEffect, useRef, useState } from 'react';
import { invite, type LinkState } from '@/lib/phone-link';
import { Icon } from '../Icon';
import { errorText, Problem } from '../ui';

const words: Record<LinkState, string> = {
  waiting: 'Point your phone’s camera at this code and open the link.',
  joining: 'Your phone opened the link. Connecting…',
  connected: 'Phone connected. Take photos on the phone and they appear here.',
  closed: 'The phone is no longer connected. The photos already here are safe.',
  expired: 'This code has expired. Codes work for 10 minutes.',
  failed:
    'The two devices could not reach each other. Put both on the same Wi-Fi, or connect this computer to the phone’s hotspot. Office, school and café networks often block this.',
};
/** The computer's side: shows the code, then takes in photos until it is closed. */
export function PhoneLink({
  onPhoto,
  onClose,
}: {
  onPhoto: (b: Blob) => Promise<boolean>;
  onClose: () => void;
}) {
  const [round, setRound] = useState(0),
    [state, setState] = useState<LinkState>('waiting'),
    [qr, setQr] = useState(''),
    [bad, setBad] = useState(''),
    photo = useRef(onPhoto),
    close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    photo.current = onPhoto;
  });
  useEffect(() => {
    // The button that opened this has gone, so take the keyboard focus here.
    close.current?.focus();
    let on = true,
      stop: (() => void) | undefined;
    (async () => {
      const link = await invite({
        state: (s) => on && setState(s),
        photo: (b) => photo.current(b),
      });
      stop = link.stop;
      if (!on) return link.stop();
      const { toDataURL } = await import('qrcode');
      const png = await toDataURL(link.url, { margin: 3, width: 480 });
      if (on) setQr(png);
    })().catch((e) => on && setBad(errorText(e)));
    const leave = () => stop?.();
    addEventListener('pagehide', leave);
    return () => {
      on = false;
      stop?.();
      removeEventListener('pagehide', leave);
    };
  }, [round]);
  const over = !!bad || state === 'closed' || state === 'expired' || state === 'failed';
  return (
    <section className="stack phone-link" aria-label="Use your phone">
      {!over && state === 'waiting' && (
        <div className="qr">
          {qr && <img src={qr} alt="QR code that opens the camera page on your phone" />}
        </div>
      )}
      {!bad && (
        <p className="msg" role="status">
          <Icon name={state === 'connected' ? 'check' : state === 'waiting' ? 'smartphone' : 'info'} />
          <span>{words[state]}</span>
        </p>
      )}
      <Problem>{bad}</Problem>
      {state === 'waiting' && !bad && (
        <p className="hint">
          Both devices need to be on the same Wi-Fi. Photos go straight from the phone to this computer, not
          through our server. The code works once, for 10 minutes.
        </p>
      )}
      <div className="row">
        {over && (
          <button
            className="btn"
            onClick={() => {
              setBad('');
              setQr('');
              setState('waiting');
              setRound((n) => n + 1);
            }}
          >
            Make a new code
          </button>
        )}
        <button ref={close} className="btn" onClick={onClose}>
          {state === 'connected' ? 'Disconnect phone' : 'Close'}
        </button>
      </div>
    </section>
  );
}
