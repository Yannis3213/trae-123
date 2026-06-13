import { Router, Route, Navigate } from '@solidjs/router';
import { createMemo, Switch, Match } from 'solid-js';
import Login from './pages/Login';
import RecordList from './pages/RecordList';
import RecordDetail from './pages/RecordDetail';
import { currentUser } from './lib/store';

export default function App() {
  const user = createMemo(() => currentUser());

  return (
    <Router>
      <Route path="/login" component={Login} />
      <Route
        path="/records"
        component={() => (
          <Switch>
            <Match when={user()}><RecordList /></Match>
            <Match when={!user()}><Navigate href="/login" /></Match>
          </Switch>
        )}
      />
      <Route
        path="/records/:id"
        component={() => (
          <Switch>
            <Match when={user()}><RecordDetail /></Match>
            <Match when={!user()}><Navigate href="/login" /></Match>
          </Switch>
        )}
      />
      <Route
        path="*"
        component={() => <Navigate href={user() ? '/records' : '/login'} />}
      />
    </Router>
  );
}
