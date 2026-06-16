import Sidebar from './Sidebar.jsx';
import Header from './Header.jsx';

export default function AppLayout(props) {
  return (
    <div class="layout">
      <Sidebar />
      <div class="main-container">
        <Header />
        <div class="content">
          {props.children}
        </div>
      </div>
    </div>
  );
}
