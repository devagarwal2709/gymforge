import { createApp } from './app.js'

const app = createApp({ serveFrontend: process.env.NODE_ENV === 'production' })
const PORT = process.env.PORT || 4000
app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`))
