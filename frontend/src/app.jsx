import { Router } from 'preact-router';
import HomePage from './pages/HomePage';
import DetailPage from './pages/DetailPage';

export default function App() {
  return (
    <Router>
      <HomePage path="/" />
      <DetailPage path="/detail/:id" />
    </Router>
  );
}
