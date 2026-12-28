import { useEffect, useRef, useState, type RefObject } from 'react';

/** Dragging a picture that is already on the page also counts as "files", so those drags are left out. */
let own = false;
const hasFiles = (e: DragEvent) => !own && !!e.dataTransfer?.types.includes('Files');
const zones = '[data-drop]';
/** A plain file box, such as the one for a watermark picture, takes its own drops. */
const plainBox = (e: DragEvent) => (e.target as Element).closest?.('input[type=file]:not(.sr)');

/** Without this, a file dropped beside the drop area makes the browser leave the page and lose the work. */
export function useDropGuard() {
  useEffect(() => {
    const start = () => void (own = true),
      end = () => void (own = false);
    const guard = (e: DragEvent) => {
      if (!hasFiles(e) || plainBox(e)) return;
      e.preventDefault();
      if (!document.querySelector(zones)) e.dataTransfer!.dropEffect = 'none';
    };
    addEventListener('dragstart', start);
    addEventListener('dragend', end);
    addEventListener('dragover', guard);
    addEventListener('drop', guard);
    return () => {
      removeEventListener('dragstart', start);
      removeEventListener('dragend', end);
      removeEventListener('dragover', guard);
      removeEventListener('drop', guard);
    };
  }, []);
}
/** Takes files dropped anywhere on the page. With several zones, the one under the pointer wins, then the first. */
export function usePageDrop(box: RefObject<HTMLElement | null>, onFiles: (f: File[]) => void) {
  const [over, setOver] = useState(false),
    latest = useRef(onFiles);
  useEffect(() => {
    latest.current = onFiles;
  });
  useEffect(() => {
    const mine = (e: DragEvent) =>
      ((e.target as Element).closest?.(zones) ?? document.querySelector(zones)) === box.current;
    const move = (e: DragEvent) => {
      if (hasFiles(e)) setOver(mine(e) && !plainBox(e));
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setOver(false);
    };
    const drop = (e: DragEvent) => {
      setOver(false);
      if (!hasFiles(e) || plainBox(e) || !mine(e)) return;
      e.preventDefault();
      const f = [...e.dataTransfer!.files];
      if (f.length) latest.current(f);
    };
    addEventListener('dragover', move);
    addEventListener('dragleave', leave);
    addEventListener('drop', drop);
    return () => {
      removeEventListener('dragover', move);
      removeEventListener('dragleave', leave);
      removeEventListener('drop', drop);
    };
  }, [box]);
  return over;
}
