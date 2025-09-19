import fs from 'fs'
import { generateVAPIDKeys } from 'web-push'
const keys = generateVAPIDKeys()
console.log('VAPID_PUBLIC_KEY=', keys.publicKey)
console.log('VAPID_PRIVATE_KEY=', keys.privateKey)
fs.writeFileSync('.env.vapid', `VAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}\n`)
console.log('Saved to .env.vapid')
