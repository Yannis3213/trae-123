import { Router, Routes, FileRoutes } from "@solidjs/router";
import { AuthProvider } from "~/api";
import "~/styles.css";

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <FileRoutes />
        </Routes>
      </Router>
    </AuthProvider>
  );
}
