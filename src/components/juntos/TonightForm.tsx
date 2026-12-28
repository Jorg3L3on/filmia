"use client";

import { PendingSubmit } from "@/components/PendingSubmit";
import { answerOr } from "@/lib/action-answer";
import { showToast } from "@/lib/toast";

/**
 * One button that saves on the list («Vamos con esta», «A la lista», «Ya no», «Cambiar»). FIL-141:
 * when the save does not arrive the page stays and a notice says so.
 */
export const TonightForm = ({
  action,
  idleLabel,
  pendingLabel,
  failed,
  main = false,
}: {
  action: () => Promise<void>;
  idleLabel: string;
  pendingLabel: string;
  /** Title of the notice when it could not be saved. */
  failed: string;
  main?: boolean;
}) => (
  <form
    action={() =>
      answerOr(action, (message) => {
        showToast({ title: failed, description: message, variant: "error" });
      })
    }
  >
    <PendingSubmit idleLabel={idleLabel} pendingLabel={pendingLabel} variant={main ? "primary" : "secondary"} className="px-4" />
  </form>
);
