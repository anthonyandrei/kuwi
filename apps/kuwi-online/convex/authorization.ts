export type AuthReader = {
  getUserIdentity(): Promise<{ subject: string } | null>;
};

export async function requireLedgerOwner(auth: AuthReader): Promise<string> {
  const identity = await auth.getUserIdentity();
  if (!identity?.subject) throw new Error("Sign in to access your ledger.");
  return identity.subject;
}

export function assertLedgerOwner(recordOwnerId: string, currentOwnerId: string): void {
  if (recordOwnerId !== currentOwnerId) {
    throw new Error("Record does not belong to this ledger.");
  }
}
