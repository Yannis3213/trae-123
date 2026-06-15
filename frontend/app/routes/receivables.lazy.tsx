import { createLazyFileRoute, Outlet } from "@tanstack/react-router";

function ReceivablesLayout() {
  return <Outlet />;
}

export const Route = createLazyFileRoute('/receivables')({
  component: ReceivablesLayout,
})
