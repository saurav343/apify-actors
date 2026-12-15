export interface TabPoolStats {
  maxConcurrency: number;
  workerTabsCreated: number;
  workerTabsReused: number;
  activeTabsClosed: number;
}

function matchesExpectedUrl(actualUrl: string | undefined, expectedUrl: string): boolean {
  if (!actualUrl) return false;
  try {
    const a = new URL(actualUrl);
    const e = new URL(expectedUrl);
    if (a.origin !== e.origin) return false;
    return decodeURIComponent(a.pathname).toLowerCase() === decodeURIComponent(e.pathname).toLowerCase() && a.search === e.search;
  } catch {
    return actualUrl === expectedUrl;
  }
}

/**
 * Reusable Chrome worker tab pool for Bulk Execution Scheduling.
 * Maintains up to `maxConcurrency` live worker tabs across a multi-target batch
 * and cleans up all created tabs when finished or aborted.
 */
export class BrowserTabPool {
  readonly maxConcurrency: number;
  private readonly idleTabIds: number[] = [];
  private readonly trackedTabIds = new Set<number>();
  private workerTabsCreated = 0;
  private workerTabsReused = 0;
  private activeTabsClosed = 0;

  constructor(maxConcurrency = 1) {
    this.maxConcurrency = Math.min(4, Math.max(1, Math.trunc(maxConcurrency)));
  }

  async acquireTab(targetUrl: string): Promise<{ tabId: number; reused: boolean }> {
    while (this.idleTabIds.length > 0) {
      const candidateId = this.idleTabIds.shift()!;
      const existing = await chrome.tabs.get(candidateId).catch(() => undefined);
      if (!existing?.id) {
        this.trackedTabIds.delete(candidateId);
        continue;
      }
      // Clear any previous extractor marker so waitForNavigationComplete never sees stale DOM on same-URL runs.
      await chrome.scripting.executeScript({
        target: { tabId: existing.id },
        func: () => {
          delete (window as unknown as { __actorStudioNavReady?: boolean }).__actorStudioNavReady;
        },
      }).catch(() => undefined);
      await chrome.tabs.update(existing.id, { url: targetUrl, active: false });
      this.workerTabsReused++;
      return { tabId: existing.id, reused: true };
    }

    const created = await chrome.tabs.create({ url: targetUrl, active: false });
    if (created.id === undefined) {
      throw new Error('Browser did not return a tab ID for worker pool.');
    }
    this.trackedTabIds.add(created.id);
    this.workerTabsCreated++;
    return { tabId: created.id, reused: false };
  }

  async waitForNavigationComplete(tabId: number, expectedUrl: string, reused: boolean, timeoutMs = 15_000): Promise<void> {
    const start = Date.now();
    // Yield briefly after chrome.tabs.update() so Chrome transitions status/URL before initial inspection.
    if (reused) await new Promise(resolve => setTimeout(resolve, 20));
    while (Date.now() - start < timeoutMs) {
      const tab = await chrome.tabs.get(tabId).catch(() => undefined);
      if (!tab) {
        throw new Error('Worker browser tab was closed before extraction.');
      }
      if (tab.status === 'complete' && matchesExpectedUrl(tab.url, expectedUrl)) {
        return;
      }
      // Fallback for redirects on external public pages (e.g. Wikidata canonical title casing)
      if (tab.status === 'complete' && tab.url && tab.url.startsWith('https://')) {
        try {
          if (new URL(tab.url).origin === new URL(expectedUrl).origin) return;
        } catch {
          // keep polling
        }
      }
      await new Promise(resolve => setTimeout(resolve, 60));
    }
    throw new Error(`Timed out waiting for worker tab ${tabId} to load "${expectedUrl}".`);
  }

  releaseTab(tabId: number): void {
    if (this.trackedTabIds.has(tabId) && !this.idleTabIds.includes(tabId)) {
      this.idleTabIds.push(tabId);
    }
  }

  async discardTab(tabId: number): Promise<void> {
    this.trackedTabIds.delete(tabId);
    const idx = this.idleTabIds.indexOf(tabId);
    if (idx !== -1) this.idleTabIds.splice(idx, 1);
    const removed = await chrome.tabs.remove(tabId).then(() => true).catch(() => false);
    if (removed) this.activeTabsClosed++;
  }

  async cleanupAll(): Promise<void> {
    const ids = [...this.trackedTabIds];
    this.trackedTabIds.clear();
    this.idleTabIds.length = 0;
    await Promise.all(
      ids.map(async id => {
        const removed = await chrome.tabs.remove(id).then(() => true).catch(() => false);
        if (removed) this.activeTabsClosed++;
      }),
    );
  }

  stats(): TabPoolStats {
    return {
      maxConcurrency: this.maxConcurrency,
      workerTabsCreated: this.workerTabsCreated,
      workerTabsReused: this.workerTabsReused,
      activeTabsClosed: this.activeTabsClosed,
    };
  }
}
