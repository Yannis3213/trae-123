import { Handlers } from "$fresh/server.ts";

export const handler: Handlers = {
  GET(_req, _ctx) {
    const headers = new Headers();
    headers.append("Set-Cookie", "token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT");
    headers.append("Set-Cookie", "currentUser=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT");
    headers.set("Location", "/login");
    return new Response("", { status: 303, headers });
  },
};

export default function LogoutPage() {
  return (
    <html>
      <head>
        <meta http-equiv="refresh" content="0;url=/login" />
        <script>
          localStorage.removeItem("token");
          localStorage.removeItem("currentUser");
          window.location.href = "/login";
        </script>
      </head>
      <body></body>
    </html>
  );
}
