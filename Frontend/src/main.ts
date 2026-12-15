import { api, cancelBrowserJob, executeBrowserRun, executeRuns, pauseBrowserJob, resumeBrowserJob } from './api.ts';
import type { ActorDetails, ActorSummary, Run } from './api.ts';
import { clearRuns, listRuns, readRun, saveRun } from './history.ts';
import { renderResults } from './results.ts';
import { button, byId, element, icon, notify, openDialog } from './ui.ts';
import { changeInputMode, createDraft, inputPanel, requestsFor } from './workspace.ts';
import type { Draft } from './workspace.ts';

const sidebar = byId('sidebar');
const menu = byId<HTMLButtonElement>('menu');
const library = byId<HTMLButtonElement>('library');
const history = byId<HTMLButtonElement>('history');
const historyView = byId('history-view');
const workspace = byId('workspace');
const search = byId<HTMLInputElement>('actor-search');
const actorList = byId('actor-list');
const connection = byId('connection');
const runControl = byId<HTMLButtonElement>('run');
const resetControl = byId<HTMLButtonElement>('reset');
const formMode = byId<HTMLButtonElement>('form-mode');
const jsonMode = byId<HTMLButtonElement>('json-mode');
const inputBody = byId('input-body');
const inputStatus = byId('input-status');
const actorStates = new Map<string, { actor: ActorDetails; draft: Draft; run?: Run }>();
let catalog: ActorSummary[] = [];
let selected = '';
let activeRun = '';
let historyGeneration = 0;

const categories = [
  { name: 'Profiles', symbol: 'users', match: /profile/ },
  { name: 'Companies', symbol: 'building', match: /compan/ },
  { name: 'Posts', symbol: 'post', match: /post/ },
  { name: 'Jobs', symbol: 'jobs', match: /job/ },
  { name: 'Engagement', symbol: 'engagement', match: /reaction|comment|engagement|reshare/ },
];

function categoryFor(actor: ActorSummary) {
  if (categories[4]!.match.test(actor.id)) return categories[4]!;
  if (categories[2]!.match.test(actor.id)) return categories[2]!;
  return categories.find(category => category.match.test(actor.id)) ?? categories[0]!;
}

function title(actor: ActorSummary): string { return actor.title.replace(/^Scoped /, ''); }

function menuState(open: boolean): void {
  sidebar.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}

function panelMode(useHistory: boolean): void {
  workspace.hidden = useHistory;
  historyView.hidden = !useHistory;
  library.classList.toggle('active', !useHistory);
  history.classList.toggle('active', useHistory);
  (useHistory ? library : history).removeAttribute('aria-current');
  (useHistory ? history : library).setAttribute('aria-current', 'page');
  menuState(false);
}

function renderLibrary(): void {
  const query = search.value.trim().toLowerCase();
  const displayed = catalog.filter(actor => `${actor.title} ${categoryFor(actor).name} ${actor.id}`.toLowerCase().includes(query));
  const groups = categories.flatMap(category => {
    const actors = displayed.filter(actor => categoryFor(actor) === category);
    if (!actors.length) return [];
    return [element('p', 'actor-group', category.name), ...actors.map(actor => {
      const glyph = icon(category.symbol);
      glyph.classList.add('category');
      glyph.dataset['category'] = category.name;
      const current = selected === actor.id && !workspace.hidden;
      const control = element('button', `actor-button${current ? ' active' : ''}`, glyph, title(actor));
      control.type = 'button';
      control.dataset['actor'] = actor.id;
      if (current) control.setAttribute('aria-current', 'page');
      control.addEventListener('click', () => {
        void selectActor(actor.id).catch(error => notify(String(error)));
      });
      return control;
    })];
  });
  actorList.replaceChildren(...groups);
  if (!groups.length && catalog.length) actorList.append(element('p', 'muted small', 'No matching actors.'));
}

function setStatus(message: string, error = false): void {
  inputStatus.textContent = message;
  inputStatus.classList.toggle('input-error', error);
}

function steps(step: string): void {
  const names = ['configure', 'run', 'export'];
  for (const [index, name] of names.entries()) {
    const control = byId(`step-${name}`);
    control.classList.toggle('current', name === step);
    control.classList.toggle('done', index < names.indexOf(step));
    if (name === step) control.setAttribute('aria-current', 'step'); else control.removeAttribute('aria-current');
  }
}

function drawDraft(): void {
  const state = actorStates.get(selected);
  if (!state) return;
  const { draft, actor } = state;
  inputBody.replaceChildren(inputPanel(actor, draft, () => {
    setStatus('');
  }));
  formMode.setAttribute('aria-pressed', String(draft.mode === 'form'));
  jsonMode.setAttribute('aria-pressed', String(draft.mode === 'json'));
}

function syncWorkspace(): void {
  const state = actorStates.get(selected);
  const busy = Boolean(activeRun);
  runControl.disabled = busy || !state;
  resetControl.disabled = !state;
  formMode.disabled = jsonMode.disabled = !state;
  runControl.replaceChildren(icon('play'), activeRun && activeRun === selected ? 'Running…' : 'Run Actor');
  if (state) {
    steps(activeRun === selected || state.run?.displayOnly ? 'run' : state.run?.rows.length ? 'export' : 'configure');
    renderResults(activeRun === selected ? undefined : state.run, activeRun === selected);
  }
}

async function selectActor(id: string, archivedRun?: Run): Promise<void> {
  const actor = catalog.find(value => value.id === id);
  if (!actor) { notify('This Actor is unavailable in the current catalog.'); return; }
  const fromHistory = workspace.hidden;
  const sidebarFocused = document.activeElement?.classList.contains('actor-button');
  panelMode(false);
  selected = id;
  renderLibrary();
  if (sidebarFocused) {
    const current = actorList.querySelector<HTMLButtonElement>('[aria-current="page"]');
    (current?.getClientRects().length ? current : byId('main')).focus({ preventScroll: true });
  }
  setStatus('');
  byId('actor-title').textContent = title(actor);
  byId('breadcrumb').textContent = title(actor);
  byId('actor-description').textContent = actor.description;
  const glyph = byId('workspace-icon');
  glyph.replaceChildren(icon(categoryFor(actor).symbol));
  glyph.dataset['category'] = categoryFor(actor).name;
  if (fromHistory) byId('main').focus();
  let state = actorStates.get(id);
  if (!state) {
    inputBody.replaceChildren(element('p', 'muted small', 'Loading input schema…'));
    renderResults(undefined, false);
    syncWorkspace();
    try {
      const detail = await api<ActorDetails>(`/api/actors/${encodeURIComponent(id)}`);
      state = actorStates.get(id) ?? { actor: detail, draft: createDraft(detail) };
      actorStates.set(id, state);
    } catch (error) {
      if (selected === id && !workspace.hidden) {
        inputBody.replaceChildren(element('p', 'error-box', 'Could not load the input schema.'), button('Retry', () => { void selectActor(id); }));
        setStatus(error instanceof Error ? error.message : String(error), true);
      }
      return;
    }
  }
  if (archivedRun) state.run = archivedRun;
  if (selected !== id || workspace.hidden) return;
  drawDraft();
  syncWorkspace();
  if (archivedRun) byId('results-heading').scrollIntoView({ block: 'nearest' });
}

async function startRun(): Promise<void> {
  const state = actorStates.get(selected);
  if (!state || activeRun) return;
  let plan: ReturnType<typeof requestsFor>;
  try { plan = requestsFor(state.actor, state.draft); }
  catch (error) { setStatus(error instanceof Error ? error.message : 'Check your input.', true); return; }
  const { requests, selectorOrder } = plan;
  activeRun = state.actor.id;
  delete state.run;
  if (state.draft.acquisitionMode === 'browser_extension') {
    setStatus(requests.length > 1
      ? `Running ${requests.length} requests via Browser Extension...`
      : 'Sending job to Browser Acquisition Service (Mode B)...');
    syncWorkspace();
    const timer = performance.now();
    const start = new Date();
    const allRows: Record<string, unknown>[] = [];
    const allLogs: string[] = [];
    let totalEffectiveCount = 0;
    let succeededRuns = 0;
    let partialRuns = 0;
    let failedRuns = 0;
    let firstFatalError: Error | undefined;
    let resolvedSourceLabel: string | undefined;
    let isDisplayOnly = false;

    try {
      for (const [index, singleInput] of requests.entries()) {
        const prefix = requests.length > 1 ? `[Request ${index + 1}/${requests.length}] ` : '';
        try {
          const singleRes = await executeBrowserRun(state.actor, singleInput, {
            executionMode: state.draft.browserExecutionMode,
            maxConcurrency: state.draft.browserMaxConcurrency,
            ...(state.draft.browserTargetUrl.trim() ? { targetUrl: state.draft.browserTargetUrl.trim() } : {}),
            ...(state.draft.browserRequiredOrigin.trim() ? { requiredOrigin: state.draft.browserRequiredOrigin.trim() } : {}),
            timeoutMs: 180_000,
            onProgress: job => {
              if (selected === state.actor.id && !workspace.hidden) {
                const pct = job.progress ? ` (${job.progress.percent}%)` : '';
                inputStatus.classList.toggle('input-error', false);
                const controls: HTMLElement[] = [];
                if (job.state === 'RUNNING' || job.state === 'DISPATCHED') {
                  controls.push(button('Pause', () => { void pauseBrowserJob(job.id); }, 'compact secondary'));
                } else if (job.state === 'PAUSED') {
                  controls.push(button('Resume', () => { void resumeBrowserJob(job.id); }, 'compact primary'));
                }
                if (['QUEUED', 'DISPATCHED', 'AWAITING_SITE_PERMISSION', 'RUNNING', 'PAUSED'].includes(job.state)) {
                  controls.push(button('Cancel', () => { void cancelBrowserJob(job.id); }, 'compact ghost'));
                }
                inputStatus.replaceChildren(
                  element('span', '', `${prefix}${job.state}${pct} · ${job.statusMessage} `),
                  ...controls,
                );
              }
            },
          });
          if (singleRes.sourceLabel) resolvedSourceLabel = singleRes.sourceLabel;
          if (singleRes.displayOnly) isDisplayOnly = true;
          for (const line of singleRes.logs) allLogs.push(`${prefix}${line}`);
          for (const row of singleRes.rows) allRows.push(row);
          totalEffectiveCount += singleRes.count;
          if (singleRes.status === 'Succeeded') succeededRuns++;
          else if (singleRes.status === 'Partial') partialRuns++;
          else failedRuns++;
        } catch (err) {
          failedRuns++;
          const msg = err instanceof Error ? err.message : 'Browser execution failed.';
          allLogs.push(`${prefix}failed · ${msg}`);
          if (!firstFatalError) firstFatalError = err instanceof Error ? err : new Error(msg);
        }
      }

      const rejectedWithoutResults = allRows.length === 0 ? firstFatalError : undefined;
      const combinedStatus: Run['status'] = failedRuns === requests.length
        ? 'Failed'
        : partialRuns > 0 || (failedRuns > 0 && (succeededRuns > 0 || partialRuns > 0))
          ? 'Partial'
          : 'Succeeded';
      state.run = {
        id: `${start.getTime()}-${crypto.getRandomValues(new Uint32Array(2)).join('-')}`,
        date: start.toISOString(),
        actor: state.actor.id,
        title: title(state.actor),
        count: totalEffectiveCount,
        durationMs: Math.round(performance.now() - timer),
        status: combinedStatus,
        rows: allRows,
        logs: allLogs,
        ...(resolvedSourceLabel ? { sourceLabel: resolvedSourceLabel } : {}),
        ...(isDisplayOnly ? { displayOnly: true } : {}),
      };
      if (!state.run.displayOnly && !rejectedWithoutResults) {
        try { await saveRun(state.run); }
        catch { notify('The run finished. Browser storage could not save its history.'); }
      }
      if (selected === state.actor.id && !workspace.hidden) {
        setStatus(rejectedWithoutResults?.message ?? '', rejectedWithoutResults !== undefined);
      }
      if (!historyView.hidden) await drawHistory();
    } catch (error) {
      if (selected === state.actor.id && !workspace.hidden) setStatus(error instanceof Error ? error.message : 'Browser execution failed.', true);
    } finally {
      activeRun = '';
      if (!workspace.hidden) syncWorkspace();
      window.dispatchEvent(new CustomEvent('browser-status-refresh'));
    }
    return;
  }
  setStatus(requests.length > 1 ? `Running ${requests.length} local requests sequentially…` : 'Sending input to the local backend…');
  syncWorkspace();
  try {
    const result = await executeRuns(state.actor, requests, selectorOrder);
    state.run = { ...result, title: title(state.actor) };
    if (!state.run.displayOnly) {
      try { await saveRun(state.run); }
      catch { notify('The run finished. Browser storage could not save its history.'); }
    }
    if (selected === state.actor.id && !workspace.hidden) setStatus('');
    if (!historyView.hidden) await drawHistory();
  } catch (error) {
    if (selected === state.actor.id && !workspace.hidden) setStatus(error instanceof Error ? error.message : 'Execution failed.', true);
  } finally {
    activeRun = '';
    if (!workspace.hidden) syncWorkspace();
  }
}

async function drawHistory(): Promise<void> {
  const generation = ++historyGeneration;
  const heading = element('h1', '', 'Run History');
  heading.id = 'history-title';
  const content = element('div', 'card-body history-list', element('p', 'muted small', 'Loading local runs…'));
  const clear = button('Clear history', () => {
    const dialog = openDialog('Clear run history?', element('div', 'dialog-body', element('p', 'muted', 'This deletes the stored run results and logs from this browser.')),
      button('Cancel', () => dialog.close()), button('Clear history', () => {
        void clearRuns().then(() => { dialog.close(); return drawHistory(); }).catch(() => notify('Could not clear local run history.'));
      }, 'primary'));
  }, '', 'trash');
  clear.disabled = true;
  historyView.replaceChildren(element('div', 'workspace-heading', icon('history'), element('div', '', heading,
    element('p', 'muted', 'Recent results and logs saved in this browser.'))),
  element('section', 'card', element('header', 'card-header', element('h2', '', 'Recent runs'), clear), content));
  try {
    const runs = await listRuns();
    if (generation !== historyGeneration) return;
    clear.disabled = !runs.length;
    content.replaceChildren(...runs.map(run => {
      const details = `${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(run.date))} · ${run.status} · ${run.count} records · ${run.durationMs} ms`;
      return element('div', 'history-row', element('div', '', element('strong', '', run.title), element('small', '', details)),
        button('Open results', () => {
          void readRun(run.id).then(result => result ? selectActor(run.actor, result) : notify('This run is no longer in local history.'))
            .catch(() => notify('Could not open the saved run.'));
        }, 'compact'));
    }));
    if (!runs.length) content.append(element('div', 'empty', icon('history'), element('strong', '', 'No saved runs yet')));
  } catch { content.replaceChildren(element('p', 'error-box', 'Local history is unavailable in this browser.')); }
}

function setMode(mode: Draft['mode']): void {
  const state = actorStates.get(selected);
  if (!state) return;
  try { changeInputMode(state.draft, mode, state.actor.inputSchema); drawDraft(); setStatus(''); }
  catch (error) { setStatus(error instanceof Error ? error.message : 'Could not change input mode.', true); }
}

for (const placeholder of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  const glyph = icon(placeholder.dataset['icon'] ?? 'grid');
  placeholder.replaceChildren(...glyph.childNodes);
}
menu.addEventListener('click', () => menuState(menu.getAttribute('aria-expanded') !== 'true'));
search.addEventListener('input', renderLibrary);
library.addEventListener('click', () => { if (selected) void selectActor(selected); else panelMode(false); });
history.addEventListener('click', () => { panelMode(true); renderLibrary(); byId('main').focus(); void drawHistory(); });
runControl.addEventListener('click', () => { void startRun(); });
resetControl.addEventListener('click', () => {
  const state = actorStates.get(selected);
  if (state) { state.draft = createDraft(state.actor); drawDraft(); setStatus('Input reset.'); }
});
formMode.addEventListener('click', () => setMode('form'));
jsonMode.addEventListener('click', () => setMode('json'));
inputBody.addEventListener('acquisition-mode-change', () => {
  drawDraft();
  setStatus('');
});

async function initialize(): Promise<void> {
  connection.replaceChildren(element('i'), ' Connecting');
  connection.dataset['state'] = 'loading';
  renderResults(undefined, false);
  try {
    const [, data] = await Promise.all([api('/health'), api<{ actors: ActorSummary[] }>('/api/actors')]);
    catalog = data.actors;
    if (!catalog.length) throw new Error('The local backend returned an empty Actor library.');
    byId('actor-count').textContent = catalog.length.toString();
    connection.replaceChildren(element('i'), ' Backend connected');
    connection.dataset['state'] = 'ready';
    const initial = catalog.find(actor => actor.id.endsWith('-profile-batch')) ?? catalog[0]!;
    if (historyView.hidden) await selectActor(initial.id);
    else renderLibrary();
  } catch (error) {
    connection.replaceChildren(element('i'), ' Backend unavailable');
    connection.dataset['state'] = 'failed';
    byId('actor-title').textContent = 'Actor library unavailable';
    byId('actor-description').textContent = 'Check the local server and try connecting again.';
    inputBody.replaceChildren(element('p', 'error-box', error instanceof Error ? error.message : 'Could not load the Actor library.'),
      button('Retry connection', () => { void initialize(); }, 'secondary'));
    syncWorkspace();
  }
}

void initialize();
