import type { ActorDetails } from './api.ts';
import { dynamicArrayInput } from './dynamic-array.ts';
import { defaults, formFields, maxInputBytes, maxScalarRuns, parseObject, planRuns, validateFields, valueErrors } from './input.ts';
import type { Field, RecordValue, Schema } from './input.ts';
import { maxProfileBatchInputBytes, profileBatchActor, splitProfileBatch } from './profile-batch.ts';
import type { RequestPlan } from './profile-batch.ts';
import { button, element, filePicker, icon, openDialog } from './ui.ts';

export interface Draft {
  mode: 'form' | 'json';
  values: RecordValue;
  json: string;
  sourceMode: 'linkedin' | 'sourceData' | 'sourceHtml' | 'sourceProvider' | 'wikidata';
  sourceJson: string;
  sourceHtml: string;
  batch?: { field: string; values: string[] };
}

export function createDraft(actor: ActorDetails): Draft {
  return { mode: 'form', values: defaults(actor.inputSchema), json: '', sourceMode: 'linkedin', sourceJson: '', sourceHtml: '' };
}

function typedInput(draft: Draft): RecordValue {
  const payload = Object.fromEntries(Object.entries(draft.values).map(([name, value]) => [name,
    Array.isArray(value) ? value.map(entry => String(entry).trim()).filter(Boolean) : value,
  ]).filter(([, value]) => value !== '' && (!Array.isArray(value) || value.length)));
  if (draft.sourceMode === 'sourceData' && draft.sourceJson.trim()) payload['sourceData'] = parseObject(draft.sourceJson, 'Source JSON');
  if (draft.sourceMode === 'sourceHtml' && draft.sourceHtml.trim()) payload['sourceHtml'] = draft.sourceHtml;
  if (draft.sourceMode === 'sourceProvider') payload['sourceProvider'] = 'nyc_open_data';
  if (draft.sourceMode === 'wikidata') payload['sourceProvider'] = 'wikidata_company';
  return payload;
}

function requestLimit(actor: ActorDetails): number {
  return actor.id === profileBatchActor ? maxProfileBatchInputBytes : maxInputBytes;
}

export function requestsFor(actor: ActorDetails, draft: Draft): RequestPlan {
  const input = draft.mode === 'json' ? parseObject(draft.json) : typedInput(draft);
  const selectorOnly = draft.mode === 'json' || draft.sourceMode === 'linkedin';
  const requests = planRuns(actor.inputSchema, input, draft.mode === 'form' ? draft.batch : undefined, requestLimit(actor), selectorOnly);
  return actor.id === profileBatchActor && Object.hasOwn(input, 'sourceData') ? splitProfileBatch(requests[0]!) : { requests };
}

export function changeInputMode(draft: Draft, mode: Draft['mode'], schema: Schema): void {
  if (draft.mode === mode) return;
  if (mode === 'json') {
    if (draft.batch) throw new Error('Turn off separate runs to switch to a single JSON request.');
    draft.json = JSON.stringify(typedInput(draft), null, 2);
  } else {
    const input = parseObject(draft.json);
    validateFields(schema, input, false);
    const { sourceData, sourceHtml, sourceProvider, ...values } = input;
    if ([sourceData, sourceHtml, sourceProvider].filter(value => value !== undefined).length > 1) {
      throw new Error('Choose a single data source before switching to Form.');
    }
    if (sourceHtml !== undefined && typeof sourceHtml !== 'string') throw new Error('Authorized profile HTML must be text.');
    draft.values = values;
    draft.sourceMode = sourceProvider === 'nyc_open_data' ? 'sourceProvider' : sourceProvider === 'wikidata_company' ? 'wikidata' : sourceHtml !== undefined ? 'sourceHtml'
      : sourceData !== undefined ? 'sourceData' : 'linkedin';
    draft.sourceJson = sourceData === undefined ? '' : JSON.stringify(sourceData, null, 2);
    draft.sourceHtml = sourceHtml ?? '';
  }
  draft.mode = mode;
}

function fieldLabel(field: Field): HTMLLabelElement {
  const label = element('label', 'field-label', field.label);
  label.htmlFor = field.name;
  if (field.required) label.append(element('span', 'required', '*'));
  return label;
}

function scalarInput(field: Field, draft: Draft, changed: () => void): HTMLElement {
  const property = field.schema;
  const initial = draft.values[field.name];
  const label = fieldLabel(field);
  const help = element('small', 'field-help', property.description ?? '');
  help.id = `help-${field.name}`;
  const error = element('span', 'field-help input-error');
  error.id = `validation-${field.name}`;
  error.hidden = true;
  const control = property.enum ? element('select') : element('input');
  control.id = field.name;
  control.setAttribute('aria-describedby', `${help.id} ${error.id}`);
  if (field.required) control.setAttribute('aria-required', 'true');
  if (control instanceof HTMLSelectElement) {
    if (!property.enum!.includes('')) control.append(new Option('Select an option', ''));
    for (const [index, value] of property.enum!.entries()) control.append(new Option(property.enumTitles?.[index] || value || 'Any', value));
  } else if (property.type === 'boolean') {
    control.type = 'checkbox';
    control.checked = initial === true;
    control.addEventListener('change', () => { draft.values[field.name] = control.checked; changed(); });
    return element('div', 'field full', element('div', 'checkbox-row', control, label), help);
  } else if (property.type === 'integer') {
    control.type = 'number';
    control.step = '1';
    if (property.minimum !== undefined) control.min = String(property.minimum);
    if (property.maximum !== undefined) control.max = String(property.maximum);
  } else {
    control.type = 'text';
    control.autocomplete = 'off';
    control.spellcheck = false;
    control.placeholder = field.identifier ? `Enter ${field.identifier} URL or ID` : `Enter ${field.label.toLowerCase()}`;
  }
  control.value = initial === null || initial === undefined ? '' : String(initial);
  const check = () => {
    const scalarError = valueErrors(field, [control.value])[0]?.message;
    const message = scalarError ?? (control.validity.valid ? '' : 'Enter a value within the supported range.');
    error.textContent = message;
    error.hidden = !message;
    control.setAttribute('aria-invalid', String(Boolean(message)));
  };
  control.addEventListener('input', () => {
    draft.values[field.name] = property.type === 'integer' && control.value ? Number(control.value) : control.value;
    check();
    changed();
  });
  check();
  return element('div', field.identifier ? 'field full' : 'field', label, control, help, error);
}

function sourcePanel(actor: ActorDetails, draft: Draft, changed: () => void): HTMLElement {
  const htmlSupported = actor.sourceModes.includes('authorized_profile_html');
  const nycSupported = actor.sourceModes.includes('nyc_open_data');
  const field = actor.inputSchema.properties?.[draft.sourceMode];
  const heading = element('h3', '', 'Data source');
  const modeLabel = element('label', 'field-label', 'Source format');
  const mode = element('select', 'control');
  mode.id = 'source-mode';
  modeLabel.htmlFor = mode.id;
  const publisherFeed = actor.sourceModes.includes('independent_publisher_feed');
  const portfolio = actor.sourceModes.includes('owner_portfolio_profile');
  const wikidata = actor.sourceModes.includes('wikidata_company');
  const wikidataDefault = wikidata && !publisherFeed;
  const automaticCompanies = publisherFeed && wikidata;
  mode.append(new Option(automaticCompanies ? 'Automatic company sources' : publisherFeed ? 'Independent publisher feed'
    : portfolio ? 'Owner-published profiles' : wikidataDefault ? 'Wikidata company enrichment' : 'LinkedIn', 'linkedin'),
    new Option('Authorized source JSON (offline)', 'sourceData'));
  if (wikidata && (publisherFeed || draft.sourceMode === 'wikidata')) {
    mode.append(new Option(wikidataDefault ? 'Wikidata company enrichment (explicit)' : 'Wikidata company enrichment', 'wikidata'));
  }
  if (htmlSupported) mode.append(new Option('Authorized profile HTML (offline)', 'sourceHtml'));
  if (nycSupported) mode.append(new Option('NYC Open Data (experimental)', 'sourceProvider'));
  mode.value = draft.sourceMode;
  const selector = element('div', 'field', modeLabel, mode);
  const panel = element('section', 'separated source-panel');
  mode.addEventListener('change', () => {
    draft.sourceMode = mode.value as Draft['sourceMode'];
    const next = sourcePanel(actor, draft, changed);
    panel.replaceWith(next);
    next.querySelector('select')?.focus();
    changed();
  });
  if (draft.sourceMode === 'wikidata' || (wikidataDefault && draft.sourceMode === 'linkedin')) {
    panel.append(heading, selector, element('p', 'source-caption', actor.id === '04-company-search'
      ? 'Search up to 50 Wikidata company candidates with LinkedIn mappings. LinkedIn location and industry ID filters are unavailable.'
      : 'Match up to 50 LinkedIn company URLs, slugs, or organization IDs with verified Wikidata records.'));
    return panel;
  }
  if (draft.sourceMode === 'linkedin') {
    panel.append(heading, selector);
    if (portfolio) {
      panel.append(element('p', 'source-caption inline', icon('shield'), 'Shows available fields from GitHub profiles or linked portfolios with owner consent. Display only.'));
      return panel;
    }
    if (automaticCompanies) {
      panel.append(element('p', 'source-caption inline', icon('shield'), 'Uses the approved publisher feed for mapped companies and Wikidata for other supported identifiers.'));
      return panel;
    }
    if (actor.liveAcquisition === 'BLOCKED') {
      const missing = actor.unconfiguredSources ?? [];
      const detail = missing.includes('wikidata_company')
        ? 'Wikidata company enrichment needs a backend operator contact.'
        : missing.includes('independent_publisher_feed') ? 'The independent publisher adapter needs an approved feed for this Actor.'
        : 'LinkedIn lookup is blocked until a permitted source is connected.';
      panel.append(element('p', 'source-caption inline', icon('shield'), detail));
    }
    if (actor.liveAcquisition === 'CONFIGURED_UNVERIFIED') panel.append(element('p', 'source-caption inline', icon('shield'), publisherFeed
      ? 'Uses the configured publisher’s records for LinkedIn identifiers.' : 'Managed Page posts · Display only'));
    return panel;
  }
  if (draft.sourceMode === 'sourceProvider') {
    panel.append(heading, selector, element('p', 'source-caption',
      'Fetch up to 10 external City of New York postings by numeric NYC Job ID. LinkedIn lookup is unavailable.'));
    return panel;
  }
  const sourceText = element('textarea', 'editor control');
  sourceText.id = 'source-text';
  sourceText.spellcheck = false;
  const label = element('label', 'field-label', draft.sourceMode === 'sourceData' ? 'Source JSON' : 'Source HTML');
  label.htmlFor = sourceText.id;
  const value = draft.sourceMode === 'sourceData' ? draft.sourceJson : draft.sourceHtml;
  sourceText.value = value;
  sourceText.placeholder = draft.sourceMode === 'sourceData' ? `Paste authorized JSON${Object.keys(field?.properties ?? {}).length ? ` with ${Object.keys(field?.properties ?? {}).join(', ')}` : ''}…` : 'Paste the authorized HTML document…';
  const status = element('span', 'source-caption', value.trim() ? 'Source supplied' : 'Source required');
  sourceText.addEventListener('input', () => {
    if (draft.sourceMode === 'sourceData') draft.sourceJson = sourceText.value;
    else draft.sourceHtml = sourceText.value;
    status.textContent = sourceText.value.trim() ? 'Source supplied' : 'Source required';
    changed();
  });
  const picker = filePicker('Upload source', draft.sourceMode === 'sourceData' ? '.json,application/json' : '.html,.htm,text/html',
    draft.sourceMode === 'sourceData' ? requestLimit(actor) : 1024 * 1024, (_name, text) => {
      if (draft.sourceMode === 'sourceData') parseObject(text, 'Source JSON');
      sourceText.value = text;
      sourceText.dispatchEvent(new Event('input'));
    });
  const sourceContent = element('div', 'field', label, sourceText, element('p', 'source-caption', field?.description ?? ''));
  panel.append(element('div', 'source-heading', heading, element('div', 'inline', status, picker)), selector, sourceContent);
  return panel;
}

export function inputPanel(actor: ActorDetails, draft: Draft, changed: () => void): HTMLElement {
  if (draft.mode === 'json') {
    const editor = element('textarea', 'editor control');
    editor.rows = 12;
    editor.id = 'request-json';
    editor.value = draft.json;
    editor.spellcheck = false;
    editor.addEventListener('input', () => { draft.json = editor.value; changed(); });
    const label = element('label', 'field-label', 'Request JSON');
    label.htmlFor = editor.id;
    return element('div', 'field', label, editor, filePicker('Import request JSON', '.json', requestLimit(actor), (_name, text) => {
      parseObject(text);
      editor.value = text;
      editor.dispatchEvent(new Event('input'));
    }), element('p', 'field-help', actor.sourceModes.includes('nyc_open_data')
      ? 'Use sourceProvider "nyc_open_data" for the experimental NYC lookup. Keep IDs in quotes.'
      : 'Send the Actor’s LinkedIn inputs. Include authorized sourceData or supported sourceHtml for offline processing. Keep long identifiers in quotes.'),
    ...(actor.liveAcquisition === 'BLOCKED' ? [element('p', 'source-caption inline', icon('shield'), 'LinkedIn lookup is blocked until a permitted source is connected.')] : []));
  }
  const main = element('div', 'field-grid');
  const advanced = element('div', 'field-grid');
  for (const field of formFields(actor.inputSchema).filter(item => !item.source)) {
    const parent = field.required || field.identifier || /^(firstname|lastname|keyword|keywords|location)$/.test(field.name) ? main : advanced;
    if (field.schema.type === 'array') {
      const current = draft.values[field.name];
      parent.append(dynamicArrayInput(field, Array.isArray(current) ? current.map(String) : [], values => {
        draft.values[field.name] = values;
        changed();
      }));
    } else if (field.identifier && field.schema.type === 'string') {
      const toggle = element('input');
      toggle.type = 'checkbox';
      toggle.checked = draft.batch?.field === field.name;
      const container = element('div', 'field full');
      const buildInput = () => {
        if (!toggle.checked) return scalarInput(field, draft, changed);
        return dynamicArrayInput({ ...field, label: `${field.identifier === 'profile' ? 'Profile' : 'Company'} identifiers`, schema: { ...field.schema, type: 'array', maxItems: maxScalarRuns } },
          draft.batch?.values ?? [], values => { draft.batch = { field: field.name, values }; changed(); });
      };
      const holder = element('div', 'field', buildInput());
      toggle.addEventListener('change', () => {
        if (toggle.checked) draft.batch = { field: field.name, values: [String(draft.values[field.name] ?? '')] };
        else delete draft.batch;
        holder.replaceChildren(buildInput());
        changed();
      });
      container.append(holder, element('label', 'checkbox-row', toggle, 'Run multiple identifiers separately'));
      parent.append(container);
    } else if (field.schema.type === 'object') {
      parent.append(element('p', 'field-help full', `${field.label} is available in JSON mode.`));
    } else parent.append(scalarInput(field, draft, changed));
  }
  const options = element('details', 'options', element('summary', '', 'Advanced options'), advanced);
  return element('div', '', main, sourcePanel(actor, draft, changed), ...(advanced.childElementCount ? [options] : []),
    button('Preview input', () => {
      const preview = element('pre', 'json-tree');
      try {
        const requests = draft.batch ? requestsFor(actor, draft).requests : typedInput(draft);
        preview.textContent = JSON.stringify(requests, null, 2);
      } catch (error) {
        preview.textContent = error instanceof Error ? error.message : 'The input cannot be previewed.';
      }
      openDialog('Input preview', element('div', 'dialog-body', preview));
    }, 'compact ghost', 'post'));
}
