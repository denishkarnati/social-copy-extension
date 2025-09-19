import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import session from 'express-session'
import cookieParser from 'cookie-parser'
import { v4 as uuid } from 'uuid'
import webpush from 'web-push'

const app = express()
const PORT = process.env.PORT || 8787
const ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173'

app.use(cors({ origin: ORIGIN, credentials: true }))
app.use(express.json())
app.use(cookieParser())
app.use(session({ secret: process.env.SESSION_SECRET || 'dev', resave:false, saveUninitialized:false }))

// In-memory stores (starter)
const users = new Map()            // email -> {id,email,password}
const reminders = []               // {id,text,dueAt,creatorId}
const subscriptions = new Map()    // userId -> Set(sub)

function requireAuth(req,res,next){ if(!req.session.user) return res.status(401).json({error:'unauthorized'}); next() }

// Auth
app.post('/signup', (req,res)=>{
  const { email, password } = req.body
  if(!email||!password) return res.json({ success:false })
  if(users.has(email)) return res.json({ success:false, error:'exists' })
  const user = { id: uuid(), email, password }
  users.set(email, user)
  req.session.user = { id:user.id, email:user.email }
  res.json({ success:true, user: req.session.user })
})
app.post('/login', (req,res)=>{
  const { email, password } = req.body
  const user = users.get(email)
  if(!user || user.password !== password) return res.json({ success:false })
  req.session.user = { id:user.id, email:user.email }
  res.json({ success:true, user: req.session.user })
})

// Reminders
app.get('/reminders', requireAuth, (req,res)=>{
  const mine = reminders.filter(r=> r.creatorId === req.session.user.id)
  res.json(mine)
})
app.post('/reminders', requireAuth, (req,res)=>{
  const { text, dueLocal } = req.body
  if(!text || !dueLocal) return res.status(400).json({error:'bad_request'})
  const dueAt = new Date(dueLocal).toISOString()
  const r = { id: uuid(), text, dueAt, creatorId: req.session.user.id }
  reminders.push(r)
  res.json(r)
})

// Push
const PUBLIC = process.env.VAPID_PUBLIC_KEY
const PRIVATE = process.env.VAPID_PRIVATE_KEY
if(PUBLIC && PRIVATE){
  webpush.setVapidDetails('mailto:dev@rewind.local', PUBLIC, PRIVATE)
}

app.post('/push/subscribe', requireAuth, (req,res)=>{
  const { endpoint, p256dh, auth } = req.body
  if(!endpoint || !p256dh || !auth) return res.status(400).json({error:'bad_request'})
  const set = subscriptions.get(req.session.user.id) || new Set()
  set.add(JSON.stringify({ endpoint, keys:{ p256dh, auth } }))
  subscriptions.set(req.session.user.id, set)
  res.json({ ok:true })
})

app.post('/push/test', requireAuth, async (req,res)=>{
  if(!PUBLIC || !PRIVATE) return res.status(400).json({error:'vapid_not_configured'})
  const set = subscriptions.get(req.session.user.id) || new Set()
  const payload = JSON.stringify({ title:'Rewind', body:'Test notification' })
  const results = []
  for(const raw of set){
    const sub = JSON.parse(raw)
    try{
      await webpush.sendNotification(sub, payload)
      results.push({ ok:true })
    }catch(e){
      results.push({ ok:false, error:String(e) })
    }
  }
  res.json({ sent: results.length, results })
})

app.listen(PORT, ()=> console.log('API on http://localhost:'+PORT))
