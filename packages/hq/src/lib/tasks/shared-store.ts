// Stub: Task shared store (original module removed)

export type SharedTaskRecord = {
  id: string;
  title: string;
  status: "todo" | "in_progress" | "done" | "blocked" | "review";
  assignee?: string;
  createdAt: string;
  updatedAt: string;
};
