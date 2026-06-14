import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { clearSessionAndRedirect } from "~/services/auth.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  return redirect("/");
};

export const action = async ({ request }: ActionFunctionArgs) => {
  return clearSessionAndRedirect(request, "/_login");
};
