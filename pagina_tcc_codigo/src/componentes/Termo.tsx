import type { ReactNode } from "react";

/** Nomes próprios e siglas que o tradutor automático do navegador não deve mexer. */
export function Termo({ children }: { children: ReactNode }) {
  return <span translate="no">{children}</span>;
}
