import { Outlet } from '@solidjs/router';
import Sidebar from './components/Sidebar.jsx';
import Header from './components/Header.jsx';

export default function App() {
  return (
    <div class="layout">
      <Sidebar />
      <div class="main-container">
        <Header />
        <div class="content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
