import type { AgentStateSnapshot, PopupToBackgroundMessage } from '../shared/protocol.ts';
import { isRecord } from '../shared/protocol.ts';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing popup element #${id}`);
  return node as T;
}

const statusDot = el<HTMLSpanElement>('status-dot');
const statusHeading = el<HTMLParagraphElement>('status-heading');
const statusUrl = el<HTMLParagraphElement>('status-url');
const runActor = el<HTMLParagraphElement>('run-actor');
const runMessage = el<HTMLParagraphElement>('run-message');
const runBadge = el<HTMLSpanElement>('run-badge');
const permissionBox = el<HTMLDivElement>('permission-box');
const permissionNote = el<HTMLParagraphElement>('permission-note');
const grantPermissionBtn = el<HTMLButtonElement>('grant-permission-btn');
const errorBanner = el<HTMLDivElement>('error-banner');
const openStudioBtn = el<HTMLButtonElement>('open-studio-btn');
const settingsToggleBtn = el<HTMLButtonElement>('settings-toggle-btn');
const menuToggleBtn = el<HTMLButtonElement>('menu-toggle');
const settingsPanel = el<HTMLElement>('settings-panel');
const pairSection = el<HTMLDivElement>('pair-section');
const pairingCodeInput = el<HTMLInputElement>('pairing-code-input');
const pairBtn = el<HTMLButtonElement>('pair-btn');
const serviceUrlInput = el<HTMLInputElement>('service-url-input');
const studioUrlInput = el<HTMLInputElement>('studio-url-input');
const saveSettingsBtn = el<HTMLButtonElement>('save-settings-btn');
const disconnectBtn = el<HTMLButtonElement>('disconnect-btn');
const extensionMeta = el<HTMLParagraphElement>('extension-meta');

let latestState: AgentStateSnapshot | undefined;

function actorDisplayTitle(actorId: string): string {
  const withoutPrefix = actorId.replace(/^\d{2}-/u, '');
  return withoutPrefix
    .split('-')
    .map(part => (part ? part[0]!.toUpperCase() + part.slice(1) : part))
    .join(' ');
}

function showError(message?: string): void {
  if (!message) {
    errorBanner.hidden = true;
    errorBanner.textContent = '';
    return;
  }
  errorBanner.textContent = message;
  errorBanner.hidden = false;
}

async function sendToBackground(message: PopupToBackgroundMessage): Promise<AgentStateSnapshot> {
  const response = await chrome.runtime.sendMessage(message);
  if (!isRecord(response) || response['ok'] !== true || !isRecord(response['state'])) {
    const err = isRecord(response) && typeof response['error'] === 'string'
      ? response['error']
      : 'Background service worker did not respond.';
    throw new Error(err);
  }
  return response['state'] as unknown as AgentStateSnapshot;
}

function render(state: AgentStateSnapshot): void {
  latestState = state;
  statusUrl.textContent = state.studioUrl;
  if (document.activeElement !== serviceUrlInput) serviceUrlInput.value = state.serviceUrl;
  if (document.activeElement !== studioUrlInput) studioUrlInput.value = state.studioUrl;

  if (state.paired && state.connected) {
    statusDot.dataset['state'] = 'connected';
    statusHeading.textContent = 'Connected to Actor Studio';
  } else if (state.paired && !state.serviceReachable) {
    statusDot.dataset['state'] = 'error';
    statusHeading.textContent = 'Mode B Service Offline';
  } else if (state.paired) {
    statusDot.dataset['state'] = 'paired-idle';
    statusHeading.textContent = 'Paired (Connecting…)';
  } else {
    statusDot.dataset['state'] = 'disconnected';
    statusHeading.textContent = state.serviceReachable ? 'Not paired' : 'Service unreachable';
  }

  disconnectBtn.hidden = !state.paired;
  pairSection.hidden = state.paired;
  extensionMeta.textContent = state.paired ? `Paired · ${state.serviceUrl}` : `Not paired · ${state.serviceUrl}`;

  const job = state.currentJob;
  permissionBox.hidden = true;

  if (!state.paired) {
    runActor.textContent = 'Browser Agent';
    runMessage.textContent = 'Open Connection settings to pair with Actor Studio.';
    runBadge.textContent = 'Unpaired';
    runBadge.className = 'badge badge-neutral';
  } else if (!job) {
    runActor.textContent = 'Actor Studio';
    runMessage.textContent = 'Waiting for a run from Actor Studio.';
    runBadge.textContent = 'Ready';
    runBadge.className = 'badge badge-ready';
  } else {
    runActor.textContent = actorDisplayTitle(job.actorId);
    runMessage.textContent = job.statusMessage;
    if (job.state === 'AWAITING_SITE_PERMISSION' && job.requiredOrigin) {
      runBadge.textContent = 'Permission';
      runBadge.className = 'badge badge-warn';
      permissionBox.hidden = false;
      permissionNote.textContent = `Site permission required for ${job.requiredOrigin}`;
      grantPermissionBtn.dataset['jobId'] = job.id;
      grantPermissionBtn.dataset['origin'] = job.requiredOrigin;
    } else if (job.state === 'PAUSED') {
      runBadge.textContent = 'Paused';
      runBadge.className = 'badge badge-warn';
    } else if (job.state === 'RUNNING' || job.state === 'DISPATCHED' || job.state === 'QUEUED') {
      const pct = job.progress ? ` · ${job.progress.percent}%` : '';
      runBadge.textContent = job.state === 'RUNNING' ? `Running${pct}` : 'Queued';
      runBadge.className = 'badge badge-warn';
    } else if (job.state === 'FAILED' || job.state === 'CANCELLED') {
      runBadge.textContent = job.state === 'CANCELLED' ? 'Cancelled' : 'Failed';
      runBadge.className = 'badge badge-error';
    } else {
      runBadge.textContent = 'Completed';
      runBadge.className = 'badge badge-ready';
    }
  }

  showError(state.lastError);

  if (!state.paired && settingsPanel.hidden) {
    settingsPanel.hidden = false;
    settingsToggleBtn.setAttribute('aria-expanded', 'true');
  }
}

async function refresh(): Promise<void> {
  try {
    const state = await sendToBackground({ type: 'agent:get_state' });
    render(state);
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Unable to reach extension worker.');
  }
}

function toggleSettings(): void {
  const nextHidden = !settingsPanel.hidden;
  settingsPanel.hidden = nextHidden;
  settingsToggleBtn.setAttribute('aria-expanded', String(!nextHidden));
}

settingsToggleBtn.addEventListener('click', toggleSettings);
menuToggleBtn.addEventListener('click', toggleSettings);

openStudioBtn.addEventListener('click', () => {
  const studioUrl = latestState?.studioUrl ?? 'http://127.0.0.1:8787';
  void (async () => {
    const existing = await chrome.tabs.query({ url: [`${studioUrl}/*`] }).catch(() => []);
    const target = existing[0];
    if (target?.id !== undefined) {
      await chrome.tabs.update(target.id, { active: true });
    } else {
      await chrome.tabs.create({ url: studioUrl, active: true });
    }
    window.close();
  })();
});

pairBtn.addEventListener('click', () => {
  const code = pairingCodeInput.value.trim();
  if (!code) {
    showError('Enter the 6-character pairing code shown in Actor Studio.');
    return;
  }
  pairBtn.disabled = true;
  void (async () => {
    try {
      const state = await sendToBackground({
        type: 'agent:pair',
        code,
        serviceUrl: serviceUrlInput.value,
        studioUrl: studioUrlInput.value,
      });
      pairingCodeInput.value = '';
      settingsPanel.hidden = true;
      settingsToggleBtn.setAttribute('aria-expanded', 'false');
      render(state);
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Pairing failed.');
    } finally {
      pairBtn.disabled = false;
    }
  })();
});

saveSettingsBtn.addEventListener('click', () => {
  saveSettingsBtn.disabled = true;
  void (async () => {
    try {
      const state = await sendToBackground({
        type: 'agent:update_settings',
        serviceUrl: serviceUrlInput.value,
        studioUrl: studioUrlInput.value,
      });
      render(state);
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Invalid URL configuration.');
    } finally {
      saveSettingsBtn.disabled = false;
    }
  })();
});

disconnectBtn.addEventListener('click', () => {
  disconnectBtn.disabled = true;
  void (async () => {
    try {
      const state = await sendToBackground({ type: 'agent:disconnect' });
      render(state);
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Failed to revoke session.');
    } finally {
      disconnectBtn.disabled = false;
    }
  })();
});

grantPermissionBtn.addEventListener('click', () => {
  const jobId = grantPermissionBtn.dataset['jobId'];
  const origin = grantPermissionBtn.dataset['origin'];
  if (!jobId || !origin) return;
  grantPermissionBtn.disabled = true;
  // IMPORTANT: chrome.permissions.request MUST be invoked directly inside this UI user-gesture handler!
  void (async () => {
    try {
      const granted = await chrome.permissions.request({ origins: [origin] });
      const state = await sendToBackground({
        type: 'agent:permission_result',
        jobId,
        origin,
        granted,
      });
      render(state);
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Could not grant site permission.');
    } finally {
      grantPermissionBtn.disabled = false;
    }
  })();
});

void refresh();
window.setInterval(() => {
  void refresh();
}, 1500);
