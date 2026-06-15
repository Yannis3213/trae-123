// @refresh reload
import { Links, Meta, Outlet, Scripts, SolidStart } from "@solidjs/start";
import "./root.css";

export default function Root() {
  return (
    <SolidStart
      head={
        <>
          <Meta charset="utf-8" />
          <Meta name="viewport" content="width=device-width, initial-scale=1" />
          <Meta name="description" content="产业园物业-能耗账单校验系统" />
          <Links />
        </>
      }
    >
      <body>
        <Outlet />
        <Scripts />
      </body>
    </SolidStart>
  );
}
