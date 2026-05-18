import { Outlet } from "react-router-dom";

import { AppShell } from "./AppShell.jsx";

/** Wraps standalone workspace routes that live outside Patient/Doctor dashboards. */
export function AppShellLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
