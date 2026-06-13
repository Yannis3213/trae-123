import { render } from 'preact'
import App from './App.jsx'
import { AuthProvider } from './context/auth.jsx'
import './styles.css'

render(
  <AuthProvider>
    <App />
  </AuthProvider>,
  document.getElementById('app')
)
