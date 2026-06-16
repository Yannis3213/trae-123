import { Handlers, PageProps } from "$fresh/server.ts";
import LoginForm from "../islands/LoginForm.tsx";

export const handler: Handlers = {
  GET(req, ctx) {
    return ctx.render({});
  },
};

export default function Login() {
  return <LoginForm />;
}
