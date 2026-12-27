"use client";

import { useTransition, type ReactNode } from "react";

/** Cierra la sesión y recarga `href` (recarga completa: en el subdominio admin aplica el rewrite). */
export default function LogoutButton({
  action,
  href,
  className,
  children,
}: {
  action: () => Promise<void>;
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <button type="button" disabled={pending} className={className}
      onClick={() => startTransition(async () => {
        await action();
        window.location.assign(href);
      })}>
      {children}
    </button>
  );
}
