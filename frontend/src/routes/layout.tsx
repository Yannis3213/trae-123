import { type RequestHandler } from "@builder.io/qwik-city";

export const onGet: RequestHandler = async ({ cacheControl }) => {
  cacheControl({
    staleWhileRevalidate: 60 * 60 * 24 * 7,
    maxAge: 5,
  });
};

export const onRequest: RequestHandler = async (event) => {
  const session = event.cookie.get("travel_session")?.value;
  if (session) {
    try {
      event.sharedMap.set("session", JSON.parse(decodeURIComponent(atob(session))));
    } catch {}
  }
};
