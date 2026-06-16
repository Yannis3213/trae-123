declare module 'preact-router' {
  import { ComponentType } from 'preact';

  interface RouteProps {
    path: string;
    default?: boolean;
  }

  export default function Router(props: {
    children?: preact.ComponentChildren;
    onChange?: (obj: { router: unknown; url: string; path: string }) => void;
  }): preact.VNode;

  export function Route<T = {}>(props: RouteProps & T): preact.VNode;
}
