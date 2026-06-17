import { Router, Route, Navigate } from "@solidjs/router";
import { type Component } from "solid-js";
import Login from "./pages/Login";
import Home from "./pages/Home";

const RequireAuth: Component<{ children: any }> = (props) => {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("token") : null;
  if (!token) {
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
