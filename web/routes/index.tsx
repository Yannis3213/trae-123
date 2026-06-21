import { PageProps } from "$fresh/server.ts";
import Dashboard from "../islands/Dashboard.tsx";

export default function HomePage(props: PageProps) {
  const token = props.headers?.get("cookie")?.includes("token=");
  return <Dashboard />;
}
