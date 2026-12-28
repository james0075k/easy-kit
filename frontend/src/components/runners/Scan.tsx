'use client';
import { useEffect, useRef, useState } from 'react';
import { lib, save, toBlob } from '@/engines/files/pdf-core';
import type { Output } from '@/lib/files';
import { Icon } from '../Icon';
import { errorText, Problem, Results } from '../ui';

export default function Scan() {
  const video = useRef<HTMLVideoElement>(null),
    [live, setLive] = useState<MediaStream | null>(null),
    [shots, setShots] = useState<{ url: string; blob: Blob; w: number; h: number }[]>([]),
    [grey, setGrey] = useState(true),
    [bad, setBad] = useState(''),
    [out, setOut] = useState<Output[] | null>(null);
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
  async function add(src: CanvasImageSource, w: number, h: number) {
    const k = Math.min(1, 2400 / Math.max(w, h)),
      c = Object.assign(document.createElement('canvas'), {
        width: Math.round(w * k),
        height: Math.round(h * k),
      }),
      g = c.getContext('2d')!;
    g.drawImage(src, 0, 0, c.width, c.height);
    if (grey) {
      // Turn paper white and ink dark, whatever the lighting.
      const d = g.getImageData(0, 0, c.width, c.height),
        p = d.data,
        hist = new Uint32Array(256);
      for (let i = 0; i < p.length; i += 4) {
        const y = (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8;
        p[i] = y;
        hist[y]++;
      }
      const n = c.width * c.height;
      let lo = 0,
        hi = 255,
        s = 0;
      while (lo < 255 && (s += hist[lo]) < n * 0.02) lo++;
      s = 0;
      while (hi > 0 && (s += hist[hi]) < n * 0.35) hi--;
      const r = Math.max(40, hi - lo);
      for (let i = 0; i < p.length; i += 4) {
        const y = Math.min(255, Math.max(0, ((p[i] - lo) / r) * 255));
        p[i] = p[i + 1] = p[i + 2] = y;
      }
      g.putImageData(d, 0, 0);
    }
    const blob = await toBlob(c, 'image/jpeg', 0.85);
    setShots((l) => [...l, { blob, url: URL.createObjectURL(blob), w: c.width, h: c.height }]);
  }
  async function pick(l: FileList | null) {
    setBad('');
    for (const f of l ?? [])
      try {
        const b = await createImageBitmap(f);
        await add(b, b.width, b.height);
        b.close();
      } catch {
        setBad(`${f.name} could not be opened as a picture.`);
      }
  }
  async function go() {
    try {
      const { PDFDocument } = await lib(),
        doc = await PDFDocument.create();
      for (const s of shots) {
        const img = await doc.embedJpg(await s.blob.arrayBuffer()),
          k = 842 / Math.max(s.w, s.h),
          W = s.w * k,
          H = s.h * k;
        doc.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H });
      }
      setLive(null);
      setOut([{ name: 'scan.pdf', blob: await save(doc) }]);
    } catch (e) {
      setBad(errorText(e));
    }
  }
  if (out)
    return (
      <Results
        files={out}
        onReset={() => {
          setOut(null);
          setShots([]);
        }}
      />
    );
  return (
    <div className="stack">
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
              onClick={() => {
                const v = video.current!;
                void add(v, v.videoWidth, v.videoHeight);
              }}
            >
              <Icon name="camera" />
              Take page {shots.length + 1}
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
                void pick(e.target.files);
                e.target.value = '';
              }}
            />
            <Icon name="image" />
            Take or choose photos
          </label>
        </div>
      )}
      <label className="check">
        <input type="checkbox" checked={grey} onChange={(e) => setGrey(e.target.checked)} />
        Clean up as a black and white document
      </label>
      {shots.length > 0 && (
        <>
          <ul className="pages">
            {shots.map((s, i) => (
              <li key={s.url} className="page">
                <div className="paper">
                  <img src={s.url} alt={`Page ${i + 1}`} style={{ maxHeight: 180 }} />
                </div>
                <div className="row">
                  <span>Page {i + 1}</span>
                  <button
                    className="btn mini sq"
                    aria-label={`Delete page ${i + 1}`}
                    onClick={() => setShots((l) => l.filter((x) => x !== s))}
                  >
                    <Icon name="trash-2" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="row">
            <button className="btn main" onClick={() => void go()}>
              Save as PDF
            </button>
          </div>
        </>
      )}
      <Problem>{bad}</Problem>
    </div>
  );
}
