import { PageProps } from "$fresh/server.ts";
import AppLayout from "../../islands/AppLayout.tsx";
import ExceptionsIsland from "../../islands/ExceptionsIsland.tsx";

export default function ExceptionsPage(props: PageProps) {
  return (
    <AppLayout activeMenu="exceptions">
      <ExceptionsIsland />
    </AppLayout>
  );
}
