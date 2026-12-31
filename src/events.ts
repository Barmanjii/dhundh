import type { Fix } from "./walk";

/**
 * Everything that happens on a walk is stored as a list of events, in order. The
 * fog and the results are worked out from that list, so they can always be
 * rebuilt: after a reload, or with different rules on the same walk.
 */
export type WalkEvent =
  | { type: "start"; t: number; battery?: number; homeScreen: boolean }
  | ({ type: "fix" } & Fix)
  | { type: "hidden" | "visible" | "awake" | "sleepy"; t: number }
  | { type: "error"; t: number; message: string }
  | { type: "stop"; t: number; battery?: number };

const STORE = "events";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("dhundh", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      // Wait for the transaction, not the request: only then is the data on disk.
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export const saveEvent = (event: WalkEvent) => run("readwrite", (store) => store.add(event));
export const loadEvents = () => run<WalkEvent[]>("readonly", (store) => store.getAll());
export const deleteEvents = () => run("readwrite", (store) => store.clear());

/** Split the stored list into walks. A walk without a stop event is still going. */
export function splitWalks(events: WalkEvent[]): WalkEvent[][] {
  const walks: WalkEvent[][] = [];
  for (const event of events) {
    if (event.type === "start") walks.push([]);
    walks.at(-1)?.push(event);
  }
  return walks;
}
