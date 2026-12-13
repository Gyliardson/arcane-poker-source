import type { KeyboardEvent } from 'react';

export function handleTabKeys(event: KeyboardEvent<HTMLElement>) {
  if (!(event.target instanceof HTMLButtonElement)) return;
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const active = tabs.indexOf(event.target);
  if (active < 0) return;
  let next: number;
  switch (event.key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      next = (active + tabs.length - 1) % tabs.length;
      break;
    case 'ArrowRight':
    case 'ArrowDown':
      next = (active + 1) % tabs.length;
      break;
    case 'Home':
      next = 0;
      break;
    case 'End':
      next = tabs.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  tabs[next].focus();
  tabs[next].click();
}
