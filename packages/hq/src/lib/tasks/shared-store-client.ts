// Stub: Task shared store client (original module removed)

import type { SharedTaskRecord } from "./shared-store";

export class TaskStoreRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TaskStoreRequestError";
  }
}

/** No-op — task store is disabled. */
export async function listSharedTaskRecords(): Promise<SharedTaskRecord[]> {
  return [];
}

/** No-op — task store is disabled. */
export async function upsertSharedTaskRecord(
  _record: Partial<SharedTaskRecord>
): Promise<SharedTaskRecord> {
  return { id: "", title: "", status: "todo", assignee: undefined, createdAt: "", updatedAt: "", ..._record } as SharedTaskRecord;
}

/** No-op — task store is disabled. */
export async function archiveSharedTaskRecord(_id: string): Promise<SharedTaskRecord> {
  return { id: _id, title: "", status: "done", createdAt: "", updatedAt: "" };
}
