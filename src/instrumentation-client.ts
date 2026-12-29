import { listenForBack } from "@/lib/back-visit";
import { overlayHistory } from "@/lib/overlay-history";
import { listenForSwaps } from "@/lib/page-swap";
import { ignoreBenignViewTransitionRejections } from "@/lib/view-transition-noise";

// Runs before hydration, so this listener is first in line (FIL-I44-3).
ignoreBenignViewTransitionRejections(window);

// Also first in line, before Next's router: Back over an open sheet closes it (FIL-139).
overlayHistory();

// Right after it (closing a sheet is not a back) and still before Next, which draws the page at once (FIL-162).
listenForBack(window);

// Before Next too: a redirect is one step for the browser, and the saved trail counts it as one (FIL-163).
listenForSwaps(window);
