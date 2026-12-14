import { inputCount, readValues, uniqueValues, valueErrors } from './input.ts';
import type { Field } from './input.ts';
import { button, element, filePicker, iconButton, notify, openDialog } from './ui.ts';

export function dynamicArrayInput(field: Field, current: string[], onChange: (values: string[]) => void): HTMLElement {
  const maximum = field.schema.maxItems ?? 1000;
  const commaSeparated = field.schema['x-allowCommaSeparatedIdentifiers'];
  const values = current.length ? [...current] : [''];
  const noun = field.identifier ? 'identifier' : field.name.includes('keyword') ? 'keyword' :
    field.name.includes('location') ? 'location' : 'value';
  const label = field.identifier ? 'URL or ID' : noun;
  const wrapper = element('fieldset', 'array-field full');
  const legend = element('legend', 'array-legend', field.label);
  const count = element('span', 'array-count');
  const list = element('div', 'array-items');
  const hint = element('p', 'array-support');
  hint.setAttribute('aria-live', 'polite');
  const add = button(`Add ${field.identifier ? 'URL' : noun}`, () => {
    values.push('');
    render();
    list.querySelector<HTMLElement>('.array-row:last-child :is(input,select)')?.focus();
  }, 'compact secondary', 'plus');
  const dedupe = button('Remove duplicates', () => { values.splice(0, values.length, ...uniqueValues(values)); render(); dedupe.focus(); }, 'compact ghost');
  const clear = button('Clear all', () => { values.splice(0, values.length, ''); render(); list.querySelector<HTMLElement>(':is(input,select)')?.focus(); }, 'compact ghost');

  function append(incoming: string[]): boolean {
    if (!incoming.length) { notify('Enter at least one value.'); return false; }
    const next = [...values.filter(value => value.trim()), ...incoming];
    if (inputCount(field, next) > maximum) { notify(`This field accepts at most ${maximum} values.`); return false; }
    values.splice(0, values.length, ...next);
    render();
    return true;
  }

  const bulk = button('Bulk add', () => {
    const editor = element('textarea', 'editor control');
    editor.setAttribute('aria-label', 'Paste values');
    editor.placeholder = 'Paste one value per line\nOr paste a JSON array of strings';
    const content = element('div', 'dialog-body', editor,
      element('p', 'muted small', 'TXT uses one value per line. CSV uses the first column. JSON uses an array of strings.'),
      filePicker('Import file', '.txt,.csv,.json', 2 * 1024 * 1024, (name, text) => {
        const type = name.split('.').at(-1)?.toLowerCase();
        if (!type || !['txt', 'csv', 'json'].includes(type)) throw new Error('Choose a TXT, CSV or JSON file.');
        if (append(readValues(text, type))) dialog.close();
      }));
    const dialog = openDialog(`Bulk add ${noun}s`, content, button('Add values', () => {
      try { if (append(readValues(editor.value, 'paste'))) dialog.close(); }
      catch (error) { notify(error instanceof Error ? error.message : 'Could not parse the pasted values.'); }
    }, 'primary', 'plus'));
    editor.focus();
  }, 'compact', 'paste');

  function update(): void {
    const errors = new Map(valueErrors(field, values).map(item => [item.index, item.message]));
    const entered = values.filter(value => value.trim()).length;
    const duplicates = entered - uniqueValues(values).length;
    count.textContent = `${inputCount(field, values.filter((_value, index) => !errors.has(index)))} valid · ${maximum} max`;
    add.disabled = values.length >= maximum || inputCount(field, values) >= maximum;
    clear.disabled = entered === 0;
    dedupe.disabled = duplicates === 0;
    hint.textContent = duplicates ? `${duplicates} duplicate ${duplicates === 1 ? 'entry' : 'entries'}` : '';
    for (const [index, row] of [...list.children].entries()) {
      const error = errors.get(index);
      row.querySelector(':is(input,select)')?.setAttribute('aria-invalid', String(Boolean(error)));
      const message = row.querySelector<HTMLElement>('.input-error')!;
      message.textContent = error ?? '';
      message.hidden = !error;
    }
    onChange([...values]);
  }

  function render(): void {
    if (!values.length) values.push('');
    list.replaceChildren(...values.map((value, index) => {
      const choices = field.schema.items?.enum;
      const control = choices ? element('select', 'control') : element('input', 'control');
      const fieldName = `${field.name}-${index + 1}`;
      const message = element('span', 'input-error');
      message.id = `${fieldName}-error`;
      control.id = fieldName;
      control.setAttribute('aria-label', `${field.label} ${index + 1}`);
      control.setAttribute('aria-describedby', message.id);
      if (control instanceof HTMLSelectElement) {
        control.append(new Option('Select an option', ''), ...choices!.map(entry => new Option(entry, entry)));
      } else {
        control.type = 'text';
        control.autocomplete = 'off';
        control.placeholder = field.identifier ? `${field.identifier[0]!.toUpperCase() + field.identifier.slice(1)} ${label}` : `Enter ${label}`;
        control.spellcheck = false;
      }
      control.value = value;
      control.addEventListener('input', () => { values[index] = control.value; update(); });
      return element('div', 'array-row', element('span', 'entry-index', index + 1), control,
        iconButton(`Remove ${noun} ${index + 1}`, 'trash', () => {
          values.splice(index, 1);
          render();
          const next = list.children[Math.min(index, list.children.length - 1)];
          next?.querySelector<HTMLElement>(':is(input,select)')?.focus();
        }), message);
    }));
    update();
  }
  wrapper.append(legend, count, element('p', 'field-help', field.schema.description ?? ''), list,
    element('div', 'inline array-actions', add, bulk, dedupe, clear), hint);
  if (commaSeparated) list.before(element('p', 'field-help', 'Separate multiple identifiers in one row with commas.'));
  render();
  return wrapper;
}
