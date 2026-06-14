import { PageProps } from "$fresh/server.ts";

export default function HomeRedirect(props: PageProps) {
  const url = props.url;
  return (
    <html>
      <head>
      <meta http-equiv="refresh" content="0; url=/revisions" />
      </head>
      <body>
        <p>正在跳转至<a href="/revisions">知识修订单列表</a>...</p>
      </body>
    </html>
  );
}
