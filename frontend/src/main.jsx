import { render } from 'preact'
import App from './App.jsx'
import './styles/global.css'
import { AuthProvider } from './context/auth.jsx'

render(
  <AuthProvider>
    <App />
  </AuthProvider>,
  document.getElementById('app')
)
