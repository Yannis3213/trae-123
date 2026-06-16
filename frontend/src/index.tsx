import { render } from "solid-js/web";
import { Router, Route, A } from "@solidjs/router";
import { AuthProvider } from "./lib/auth";
import "./root.css";

import LoginPage from "./pages/login";
import DashboardPage from "./pages/index";
import QueuesPage from "./pages/queues";
import DispatchesPage from "./pages/dispatches";
import DispatchDetailPage from "./pages/dispatch/[id]";
import BatchesPage from "./pages/batches";
import BatchImportPage from "./pages/batch/import";
import BatchDetailPage from "./pages/batch/[id]";
import AuditPage from "./pages/audit";

function App() {
  return (
    <AuthProvider>
      <Router>
        <Route path="/login" component={LoginPage} />
        <Route path="/" component={DashboardPage} />
        <Route path="/queues" component={QueuesPage} />
        <Route path="/dispatches" component={DispatchesPage} />
        <Route path="/dispatch/:id" component={DispatchDetailPage} />
        <Route path="/batches" component={BatchesPage} />
        <Route path="/batch/import" component={BatchImportPage} />
        <Route path="/batch/:id" component={BatchDetailPage} />
        <Route path="/audit" component={AuditPage} />
      </Router>
    </AuthProvider>
  );
}

render(() => <App />, document.getElementById("root")!);
