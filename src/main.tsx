import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'katex/dist/katex.min.css'
import './index.css'
import App from './App.tsx'
import { initPwaAutoUpdate } from './lib/pwaUpdater'
import { initAppIcon } from './lib/appIcon'

initPwaAutoUpdate()
initAppIcon()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
