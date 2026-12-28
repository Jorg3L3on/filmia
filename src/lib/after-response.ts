import { AsyncLocalStorage } from "node:async_hooks";
import { after } from "next/server";

type Task = () => Promise<void>;

/** What waits for the running task to end; null once it has ended. */
type TaskScope = { atEnd: Set<Task> | null };

// On globalThis because the server bundles this module more than once (instrumentation, routes).
const taskScope = ((globalThis as { __filmiaTaskScope?: AsyncLocalStorage<TaskScope> }).__filmiaTaskScope ??=
  new AsyncLocalStorage<TaskScope>());

const runTask = async (task: Task) => {
  const scope: TaskScope = { atEnd: new Set() };
  try {
    await taskScope.run(scope, task);
  } finally {
    const last = [...(scope.atEnd ?? [])];
    scope.atEnd = null;
    await Promise.all(last.map((run) => run()));
  }
};

export const scheduleAfterResponse = (task: Task) => {
  try {
    after(() => runTask(task));
  } catch {
    void runTask(task);
  }
};

/**
 * For a task many calls ask for (the API counter). Next starts a task scheduled from inside
 * another one at once, so a pool rebuilt after the response would run it hundreds of times:
 * there it waits for the running task to end and runs once.
 */
export const scheduleOnceAfterResponse = (task: Task) => {
  const atEnd = taskScope.getStore()?.atEnd;
  if (atEnd) {
    atEnd.add(task);
  } else {
    scheduleAfterResponse(task);
  }
};
