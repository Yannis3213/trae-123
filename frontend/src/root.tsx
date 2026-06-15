import type { Component } from 'solid-js';
import { Router, Route, Navigate } from '@solidjs/router';
import { isAuthenticated } from '@/lib/auth';

import Index from '@/routes/index';
import Login from '@/routes/login';
import EventList from '@/routes/events/index';
import EventDetail from '@/routes/events/[id]';
import NewEvent from '@/routes/events/new';
import ImportPage from '@/routes/import';

const ProtectedRoute: Component<{ component: Component }> = (props) => {
  const Comp = props.component;
  return isAuthenticated() ? <Comp /> : <Navigate href="/login" />;
};

export const App: Component = () => {
  return (
    <Router>
      <Route path="/" component={Index} />
      <Route path="/login" component={Login} />
      <Route path="/events" component={() => <ProtectedRoute component={EventList} />} />
      <Route path="/events/new" component={() => <ProtectedRoute component={NewEvent} />} />
      <Route path="/events/:id" component={() => <ProtectedRoute component={EventDetail} />} />
      <Route path="/import" component={() => <ProtectedRoute component={ImportPage} />} />
      <Route path="*" component={() => <Navigate href="/" />} />
    </Router>
  );
};

export default App;
