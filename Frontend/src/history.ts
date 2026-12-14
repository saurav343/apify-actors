import type { Run, RunSummary } from './api.ts';

let connection: Promise<IDBDatabase> | undefined;
const retention = 20;

function database(): Promise<IDBDatabase> {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('actor-studio', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('runs', { keyPath: 'id' });
      request.result.createObjectStore('history', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Run history could not open.'));
  });
  return connection;
}

function done(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveRun(run: Run): Promise<void> {
  const transaction = (await database()).transaction(['runs', 'history'], 'readwrite');
  const runs = transaction.objectStore('runs');
  const summaries = transaction.objectStore('history');
  const completed = done(transaction);
  const { rows: _rows, logs: _logs, ...summary } = run;
  runs.put(run);
  summaries.put(summary);
  const keys = summaries.getAllKeys();
  keys.onsuccess = () => {
    for (const key of keys.result.slice(0, Math.max(0, keys.result.length - retention))) {
      runs.delete(key);
      summaries.delete(key);
    }
  };
  await completed;
}

export async function listRuns(): Promise<RunSummary[]> {
  const store = (await database()).transaction('history').objectStore('history');
  return ((await result(store.getAll())) as RunSummary[]).reverse();
}

export async function readRun(id: string): Promise<Run | undefined> {
  const store = (await database()).transaction('runs').objectStore('runs');
  return await result(store.get(id)) as Run | undefined;
}

export async function clearRuns(): Promise<void> {
  const transaction = (await database()).transaction(['runs', 'history'], 'readwrite');
  const completed = done(transaction);
  transaction.objectStore('runs').clear();
  transaction.objectStore('history').clear();
  await completed;
}
