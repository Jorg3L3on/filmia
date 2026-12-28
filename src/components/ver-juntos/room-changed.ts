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

/**
 * FIL-141 · an answer reached a card that is no longer in play. The deck that replaces it says so above
 * its buttons (a toast would cover them), once.
 */
let cardsChanged = false;

export const noteCardsChanged = (value: boolean) => {
  cardsChanged = value;
};

export const cardsJustChanged = () => cardsChanged;
