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
import { setLocalAuth, clearLocalAuth } from "~/utils/auth";
import { getSessionData } from "~/services/auth.server";
import type { User, Role } from "~/utils/types";
import styles from "./tailwind.css";

export const links: LinksFunction = () => [
  { rel: "stylesheet", href: styles },
  ...(cssBundleHref ? [{ rel: "stylesheet", href: cssBundleHref }] : []),
];

export const meta: MetaFunction = () => {
  return [
    { title: "畜牧免疫管理系统" },
    { name: "description", content: "畜牧养殖场免疫记录闭环管理系统" },
  ];
};

type LoaderData = {
  user: User | null;
  token: string | null;
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  const pathname = url.pathname;

  const sessionData = await getSessionData(request);

  if (!sessionData && pathname !== "/_login") {
    return redirect("/_login");
  }

  if (sessionData && pathname === "/_login") {
    return redirect("/");
  }

  const data: LoaderData = {
    user: sessionData ? sessionData.user : null,
    token: sessionData ? sessionData.token : null,
  };

  return json(data);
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
  const loaderData = useLoaderData<LoaderData | undefined>();
  const loaderUser = (loaderData?.user as User) || null;
  const loaderToken = loaderData?.token || null;

  const navigate = useNavigate();
  const location = useLocation();

  const [user, setUser] = useState<User | null>(loaderUser);
  const [token, setTokenState] = useState<string | null>(loaderToken);
  const [currentRole, setCurrentRole] = useState<Role>(
    (loaderUser?.role as Role) || "breeder"
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
    if (typeof window !== "undefined") {
      const fromLoader = loaderUser;
      if (!fromLoader) {
        const savedUser = localStorage.getItem("user");
        const savedToken = localStorage.getItem("token");
        if (savedToken && savedUser) {
          try {
            const parsedUser = JSON.parse(savedUser) as User;
            setUser(parsedUser);
            setTokenState(savedToken);
            setCurrentRole(parsedUser.role);
          } catch (_) {}
        }
      }
    }
  }, [loaderUser, loaderToken]);

  useEffect(() => {
    if (loaderUser) {
      setUser(loaderUser);
      setTokenState(loaderToken);
      setCurrentRole((prev) => prev || (loaderUser.role as Role));
      if (typeof window !== "undefined") {
        setLocalAuth(loaderToken!, loaderUser);
      }
    }
  }, [loaderUser, loaderToken]);

  useEffect(() => {
    if (!hydrated) return;
    const path = location.pathname;
    const hasToken = token || loaderToken;
    if (!hasToken && path !== "/_login") {
      navigate("/_login");
    } else if (hasToken && path === "/_login") {
      navigate("/");
    }
  }, [token, loaderToken, navigate, location.pathname, hydrated]);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const login = useCallback(
    (newToken: string, newUser: User) => {
      setTokenState(newToken);
      setUser(newUser);
      setCurrentRole(newUser.role);
      if (typeof window !== "undefined") {
        setLocalAuth(newToken, newUser);
      }
      navigate("/");
    },
    [navigate]
  );

  const logout = useCallback(() => {
    setTokenState(null);
    setUser(null);
    if (typeof window !== "undefined") {
      clearLocalAuth();
    }
    fetch("/logout", { method: "POST" })
      .then(() => {
        navigate("/_login");
      })
      .catch(() => {
        navigate("/_login");
      });
  }, [navigate]);

  const isLoginPage = location.pathname === "/_login";

  const actualToken = token || loaderToken;
  const actualUser = user || loaderUser;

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
          value={{
            user: actualUser,
            currentRole,
            setCurrentRole,
            refreshKey,
            triggerRefresh,
            login,
            logout,
          }}
        >
          <div className="min-h-screen bg-gray-50">
            {!isLoginPage && actualUser && <Navbar />}
            <main className={!isLoginPage && actualUser ? "pt-16" : ""}>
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
