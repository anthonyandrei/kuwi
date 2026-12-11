const technicalFailure = /sqlite|opfs|wasm|worker|indexeddb|sql error|quota_exceeded|constraint failed|foreign key|no such table|unexpected result code/i;

export function userFacingFailure(failure: unknown, action: "open" | "save" | "export" | "inspect" | "restore"): string {
  const message = failure instanceof Error ? failure.message : String(failure);
  if (/Saving requires a secure browser with OPFS and Web Locks/i.test(message))
    return "This browser context cannot open Kuwi's saved data. Open Kuwi in Safari or the installed Home Screen app. Each container has its own ledger, which stays with its original container.";
  if (/Database busy/i.test(message))
    return "Kuwi is open in another tab. Close the tab that owns your data, then choose Retry.";
  if (/Database worker failed|local storage timed out/i.test(message))
    return "Kuwi could not reopen your saved data. Your ledger is unchanged. Choose Retry to try again.";
  if (!technicalFailure.test(message)) return message;

  if (action === "open") return "Kuwi couldn't open your saved data. Your data remains on this device. Close other Kuwi tabs and try again.";
  if (action === "export") return "Kuwi couldn't export the backup. Check available device storage and try again.";
  if (action === "inspect") return "Kuwi couldn't check this file. Choose another Kuwi backup. Your saved data is unchanged.";
  if (action === "restore") return "Kuwi couldn't restore this backup. Your saved data is unchanged. Check available device storage and try again.";
  return "Kuwi couldn't save this change. Your values are still here. Check available device storage and try again.";
}
