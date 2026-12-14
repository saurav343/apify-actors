type Child = Node | string | number;

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.map(child => typeof child === 'number' ? String(child) : child));
  return node;
}

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing interface element ${id}.`);
  return node as T;
}

const paths: Record<string, string> = {
  layers: 'm12 2 9 5-9 5-9-5 9-5Zm-9 10 9 5 9-5M3 17l9 5 9-5',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  history: 'M3 12a9 9 0 1 1 2 6m-2-1v-6h6m3-5v6l4 2',
  search: 'M16 16l4 4m-3-9a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  shield: 'M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Zm-3-10 2 2 4-4',
  users: 'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m19 0v-2a4 4 0 0 0-3-4m-5-7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm3-4a4 4 0 0 1 0 8',
  building: 'M4 22V4h11v18m0-12h5v12M2 22h20M8 8h3M8 12h3M8 16h3',
  post: 'M5 3h14v18H5zM8 7h8m-8 5h8m-8 5h4',
  jobs: 'M3 7h18v14H3zM8 7V4h8v3m-13 5h18m-9 0v3',
  engagement: 'M20 11a7 7 0 0 1-7 7H8l-5 3 1-5a7 7 0 0 1-1-5c0-4 4-8 9-8s8 4 8 8Zm-12 0h.1m3.9 0h.1m3.9 0h.1',
  chevron: 'm9 6 6 6-6 6',
  play: 'm7 4 13 8-13 8z',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14m-8 4v6m4-6v6',
  paste: 'M9 5H5v16h14V5h-4M9 3h6v5H9zm0 10h6m-6 4h6',
  upload: 'M12 17V4m-5 5 5-5 5 5M5 15v5h14v-5',
  download: 'M12 4v13m-5-5 5 5 5-5M5 19v2h14v-2',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  columns: 'M3 5h18v14H3zM9 5v14m6-14v14',
  close: 'm6 6 12 12M18 6 6 18',
  up: 'm6 15 6-6 6 6',
  down: 'm6 9 6 6 6-6',
};

export function icon(name: string): HTMLSpanElement {
  const span = element('span');
  span.dataset['icon'] = name;
  span.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', paths[name] ?? paths['grid']!);
  svg.append(path);
  span.append(svg);
  return span;
}

export function button(label: string, click: () => void, style = '', symbol?: string): HTMLButtonElement {
  const control = element('button', ['button', style].filter(Boolean).join(' '), ...(symbol ? [icon(symbol)] : []), label);
  control.type = 'button';
  control.addEventListener('click', click);
  return control;
}

export function iconButton(label: string, symbol: string, click: () => void): HTMLButtonElement {
  const control = button('', click, 'icon-only ghost', symbol);
  control.setAttribute('aria-label', label);
  control.title = label;
  return control;
}

let noticeTimer: number | undefined;
export function notify(message: string): void {
  const dialog = byId<HTMLDialogElement>('dialog');
  if (dialog.open) {
    const body = dialog.querySelector('.dialog-body');
    const alert = body?.querySelector('.dialog-alert') ?? element('p', 'error-box dialog-alert');
    alert.setAttribute('role', 'alert');
    alert.textContent = message;
    if (!alert.isConnected) body?.append(alert);
    return;
  }
  const notice = byId('notice');
  notice.textContent = message;
  notice.hidden = false;
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => { notice.hidden = true; }, 4500);
}

export function openDialog(title: string, content: HTMLElement, ...actions: HTMLElement[]): HTMLDialogElement {
  const dialog = byId<HTMLDialogElement>('dialog');
  const heading = element('h2', '', title);
  heading.id = 'dialog-title';
  dialog.replaceChildren(
    element('header', 'card-header dialog-header', heading, iconButton('Close dialog', 'close', () => dialog.close())),
    content,
    element('footer', 'card-footer dialog-footer', ...actions),
  );
  dialog.showModal();
  return dialog;
}

export function filePicker(label: string, accept: string, limit: number, select: (name: string, text: string) => void): HTMLElement {
  const picker = element('input');
  picker.type = 'file';
  picker.accept = accept;
  picker.hidden = true;
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    if (file.size > limit) { notify('This file exceeds the allowed input size.'); return; }
    void file.text().then(text => select(file.name, text)).catch((error: unknown) => {
      notify(error instanceof Error ? error.message : 'Could not read this file.');
    });
  });
  return element('span', 'inline', button(label, () => picker.click(), 'compact', 'upload'), picker);
}
