import { ImageResponse } from 'next/og';
import { site } from '@/site.config';
/** The picture shown when a link is shared. */
export const ogSize = { width: 1200, height: 630 };
export const og = (title: string, text: string, tint = '#0f9f8d') =>
  new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 72,
        color: '#0b211b',
        background: 'linear-gradient(115deg, #cfe8f7 0%, #e3efea 45%, #ffd9b5 100%)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          right: 70,
          top: 90,
          width: 230,
          height: 230,
          borderRadius: 60,
          background: tint,
          transform: 'rotate(-8deg)',
          display: 'flex',
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: 20,
          top: 190,
          width: 230,
          height: 230,
          borderRadius: 60,
          background: 'rgba(255,255,255,.62)',
          border: '3px solid rgba(255,255,255,.95)',
          display: 'flex',
        }}
      />
      <div style={{ fontSize: 34, fontWeight: 700, display: 'flex' }}>{site.name}</div>
      <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 850 }}>
        <div style={{ fontSize: 82, fontWeight: 700, letterSpacing: -3, lineHeight: 1.05 }}>{title}</div>
        <div style={{ fontSize: 34, marginTop: 24, color: '#35524b', lineHeight: 1.35 }}>{text}</div>
      </div>
    </div>,
    ogSize,
  );
