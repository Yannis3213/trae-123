import { Router, Route, Navigate } from "@solidjs/router";
import { createSignal, onMount, type Component } from "solid-js";
import Login from "./pages/Login";
import Home from "./pages/Home";

const RequireAuth: Component<{ children: any }> = (props) => {
  const [authed, setAuthed] = createSignal<boolean | null>(null);

  onMount(() => {
    const token = localStorage.getItem("token");
    setAuthed(!!token);
  });

  if (authed() === null) {
    return <div style={{ padding: "40px", textAlign: "center", color: "#666" }}>检查登录状态...</div>;
  }
  if (!authed()) {
    return <Navigate href="/login" />;
  }
  return props.children;
};

const ProtectedHome: Component = () => (
  <RequireAuth>
    <Home />
  </RequireAuth>
);

const RedirectRoot: Component = () => <Navigate href="/" />;

export default function App() {
  return (
    <Router>
      <Route path="/login" component={Login} />
      <Route path="/" component={ProtectedHome} />
      <Route path="*" component={RedirectRoot} />
    </Router>
  );
}
