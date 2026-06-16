import type { Component } from "solid-js";
import { AuthProvider } from "./lib/auth";
import "./root.css";

const App: Component<{ children: any }> = (props) => {
  return (
    <AuthProvider>
      {props.children}
    </AuthProvider>
  );
};

export default App;
