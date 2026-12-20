import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css';
import './theme-meditrack.css';
import App from './App.jsx'
// Loaded last on purpose: its colours and components win over the older files
import './design-system.css'


createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
