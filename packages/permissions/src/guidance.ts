import { detectEnvironment } from './detection';
import { browserNames, getInstructions } from './instructions';

import type { OperatingSystem } from './detection';

const systemNames: Record<OperatingSystem, string> = {
  ios: 'iOS or iPadOS',
  android: 'Android',
  windows: 'Windows',
  macos: 'macOS',
  unknown: '',
};

/** Mount the recovery controls and remove only our own DOM on cleanup. */
export function showGuidance(
  container: string | HTMLElement | undefined,
  signal: AbortSignal,
  onRetry: () => void,
  onDismiss: () => void,
) {
  const host = typeof container === 'string' ? document.getElementById(container) : container;

  if (container !== undefined && !host) {
    throw new Error('Location permissions container not found.');
  }

  const previous = document.activeElement;

  const dialog =
    !host && typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal === 'function'
      ? document.createElement('dialog')
      : undefined;

  const root = dialog ?? document.createElement('section');
  root.className = 'radar-permissions';

  const environment = detectEnvironment();

  const title = document.createElement('h2');
  title.textContent = 'Enable location access';
  root.setAttribute('aria-label', title.textContent);
  root.append(title);

  const browser = environment.browser === 'unknown' ? '' : browserNames[environment.browser];

  const platform = [browser, systemNames[environment.os]].filter(Boolean).join(' on ');

  if (platform) {
    const subtitle = document.createElement('p');
    subtitle.textContent = platform;
    root.append(subtitle);
  }

  for (const step of getInstructions(environment)) {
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

  const status = document.createElement('p');
  status.setAttribute('role', 'status');

  const actions = document.createElement('div');
  actions.className = 'radar-permissions-actions';

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Try again';
  retry.addEventListener('click', onRetry, { signal });

  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.textContent = 'Dismiss';
  dismiss.addEventListener('click', onDismiss, { signal });

  actions.append(retry, dismiss);
  root.append(status, actions);

  signal.addEventListener(
    'abort',
    () => {
      const restore = root.contains(document.activeElement);

      if (dialog?.open) {
        dialog.close?.();
      }

      root.remove();

      if (restore && previous instanceof HTMLElement && previous.isConnected) {
        previous.focus();
      }
    },
    { once: true },
  );

  (host ?? document.body).append(root);

  if (dialog) {
    dialog.addEventListener('cancel', onDismiss, { signal });
    dialog.addEventListener('close', onDismiss, { signal });

    title.tabIndex = -1;
    title.autofocus = true;

    dialog.showModal();
    title.focus();
  } else {
    root.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();
        onDismiss();
      },
      { signal },
    );

    if (!host) {
      title.tabIndex = -1;
      title.focus();
    }
  }

  return {
    setChecking(checking: boolean) {
      // Keep focus on Retry. The controller suppresses duplicate attempts.
      retry.setAttribute('aria-disabled', String(checking));

      status.textContent = checking
        ? 'Checking location access…'
        : 'Location access is still blocked. Check the settings above and try again.';
    },
  };
}
