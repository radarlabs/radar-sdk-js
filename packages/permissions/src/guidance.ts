import { detectEnvironment } from './detection';
import { getInstructions } from './instructions';

/** Mount the recovery controls and remove only our own DOM on cleanup. */
export function showGuidance(
  container: string | HTMLElement | undefined,
  signal: AbortSignal,
  onRetry: () => void,
  onDismiss: () => void,
): HTMLButtonElement {
  const host = typeof container === 'string' ? document.getElementById(container) : container;
  if (container !== undefined && !host) throw new Error('Location permissions container not found.');

  const dialog =
    !host && typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal === 'function'
      ? document.createElement('dialog')
      : undefined;
  const root = dialog ?? document.createElement('section');
  root.className = 'radar-permissions';
  root.setAttribute('aria-label', 'Enable location access');

  for (const step of getInstructions(detectEnvironment())) {
    const heading = document.createElement('h3');
    heading.textContent = step.title;
    const list = document.createElement('ol');
    for (const instruction of step.instructions) {
      const item = document.createElement('li');
      item.textContent = instruction;
      list.append(item);
    }
    root.append(heading, list);
  }

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Try again';
  retry.addEventListener('click', onRetry, { signal });

  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.textContent = 'Dismiss';
  dismiss.addEventListener('click', onDismiss, { signal });

  root.append(retry, dismiss);
  signal.addEventListener('abort', () => root.remove(), { once: true });
  (host ?? document.body).append(root);

  if (dialog) {
    dialog.addEventListener('cancel', onDismiss, { signal });
    dialog.addEventListener('close', onDismiss, { signal });
    dialog.showModal();
  }

  return retry;
}
