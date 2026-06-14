import { redirect } from "@remix-run/node";
import { MetaFunction } from "@remix-run/react";

export const loader = () => {
  return redirect("/visa");
};

export const meta: MetaFunction = () => {
  return [{ title: "旅行社-月底集中处理签证申请系统" }];
};
