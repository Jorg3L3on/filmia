/**
 * FIL-141 · the browser keeps a visited page for 30 s (`staleTimes.dynamic`), so after voting the room
 * would open with the old counts. The deck notes that something changed and the next screen of the
 * room asks for itself again as it opens. Only in this tab, only until someone reads it.
 */
let changed = false;

export const markRoomChanged = () => {
  changed = true;
};

export const takeRoomChanged = () => {
  const was = changed;
  changed = false;
  return was;
};
