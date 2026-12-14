import type { Run } from './api.ts';
import { displayValue, exportData, fieldsOf, fieldValue, filterRows, projectRows } from './export.ts';
import type { Column, Format } from './export.ts';
import { isRecord } from './input.ts';
import type { RecordValue } from './input.ts';
import { button, byId, element, icon, iconButton, notify, openDialog } from './ui.ts';

interface ExportColumn extends Column { enabled: boolean }
const pageSize = 25;
const formats: [Format, string][] = [['json', 'JSON'], ['csv', 'CSV'], ['xlsx', 'Excel'], ['jsonl', 'JSONL'], ['tsv', 'TSV'], ['xml', 'XML']];

function treeValue(key: string, value: unknown): HTMLElement {
  if (!Array.isArray(value) && !isRecord(value)) return element('p', 'json-line', `${key}: `, element('span', 'json-value', displayValue(value)));
  const length = Array.isArray(value) ? value.length : Object.keys(value).length;
  const childList = element('div', 'json-children');
  const details = element('details', 'json-line', element('summary', '', `${key} · ${Array.isArray(value) ? `Array (${length})` : `Object (${length})`}`), childList);
  details.addEventListener('toggle', () => {
    if (!details.open || childList.childElementCount) return;
    const entries = Object.entries(value);
    let shown = 0;
    const more = button('Show more', () => show(), 'compact ghost');
    const show = () => {
      more.remove();
      childList.append(...entries.slice(shown, shown + 50).map(([property, entry]) => treeValue(property, entry)));
      shown += 50;
      if (shown < entries.length) childList.append(more);
    };
    show();
  });
  return details;
}

function stat(label: string, value: string, state = ''): HTMLElement {
  const detail = element('dd', '', value);
  if (state) detail.dataset['state'] = state;
  return element('div', 'stat', element('dt', '', label), detail);
}

export function renderResults(run: Run | undefined, running: boolean): void {
  const body = byId('results-body');
  const footer = byId('results-actions');
  const tableMode = byId<HTMLButtonElement>('table-mode');
  const jsonMode = byId<HTMLButtonElement>('result-json-mode');
  const state = running ? 'Running' : run?.status ?? 'Ready';
  const stats = element('dl', 'stats', stat('Total records', run?.count.toLocaleString() ?? '—'),
    stat('Execution time', run ? `${run.durationMs.toLocaleString()} ms` : '—'),
    stat('Status', state, state === 'Succeeded' ? 'success' : state === 'Failed' ? 'failed' : ''));
  stats.setAttribute('aria-live', 'polite');
  body.replaceChildren(stats);
  if (run?.sourceLabel) body.append(element('p', 'source-caption', `Source · ${run.sourceLabel}`));
  footer.replaceChildren();
  if (run?.displayOnly) footer.append(element('p', 'source-caption', 'Display only · Exports and run history are disabled for this source.'));
  tableMode.disabled = jsonMode.disabled = !run?.rows.length;
  tableMode.setAttribute('aria-pressed', 'true');
  jsonMode.setAttribute('aria-pressed', 'false');
  const logs = run?.logs.length ? element('details', 'log-view', element('summary', '', 'Run logs'),
    element('ul', '', ...run.logs.map(line => element('li', '', line)))) : undefined;
  if (run && run.status !== 'Succeeded') {
    const message = element('p', 'error-box', run.logs.find(line => /failed|stopped|unresolved/i.test(line)) ?? 'The run stopped before completing.');
    message.setAttribute('role', 'alert');
    body.append(message);
  }
  if (!run?.rows.length || running) {
    const title = running ? 'Running on the local backend' : run ? 'No records returned' : 'No results yet';
    const description = running ? 'The result will appear when execution finishes.' : run ?
      'Review the logs or adjust your input and run again.' : 'Run an Actor to review and export its results.';
    body.append(element('div', 'empty', icon('grid'), element('strong', '', title), element('p', '', description)));
    if (logs) body.append(logs);
    for (const [format, label] of run?.displayOnly ? [] : formats) {
      const control = button(label, () => {}, 'compact');
      control.disabled = true;
      control.dataset['format'] = format;
      footer.append(control);
    }
    return;
  }

  const all = run.rows;
  const selected = new Set<RecordValue>();
  const rowIndex = new Map(all.map((row, index) => [row, index + 1]));
  const tableFields = fieldsOf(all);
  const defaultColumns = () => tableFields.map(field => ({ ...field, enabled: true }));
  let columns: ExportColumn[] = defaultColumns();
  let flatten = false;
  let mode: 'table' | 'json' = 'table';
  let page = 0;
  let visible = all;
  let searchTimer: number | undefined;
  const filteredCount = element('span', 'muted small');
  const viewer = element('div');
  const search = element('input');
  search.type = 'search';
  search.placeholder = 'Search results…';
  search.setAttribute('aria-label', 'Search results');
  search.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => { visible = filterRows(all, search.value); page = 0; renderPage(); }, 95);
  });
  const resetFilter = () => {
    window.clearTimeout(searchTimer);
    visible = filterRows(all, search.value);
  };
  const toolbar = element('div', 'results-toolbar', element('div', 'searchbox', icon('search'), search), filteredCount);
  body.append(toolbar, viewer);
  if (logs) body.append(logs);

  const configSummary = element('span', 'muted small');
  const scope = element('select', 'control format-select');
  scope.setAttribute('aria-label', 'Export rows');
  scope.append(new Option('Filtered rows', 'filtered'), new Option('Selected rows', 'selected'), new Option('All rows', 'all'));
  const format = element('select', 'control format-select');
  format.setAttribute('aria-label', 'Export format');
  format.append(...formats.map(([key, label]) => new Option(label, key)));

  function makeSelectionBox(label: string, checked: boolean, change: (enabled: boolean) => void): HTMLInputElement {
    const input = element('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.setAttribute('aria-label', label);
    input.addEventListener('change', () => change(input.checked));
    return input;
  }

  function viewTable(rows: RecordValue[]): HTMLElement {
    const pageToggle = makeSelectionBox('Select all rows on this page', rows.every(row => selected.has(row)), enabled => {
      for (const row of rows) enabled ? selected.add(row) : selected.delete(row);
      renderPage();
      viewer.querySelector<HTMLInputElement>('thead input')?.focus();
    });
    pageToggle.indeterminate = rows.some(row => selected.has(row)) && !pageToggle.checked;
    const heads = tableFields.map(field => { const header = element('th', '', field.label); header.scope = 'col'; return header; });
    const header = element('thead', '', element('tr', '', ...(run?.displayOnly ? [] : [element('th', '', pageToggle)]), ...heads));
    const cells = rows.map(row => {
      const index = rowIndex.get(row)!;
      const select = makeSelectionBox(`Select row ${index}`, selected.has(row), checked => {
        if (checked) selected.add(row); else selected.delete(row);
        pageToggle.checked = rows.every(item => selected.has(item));
        pageToggle.indeterminate = !pageToggle.checked && rows.some(item => selected.has(item));
        updateMeta();
      });
      return element('tr', '', ...(run?.displayOnly ? [] : [element('td', '', select)]), ...tableFields.map(field => {
        const value = fieldValue(row, field.path);
        return element('td', '', isRecord(value) || Array.isArray(value) ? treeValue(field.label, value) : displayValue(value) || '—');
      }));
    });
    return element('div', 'table-scroll', element('table', '', header, element('tbody', '', ...cells)));
  }

  function updateMeta(): void {
    filteredCount.textContent = `${visible.length.toLocaleString()} of ${all.length.toLocaleString()} records${selected.size ? ` · ${selected.size.toLocaleString()} selected` : ''}`;
    configSummary.textContent = `${columns.filter(column => column.enabled).length} fields`;
  }

  function renderPage(): void {
    tableMode.setAttribute('aria-pressed', String(mode === 'table'));
    jsonMode.setAttribute('aria-pressed', String(mode === 'json'));
    updateMeta();
    if (!visible.length) { viewer.replaceChildren(element('div', 'empty', element('strong', '', 'No matching records'))); return; }
    const rows = visible.slice(page * pageSize, (page + 1) * pageSize);
    const pages = Math.ceil(visible.length / pageSize);
    const content = mode === 'table' ? viewTable(rows) : element('div', 'json-tree', ...rows.map(row => treeValue(`Record ${rowIndex.get(row)}`, row)));
    viewer.replaceChildren(content);
    if (pages > 1) {
      const previous = button('Previous', () => { page--; renderPage(); }, 'compact');
      const next = button('Next', () => { page++; renderPage(); }, 'compact');
      previous.disabled = page === 0;
      next.disabled = page + 1 >= pages;
      viewer.append(element('div', 'pagination', previous, `Page ${page + 1} of ${pages}`, next));
    }
  }

  tableMode.onclick = () => { mode = 'table'; renderPage(); };
  jsonMode.onclick = () => { mode = 'json'; renderPage(); };
  renderPage();
  if (run.displayOnly) return;

  function configureFields(): void {
    let draft = columns.map(column => ({ ...column }));
    let draftFlatten = flatten;
    const container = element('div', 'fields-list');
    const flattenControl = makeSelectionBox('Flatten objects into columns', flatten, checked => {
      draftFlatten = checked;
      draft = fieldsOf(all, checked).map(field => ({ ...field, enabled: true }));
      renderFields();
    });
    function renderFields(): void {
      container.replaceChildren(...draft.map((column, index) => {
        const include = makeSelectionBox(`Include ${column.path.join('.')}`, column.enabled, enabled => { column.enabled = enabled; });
        const name = element('input', 'control');
        name.value = column.label;
        name.setAttribute('aria-label', `Rename ${column.path.join('.')}`);
        name.addEventListener('input', () => { column.label = name.value; });
        const move = (down: boolean) => {
          const next = index + (down ? 1 : -1);
          [draft[index], draft[next]] = [draft[next]!, column];
          renderFields();
          container.children[next]?.querySelector<HTMLButtonElement>(down ? 'button:last-of-type' : 'button:first-of-type')?.focus();
        };
        const up = iconButton(`Move ${column.path.join('.')} up`, 'up', () => move(false));
        const down = iconButton(`Move ${column.path.join('.')} down`, 'down', () => move(true));
        up.disabled = index === 0;
        down.disabled = index + 1 === draft.length;
        return element('div', 'field-config', include, name, up, down, element('small', '', column.path.join('.')));
      }));
    }
    renderFields();
    const dialog = openDialog('Export fields', element('div', 'dialog-body',
      element('label', 'checkbox-row', flattenControl, 'Flatten objects into columns'), container),
    button('Reset fields', () => { draft = defaultColumns(); draftFlatten = flattenControl.checked = false; renderFields(); }),
    button('Apply fields', () => {
      try {
        const enabled = draft.filter(column => column.enabled);
        if (!enabled.length) throw new Error('Select at least one export field.');
        projectRows([], enabled);
        columns = draft;
        flatten = draftFlatten;
        updateMeta();
        dialog.close();
      } catch (error) { notify(error instanceof Error ? error.message : 'Could not update fields.'); }
    }, 'primary'));
  }

  function selection(): RecordValue[] {
    resetFilter();
    const rows = scope.value === 'selected' ? all.filter(row => selected.has(row)) : scope.value === 'all' ? all : visible;
    if (!rows.length) throw new Error('Choose rows to export.');
    return projectRows(rows, columns.filter(column => column.enabled));
  }

  function download(rows: RecordValue[], key: Format, sheets: string[] = []): void {
    const { body: data, mediaType } = exportData(rows, key, sheets, columns.filter(column => column.enabled).map(column => column.label.trim()));
    const url = URL.createObjectURL(new Blob([data], { type: mediaType }));
    const link = element('a');
    link.href = url;
    link.download = `${run!.actor}-results.${key}`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function exportSelection(): void {
    try {
      const rows = selection();
      const key = format.value as Format;
      if (key !== 'xlsx') { download(rows, key); return; }
      const nested = new Set<string>();
      for (const row of rows) for (const [name, value] of Object.entries(row)) {
        if (isRecord(value) || Array.isArray(value)) nested.add(name);
      }
      if (!nested.size) { download(rows, key); return; }
      const sheets: string[] = [];
      const checks = [...nested].map(name => element('label', 'checkbox-row', makeSelectionBox(name, false, checked => {
        if (checked) sheets.push(name); else sheets.splice(sheets.indexOf(name), 1);
      }), name));
      const dialog = openDialog('Excel worksheets', element('div', 'dialog-body',
        element('p', 'small muted', 'Move selected nested sections to their own worksheets. Each nested record includes its parent row number.'),
        element('div', 'fields-list', ...checks)), button('Download Excel', () => {
        try { download(rows, key, sheets); dialog.close(); }
        catch (error) { notify(error instanceof Error ? error.message : 'Could not create the workbook.'); }
      }, 'primary', 'download'));
    } catch (error) { notify(error instanceof Error ? error.message : 'Could not export these rows.'); }
  }

  const copy = button('Copy', () => {
    void (async () => {
      try {
        const rows = selection();
        const key = format.value as Format;
        const { body: data } = exportData(rows, key === 'xlsx' ? 'json' : key, [], columns.filter(column => column.enabled).map(column => column.label.trim()));
        if (typeof data !== 'string') throw new Error('Choose a text format to copy.');
        if (!navigator.clipboard) {
          const text = element('textarea', 'control editor');
          text.value = data;
          text.readOnly = true;
          text.setAttribute('aria-label', 'Export text');
          openDialog('Copy export', element('div', 'dialog-body', text));
          text.select();
          return;
        }
        await navigator.clipboard.writeText(data);
        notify('Copied export data.');
      } catch (error) { notify(error instanceof Error ? error.message : 'Could not copy these rows.'); }
    })();
  }, '', 'copy');
  footer.append(element('div', 'inline', button('Fields', configureFields, '', 'columns'), configSummary),
    element('div', 'inline', scope, format, copy, button('Export', exportSelection, 'primary', 'download')));
}
