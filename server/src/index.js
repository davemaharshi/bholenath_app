import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { inventoryRouter, seedProducts } from './inventory.js'
import { billingRouter } from './billing.js'

const app = express()
const port = process.env.PORT || 5000
const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173,https://bholenath-app.vercel.app'
const allowedClientUrls = clientUrl.split(',').map((url) => url.trim().replace(/\/$/, '')).filter(Boolean)
const jwtSecret = process.env.JWT_SECRET || 'development-only-change-this-secret'
const adminPassword = process.env.ADMIN_PASSWORD || 'admin123'

if (process.env.VERCEL_URL) {
  allowedClientUrls.push(`https://${process.env.VERCEL_URL}`)
}

if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
  allowedClientUrls.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)
}

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedClientUrls.includes(origin)) {
      callback(null, true)
      return
    }

    callback(null, false)
  },
  credentials: true,
}))

let databaseReady

async function ensureDatabase(_req, _res, next) {
  if (mongoose.connection.readyState === 1 || !process.env.MONGODB_URI) {
    next()
    return
  }

  try {
    if (!databaseReady) {
      databaseReady = mongoose.connect(process.env.MONGODB_URI).then(async () => {
        console.log('MongoDB connected')
        await seedProducts()
      })
    }
    await databaseReady
  } catch (error) {
    console.warn(`MongoDB unavailable: ${error.message}`)
  }
  next()
}

app.use(ensureDatabase)
app.use(express.json())
app.use(cookieParser())
app.use('/api/inventory', inventoryRouter)
app.use('/api/billing', billingRouter)

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: 24 * 60 * 60 * 1000,
}

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body

  if (username !== 'admin' || password !== adminPassword) {
    return res.status(401).json({ message: 'Invalid username or password' })
  }

  const token = jwt.sign({ username: 'admin', role: 'admin' }, jwtSecret, { expiresIn: '1d' })
  res.cookie('admin_token', token, cookieOptions)
  return res.json({ user: { username: 'admin', role: 'admin' } })
})

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie('admin_token', cookieOptions)
  return res.json({ message: 'Logged out successfully' })
})

app.get('/api/auth/me', (req, res) => {
  const token = req.cookies.admin_token

  if (!token) {
    return res.status(401).json({ user: null })
  }

  try {
    const user = jwt.verify(token, jwtSecret)
    return res.json({ user: { username: user.username, role: user.role } })
  } catch {
    res.clearCookie('admin_token', cookieOptions)
    return res.status(401).json({ user: null })
  }
})

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' })
})

app.get('/api/hello', (_req, res) => {
  res.json({ message: 'Hello from the server!' })
})

async function start() {
  if (process.env.MONGODB_URI) {
    try {
      await mongoose.connect(process.env.MONGODB_URI)
      console.log('MongoDB connected')
      await seedProducts()
    } catch (error) {
      console.warn(`MongoDB unavailable: ${error.message}`)
    }
  }

  app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`)
  })
}

if (!process.env.VERCEL) {
  start()
}

export default app
