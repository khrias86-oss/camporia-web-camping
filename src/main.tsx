import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles-progress.css'
import './styles-stage.css'
import { installErrorCapture } from './diagnostics/errorLog'
import App from './App.tsx'

installErrorCapture()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
