export function button(label: string, action: () => void, signal: AbortSignal) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = label;
  control.addEventListener('click', action, { signal });
  return control;
}

export function createModal(request: AbortSignal, onDismiss: () => void) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const dialog = document.createElement('dialog');
  if (typeof dialog.showModal !== 'function') {
    throw new Error('Location guidance requires modal dialog support.');
  }

  const previous = document.activeElement;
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

  function close() {
    // Remove the close handler before closing a primer that was confirmed.
    lifetime.abort();
    const restore = dialog.contains(document.activeElement);
    if (dialog.open) dialog.close();
    dialog.remove();
    if (restore && previous instanceof HTMLElement && previous.isConnected) previous.focus();
  }

  request.addEventListener('abort', close, { once: true, signal });
  dialog.addEventListener('cancel', onDismiss, { signal });
  dialog.addEventListener('close', onDismiss, { signal });

  function open() {
    document.body.append(dialog);
    dialog.showModal();
    title.focus();
  }

  return { dialog, signal, open, close };
}
