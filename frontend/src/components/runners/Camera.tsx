'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { readShot, toShot, type Shot } from '@/engines/files/scan';
import { Icon } from '../Icon';
import { Problem } from '../ui';

/** Takes photos with the camera, or picks ones already on the device. */
export function Camera({
  next,
  grey,
  onShot,
  children,
}: {
  /** Number of the next page, shown on the button. */
  next: number;
  grey: boolean;
  onShot: (s: Shot) => void;
  /** More buttons, shown while the camera is closed. */
  children?: ReactNode;
}) {
  const video = useRef<HTMLVideoElement>(null),
    [live, setLive] = useState<MediaStream | null>(null),
    [bad, setBad] = useState('');
  useEffect(() => {
    if (video.current && live) video.current.srcObject = live;
    return () => live?.getTracks().forEach((t) => t.stop());
  }, [live]);
  async function start() {
    setBad('');
    try {
      setLive(
        await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 2560 }, height: { ideal: 1440 } },
        }),
      );
    } catch {
      setBad(
        'The camera could not be opened. Allow camera access in your browser, or use “Take or choose photos”.',
      );
    }
  }
  async function pick(l: File[]) {
    setBad('');
    for (const f of l)
      try {
        onShot(await readShot(f, grey));
      } catch {
        setBad(`${f.name} could not be opened as a picture.`);
      }
  }
  return (
    <>
      {live ? (
        <>
          <video
            ref={video}
            autoPlay
            playsInline
            muted
            style={{ width: '100%', maxHeight: '60vh', borderRadius: 14, background: '#000' }}
          />
          <div className="row">
            <button
              className="btn main"
              onClick={async () => {
                const v = video.current!;
                if (v.videoWidth) onShot(await toShot(v, v.videoWidth, v.videoHeight, grey));
              }}
            >
              <Icon name="camera" />
              Take page {next}
            </button>
            <button className="btn" onClick={() => setLive(null)}>
              Close camera
            </button>
          </div>
        </>
      ) : (
        <div className="row">
          <button className="btn main" onClick={() => void start()}>
            <Icon name="camera" />
            Open camera
          </button>
          <label className="btn">
            <input
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              className="sr"
              onChange={(e) => {
                void pick([...(e.target.files ?? [])]);
                e.target.value = '';
              }}
            />
            <Icon name="image" />
            Take or choose photos
          </label>
          {children}
        </div>
      )}
      <Problem>{bad}</Problem>
    </>
  );
}
