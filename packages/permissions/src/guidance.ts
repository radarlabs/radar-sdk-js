import { detectEnvironment } from './detection';
import { illustration } from './illustration';
import { browserNames, getInstructions } from './instructions';

import type { OperatingSystem } from './detection';

const systemNames: Record<OperatingSystem, string> = {
  ios: 'iOS or iPadOS',
  android: 'Android',
  windows: 'Windows',
  macos: 'macOS',
  unknown: '',
};

function button(label: string, action: () => void, signal: AbortSignal) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = label;
  control.addEventListener('click', action, { signal });
  return control;
}

export function showGuidance(signal: AbortSignal, onRetry: () => void, onDismiss: () => void) {
  const dialog = document.createElement('dialog');
  if (typeof dialog.showModal !== 'function') {
    throw new Error('Location guidance requires modal dialog support.');
  }

  const previous = document.activeElement;
  const environment = detectEnvironment();
  const steps = getInstructions(environment);
  dialog.className = 'radar-permissions';

  const title = document.createElement('h2');
  title.textContent = 'Enable location access';
  title.tabIndex = -1;
  title.autofocus = true;
  dialog.setAttribute('aria-label', title.textContent);

  const dismiss = button('×', onDismiss, signal);
  dismiss.className = 'radar-permissions-close';
  dismiss.setAttribute('aria-label', 'Dismiss');
  dialog.append(title, dismiss);

  const browser = environment.browser === 'unknown' ? '' : browserNames[environment.browser];
  const platform = [browser, systemNames[environment.os]].filter(Boolean).join(' on ');
  const subtitle = document.createElement('p');
  subtitle.textContent = platform ? `Check these settings for ${platform}.` : 'Check your device and website settings.';
  dialog.append(subtitle);

  const carousel = document.createElement('div');
  carousel.className = 'radar-carousel';
  const track = document.createElement('div');
  track.className = 'radar-track';
  const dots = document.createElement('div');
  dots.className = 'radar-dots';
  const announcement = document.createElement('span');
  announcement.className = 'radar-sr-only';
  announcement.setAttribute('aria-live', 'polite');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  let index = 0;
  const back = button('', () => goTo(index - 1), signal);
  const next = button('', () => goTo(index + 1), signal);
  back.setAttribute('aria-label', 'Back');
  next.setAttribute('aria-label', 'Next');
  const retry = button('Try again', onRetry, signal);
  retry.className = 'radar-retry';

  const slides = steps.map((step, i) => {
    const slide = document.createElement('section');
    const label = `Step ${i + 1} of ${steps.length}: ${step.title}`;
    slide.setAttribute('aria-label', label);
    slide.append(illustration(step, environment));
    const caption = document.createElement('ol');
    for (const instruction of step.instructions) {
      const item = document.createElement('li');
      item.textContent = instruction;
      caption.append(item);
    }
    slide.append(caption);
    track.append(slide);
    const dot = button('', () => goTo(i), signal);
    dot.setAttribute('aria-label', label);
    dots.append(dot);
    return { slide, dot, label };
  });
  carousel.append(back, track, next);
  dialog.append(carousel, announcement, dots, status, retry);

  function select(target: number) {
    const current = slides[target];
    if (!current) return;
    index = target;
    slides.forEach(({ slide, dot }, i) => {
      slide.setAttribute('aria-hidden', String(i !== index));
      dot.setAttribute('aria-current', String(i === index));
    });
    announcement.textContent = current.label;
    const focused = document.activeElement;
    back.disabled = index === 0;
    next.disabled = index === steps.length - 1;
    if (next.disabled && focused === next) retry.focus();
    if (back.disabled && focused === back) next.focus();
  }

  function goTo(target: number) {
    if (!slides[target]) return;
    track.scrollLeft = target * track.clientWidth;
    select(target);
  }

  select(0);
  // Native scroll snapping handles touch dragging, momentum and trackpads.
  track.addEventListener(
    'scroll',
    () => {
      if (!track.clientWidth) return;
      const target = Math.round(track.scrollLeft / track.clientWidth);
      if (target !== index) select(target);
    },
    { signal },
  );
  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      goTo(index + (event.key === 'ArrowLeft' ? -1 : 1));
    },
    { signal },
  );

  signal.addEventListener(
    'abort',
    () => {
      const restore = dialog.contains(document.activeElement);
      if (dialog.open) dialog.close();
      dialog.remove();
      if (restore && previous instanceof HTMLElement && previous.isConnected) previous.focus();
    },
    { once: true },
  );

  dialog.addEventListener('cancel', onDismiss, { signal });
  dialog.addEventListener('close', onDismiss, { signal });
  document.body.append(dialog);
  dialog.showModal();
  title.focus();

  return {
    setChecking(checking: boolean) {
      retry.setAttribute('aria-disabled', String(checking));
      status.textContent = checking
        ? 'Checking location access…'
        : 'Location access is still blocked. Check your settings and try again.';
    },
  };
}
