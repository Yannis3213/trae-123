import { cssBundleHref } from "@remix-run/css-bundle";
import type { LinksFunction, LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import {
  Links,
  LiveReload,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLoaderData,
  useLocation,
  useNavigate,
} from "@remix-run/react";
import { useEffect, useState, createContext, useContext, useCallback } from "react";
import Navbar from "~/components/Navbar";
import { getToken, getUser, setToken as authSetToken, setUser as authSetUser, removeToken } from "~/utils/auth";
import type { User, Role } from "~/utils/types";
import styles from "./tailwind.css";

export const links: LinksFunction = () => [
  { rel: "stylesheet", href: styles },
  ...(cssBundleHref ? [{ rel: "stylesheet", href: cssBundleHref }] : []),
];

export const meta: MetaFunction = () => {
  return [
    { title: "畜牧免疫管理系统" },
    { name: "description", content: "畜牧养殖场免疫记录管理系统" },
  ];
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const token = getToken();
  const user = getUser();

  if (!token && pathname !== "/_login") {
    return redirect("/_login");
  }

  if (token && pathname === "/_login") {
    return redirect("/");
  }

  return json({ user, token });
};

type AppContextType = {
  user: User | null;
  currentRole: Role;
  setCurrentRole: (role: Role) => void;
  refreshKey: number;
  triggerRefresh: () => void;
  login: (token: string, user: User) => void;
  logout: () => void;
};

const AppContext = createContext<AppContextType | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}

export default function App() {
  const { user, token } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const location = useLocation();
  const [currentRole, setCurrentRole] = useState<Role>(user?.role || "breeder");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (user && user.role) {
      setCurrentRole(user.role);
    }
  }, [user]);

  useEffect(() => {
    const path = location.pathname;
    if (!token && path !== "/_login") {
      navigate("/_login");
    } else if (token && path === "/_login") {
      navigate("/");
    }
  }, [token, navigate, location.pathname]);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const login = useCallback(
    (token: string, user: User) => {
      authSetToken(token);
      authSetUser(user);
      setCurrentRole(user.role);
      navigate("/");
    },
    [navigate]
  );

  const logout = useCallback(() => {
    removeToken();
    navigate("/_login");
  }, [navigate]);

  const isLoginPage = !token;

  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        <AppContext.Provider
          value={{ user, currentRole, setCurrentRole, refreshKey, triggerRefresh, login, logout }}
        >
          <div className="min-h-screen">
            {!isLoginPage && <Navbar />}
            <main className={!isLoginPage ? "pt-16" : ""}>
              <Outlet />
            </main>
          </div>
        </AppContext.Provider>
        <ScrollRestoration />
        <Scripts />
        <LiveReload />
      </body>
    </html>
  );
}
