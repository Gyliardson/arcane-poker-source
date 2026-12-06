import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import './grimoireInteraction.css';

export function placeGrimoirePower(slots: string[], target: number, powerId: string) {
  if (target < 0 || target >= slots.length || slots[target] === powerId) return slots;
  const previous = slots.indexOf(powerId);
  const next = slots.slice();
  next[target] = powerId;
  if (previous >= 0) next[previous] = slots[target];
  return next;
}

interface Gesture {
  id: number;
  from: number;
  signature: string;
  x: number;
  y: number;
  preview?: HTMLElement;
}

function beginPreview(card: HTMLElement) {
  const bounds = card.getBoundingClientRect();
  const preview = document.createElement('div');
  const copy = card.cloneNode(true) as HTMLElement;
  copy.removeAttribute('data-arrange-slot');
  copy.removeAttribute('data-arrange-power');
  copy.removeAttribute('data-testid');
  copy.querySelectorAll('[id], [data-testid]').forEach(element => {
    element.removeAttribute('id');
    element.removeAttribute('data-testid');
  });
  preview.className = 'arrange-drag-preview';
  preview.setAttribute('popover', 'manual');
  preview.setAttribute('aria-hidden', 'true');
  preview.inert = true;
  Object.assign(preview.style, { left: `${bounds.x}px`, top: `${bounds.y}px`, width: `${bounds.width}px`, height: `${bounds.height}px` });
  preview.append(copy);
  card.after(preview);
  preview.showPopover();
  return preview;
}

export function useGrimoireArrangement(slots: string[], busy: boolean, onChange: (next: string[]) => void) {
  const scope = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const [drag, setDrag] = useState<{ from: number; to: number | null } | null>(null);
  const motion = useRef<{ previous: Map<string, DOMRect>; expected: string } | null>(null);
  const signature = slots.join('|');

  function icons() {
    return [...(scope.current?.querySelectorAll<HTMLElement>('[data-arrange-slot]') ?? [])]
      .map(slot => ({ id: slot.dataset.arrangePower!, image: slot.querySelector<HTMLImageElement>('img[data-power-sigil]') }))
      .filter((entry): entry is { id: string; image: HTMLImageElement } => Boolean(entry.image));
  }

  function choose(target: number, id: string) {
    if (busy || !id) return;
    const next = placeGrimoirePower(slots, target, id);
    if (next === slots) return;
    motion.current = { expected: next.join('|'), previous: new Map(icons().map(({ id, image }) => [id, image.getBoundingClientRect()])) };
    onChange(next);
  }

  useLayoutEffect(() => {
    const step = motion.current;
    motion.current = null;
    if (!step || signature !== step.expected || !scope.current?.isConnected
      || scope.current.closest('.speed-reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const duration = scope.current.closest('.speed-fast') ? 125 : 215;
    for (const { id, image } of icons()) {
      const first = step.previous.get(id);
      if (!first) continue;
      const last = image.getBoundingClientRect();
      const dx = first.x - last.x;
      const dy = first.y - last.y;
      if (Math.abs(dx) + Math.abs(dy) < 1) continue;
      image.getAnimations().forEach(animation => animation.cancel());
      image.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
        { duration, easing: 'cubic-bezier(.18,.8,.24,1)' });
    }
  }, [signature]);

  function cancel() {
    const current = gesture.current;
    if (!current) return;
    suppressClick.current = Boolean(current.preview);
    current.preview?.remove();
    gesture.current = null;
    setDrag(null);
  }

  useLayoutEffect(() => {
    if (busy || gesture.current?.signature !== signature) cancel();
  }, [busy, signature]);

  useEffect(() => () => gesture.current?.preview?.remove(), []);

  useEffect(() => {
    if (!drag) return;
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    };
    window.addEventListener('keydown', escape, true);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('blur', cancel);
    };
  }, [Boolean(drag)]);

  function destination(event: PointerEvent) {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-arrange-slot]');
    return target && scope.current?.contains(target) ? Number(target.dataset.arrangeSlot) : null;
  }

  function slotProps(index: number) {
    return {
      'data-arrange-slot': index,
      'data-arrange-power': slots[index],
      'data-arrange-state': !drag ? undefined
        : index === drag.from ? 'source' : index === drag.to ? 'target' : 'available',
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (gesture.current || event.button !== 0 || !event.isPrimary) return;
        suppressClick.current = false;
        if (busy || !slots[index] || !(event.target instanceof Element)) return;
        // Keep touch scrolling available on the plate, with the sigil as its drag handle.
        if (event.pointerType === 'touch' && !event.target.closest('img[data-power-sigil]')) return;
        gesture.current = { id: event.pointerId, from: index, signature, x: event.clientX, y: event.clientY };
        // Capturing the original target keeps native click activation on the inner selector.
        event.target.setPointerCapture(event.pointerId);
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const current = gesture.current;
        if (!current || current.id !== event.pointerId) return;
        const x = event.clientX - current.x;
        const y = event.clientY - current.y;
        if (!current.preview && Math.hypot(x, y) < 8) return;
        current.preview ??= beginPreview(event.currentTarget);
        current.preview.style.transform = `translate(${x}px, ${y}px)`;
        const to = destination(event);
        setDrag(previous => previous?.to === to ? previous : { from: current.from, to });
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        const current = gesture.current;
        if (!current || current.id !== event.pointerId) return;
        const target = current.preview && current.signature === signature ? destination(event) : null;
        cancel();
        if (target !== null && target !== current.from) choose(target, slots[current.from]);
      },
      onPointerCancel: (event: PointerEvent<HTMLElement>) => {
        if (gesture.current?.id === event.pointerId) cancel();
      },
      onLostPointerCapture: (event: PointerEvent<HTMLElement>) => {
        if (gesture.current?.id === event.pointerId) cancel();
      },
      onDragStart: (event: React.DragEvent<HTMLElement>) => event.preventDefault(),
    };
  }

  function acceptClick(detail: number) {
    if (!detail || !suppressClick.current) return true;
    suppressClick.current = false;
    return false;
  }

  return { scope, slotProps, choose, acceptClick, cancel };
}
