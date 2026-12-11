export type PendingOperationKind = "account" | "expense";

export interface OperationIdStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function storageKey(ownerId: string, kind: PendingOperationKind): string {
  return `kuwi.pending-operation.${encodeURIComponent(ownerId)}.${kind}`;
}

export function getOrCreatePendingOperationId(
  storage: OperationIdStorage,
  ownerId: string,
  kind: PendingOperationKind,
  createId: () => string,
): string {
  const key = storageKey(ownerId, kind);
  const existing = storage.getItem(key);
  if (existing && existing.trim().length > 0 && existing.length <= 120) return existing;

  const operationId = createId();
  storage.setItem(key, operationId);
  return operationId;
}

export function clearPendingOperationId(
  storage: OperationIdStorage,
  ownerId: string,
  kind: PendingOperationKind,
  operationId: string,
): void {
  const key = storageKey(ownerId, kind);
  if (storage.getItem(key) === operationId) storage.removeItem(key);
}
