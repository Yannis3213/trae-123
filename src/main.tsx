import { createSignal, onMount } from "solid-js";
import { render } from "solid-js/web";
import Login from "./pages/Login";
import Home from "./pages/Home";
import "./index.css";

function App() {
  const [isLoggedIn, setIsLoggedIn] = createSignal(false);

  onMount(() => {
    const token = localStorage.getItem("token");
    if (token) {
      setIsLoggedIn(true);
    }
  });

  const handleLogin = () => {
    setIsLoggedIn(true);
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setIsLoggedIn(false);
  };

  return (
    <>
      {isLoggedIn() ? (
        <Home onLogout={handleLogout} />
      ) : (
        <Login onLogin={handleLogin} />
      )}
    </>
  );
}

render(() => <App />, document.getElementById("root")!);
