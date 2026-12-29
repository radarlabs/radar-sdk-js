import { detectEnvironment } from './detection';
import { browserNames } from './instructions';
import { button, createModal } from './modal';

export function showPrimer(request: AbortSignal, onConfirm: () => void, onDismiss: () => void) {
  const { dialog, signal, open, close } = createModal(request, onDismiss);
  const { browser, os } = detectEnvironment();
  const name = browserNames[browser];
  const mobile = os === 'ios' || os === 'android';

  const example = document.createElement('div');
  example.className = 'radar-prompt-example';
  example.setAttribute('aria-hidden', 'true');
  const header = document.createElement('div');
  header.textContent = browser === 'unknown' ? 'Location permission' : name;
  const panel = document.createElement('div');
  const question = document.createElement('strong');
  question.textContent = 'Allow example.com to use your location?';
  panel.append(question);
  const choices =
    browser === 'safari'
      ? ['Don’t Allow', 'Allow']
      : browser === 'chrome'
        ? ['Don’t allow', 'Allow while visiting the site']
        : ['Block', 'Allow'];
  for (const label of choices) {
    const choice = document.createElement('span');
    choice.textContent = label;
    panel.append(choice);
  }
  if (mobile) example.classList.add('radar-prompt-mobile');
  example.append(header, panel);

  const message = document.createElement('p');
  const allow = document.createElement('strong');
  allow.textContent = 'Allow';
  message.append('Select ', allow, ` when ${name} asks to share your location with this site.`);

  const confirm = button(
    'Got it',
    () => {
      close();
      onConfirm();
    },
    signal,
  );
  confirm.className = 'radar-confirm';
  dialog.append(example, message, confirm);
  open();
}
