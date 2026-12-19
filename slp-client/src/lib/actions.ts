// The server's recommendations/reminders carry an "action" key; this maps it to a page.
export const ACTION_ROUTE = {
  revise: "/revision",
  tasks: "/tasks",
  notes: "/notes",
  timer: "/timer",
  groups: "/groups",
} as const;

export type ActionKey = keyof typeof ACTION_ROUTE;

export const actionRoute = (action: string) => ACTION_ROUTE[action as ActionKey] ?? ACTION_ROUTE.notes;
