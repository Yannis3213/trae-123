import { component$, Slot, useVisibleTask$ } from "@builder.io/qwik";
import { useNavigate, useLocation } from "@builder.io/qwik-city";
import { isAuthenticated } from "~/lib/auth";

export default component$(() => {
  const nav = useNavigate();
  const loc = useLocation();

  useVisibleTask$(() => {
    const isLoginPage = loc.url.pathname === "/";
    if (!isLoginPage && !isAuthenticated()) {
      nav("/");
    }
    if (isLoginPage && isAuthenticated()) {
      nav("/dashboard");
    }
  });

  return <Slot />;
});
