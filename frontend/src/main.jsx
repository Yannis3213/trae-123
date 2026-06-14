import { render } from 'preact'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import './styles.css'

render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
  document.getElementById('app')
)
