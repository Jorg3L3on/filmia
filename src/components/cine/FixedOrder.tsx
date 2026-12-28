"use client";

import { Fragment, type ReactNode } from "react";
import { useVisita } from "@/components/cine/useVisita";
import { keepOrder } from "@/lib/cine-core";

/**
 * What you save goes first on your next visit, not now (FIL-151): saving refreshes the page's data,
 * and a poster that jumps to the front leaves another one under the finger. Give it a `key` when
 * the user asks for another order.
 */
export const FixedOrder = ({ name, items }: { name: string; items: { id: string; node: ReactNode }[] }) => {
  const arrived = useVisita(`orden:${name}`, items.map((item) => item.id));
  return keepOrder(arrived, items).map((item) => <Fragment key={item.id}>{item.node}</Fragment>);
};
