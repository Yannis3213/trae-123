import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import App from './app.jsx';
import ClientOnly from './components/ClientOnly.jsx';

export default function Client() {
  return (
    <ClientOnly>
      <Mount />
    </ClientOnly>
  );
}

function Mount() {
  useEffect(() => {
    const root = ReactDOM.createRoot(document.getElementById('root') || document.body);
    root.render(<App />);
  }, []);
  return null;
}
