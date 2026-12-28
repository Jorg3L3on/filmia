/**
 * The tear-off stub is on every full card that is not watched yet:
 * the same card is the deck of a list and of Quiero ver.
 */
export const deckShowsStub = (compact: boolean, watched: boolean | undefined) =>
  !compact && !watched;
