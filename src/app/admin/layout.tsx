import "@/components/admin/admin.css";
import type { ReactNode } from "react";

/** The styles of Admin; each page checks on its own that you may enter. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
