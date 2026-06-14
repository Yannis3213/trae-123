import { json } from "@remix-run/node";
import { Outlet, useLoaderData } from "@remix-run/react";
import { useState } from "react";
import type { User } from "~/lib/types";
import Layout from "~/components/Layout";

const BACKEND_URL = "http://localhost:18010";

export async function loader() {
  try {
    const res = await fetch(`${BACKEND_URL}/api/users`);
    const users: User[] = await res.json();
    return json({ users });
  } catch {
    return json({ users: [] });
  }
}

export default function VisaLayout() {
  const { users } = useLoaderData<typeof loader>();
  const defaultUser = users.find((u) => u.role === "scheduler") ?? users[0] ?? null;
  const [currentUser, setCurrentUser] = useState<User | null>(defaultUser);

  const handleRoleChange = (userId: number) => {
    const user = users.find((u) => u.id === userId) ?? null;
    setCurrentUser(user);
  };

  return (
    <Layout currentUser={currentUser} onRoleChange={handleRoleChange} users={users}>
      <Outlet context={{ currentUser }} />
    </Layout>
  );
}
