const technicalFailure = /sqlite|opfs|wasm|worker|indexeddb|sql error|quota_exceeded|constraint failed|foreign key|no such table|unexpected result code/i;

export function userFacingFailure(failure: unknown, action: "open" | "save" | "export" | "inspect" | "restore"): string {
  const message = failure instanceof Error ? failure.message : String(failure);
  if (!technicalFailure.test(message)) return message;

  if (action === "open") return "Kuwi couldn't open your saved data. Your data remains on this device. Close other Kuwi tabs and try again.";
  if (action === "export") return "Kuwi couldn't export the backup. Check available device storage and try again.";
  if (action === "inspect") return "Kuwi couldn't check this file. Choose another Kuwi backup. Your saved data is unchanged.";
  if (action === "restore") return "Kuwi couldn't restore this backup. Your saved data is unchanged. Check available device storage and try again.";
  return "Kuwi couldn't save this change. Your values are still here. Check available device storage and try again.";
}
