/**
 * Offline library: lesson HTML saved in IndexedDB when a learner opens a lesson, so it can be read
 * without a network. The saved HTML comes from this site's own rendered article, and it is only
 * ever shown back on this origin.
 */
export type OfflineLesson = { id: string; title: string; moduleTitle: string; href: string; html: string; savedAt: string };

const DB_NAME = 'eu-offline';
const STORE = 'lessons';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const saveLesson = (lesson: OfflineLesson) => run('readwrite', (s) => s.put(lesson)).then(() => undefined);
export const listLessons = () =>
  run<OfflineLesson[]>('readonly', (s) => s.getAll() as IDBRequest<OfflineLesson[]>).then((all) =>
    all.sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
  );
export const getLesson = (id: string) => run<OfflineLesson | undefined>('readonly', (s) => s.get(id) as IDBRequest<OfflineLesson | undefined>);
export const removeLesson = (id: string) => run('readwrite', (s) => s.delete(id)).then(() => undefined);
