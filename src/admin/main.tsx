import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Office } from './Office'
import './admin.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Office />
  </StrictMode>,
)
