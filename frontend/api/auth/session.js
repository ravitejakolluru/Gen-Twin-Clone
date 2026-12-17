import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

const COOKIE_NAME = 'gentwin_session'
const SESSION_TTL_SECONDS = 8 * 60 * 60
const MAX_BODY_BYTES = 4096

function sendJson(response, status, value) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.end(JSON.stringify(value))
}

function getConfig() {
  const { GEN_TWIN_ADMIN_EMAIL, GEN_TWIN_ADMIN_PASSWORD, GEN_TWIN_SESSION_SECRET } = process.env
  if (!GEN_TWIN_ADMIN_EMAIL || !GEN_TWIN_ADMIN_PASSWORD || !GEN_TWIN_SESSION_SECRET || GEN_TWIN_SESSION_SECRET.length < 32) {
    return null
  }
  return {
    email: GEN_TWIN_ADMIN_EMAIL.trim().toLowerCase(),
    password: GEN_TWIN_ADMIN_PASSWORD,
    secret: GEN_TWIN_SESSION_SECRET,
  }
}

function constantTimeEqual(left, right) {
  const leftHash = createHash('sha256').update(left).digest()
  const rightHash = createHash('sha256').update(right).digest()
  return timingSafeEqual(leftHash, rightHash)
}

function signature(payload, secret) {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

function cookieValue(request) {
  const cookieHeader = request.headers.cookie || ''
  const cookie = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`))
  return cookie ? cookie.slice(COOKIE_NAME.length + 1) : ''
}

function hasValidSession(request, secret) {
  const token = cookieValue(request)
  const separator = token.lastIndexOf('.')
  if (separator <= 0) return false

  const payload = token.slice(0, separator)
  const providedSignature = token.slice(separator + 1)
  if (!constantTimeEqual(providedSignature, signature(payload, secret))) return false

  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return typeof session.exp === 'number' && session.exp > Math.floor(Date.now() / 1000)
  } catch {
    return false
  }
}

function setSessionCookie(response, token, maxAge) {
  const secure = process.env.VERCEL === '1' ? '; Secure' : ''
  response.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`,
  )
}

function readBody(request) {
  if (request.body !== undefined) {
    if (typeof request.body === 'string') return JSON.parse(request.body)
    return request.body
  }

  return new Promise((resolve, reject) => {
    let body = ''
    let tooLarge = false
    request.on('data', (chunk) => {
      if (tooLarge) return
      body += chunk
      if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
        tooLarge = true
        reject(new Error('Request body too large'))
      }
    })
    request.on('end', () => {
      if (tooLarge) return
      try {
        resolve(JSON.parse(body || '{}'))
      } catch {
        reject(new Error('Invalid JSON body'))
      }
    })
    request.on('error', reject)
  })
}

export default async function handler(request, response) {
  if (request.method === 'GET') {
    const config = getConfig()
    if (!config) return sendJson(response, 503, { error: 'Administrator sign-in is not configured on the server.' })
    return sendJson(response, 200, { authenticated: hasValidSession(request, config.secret) })
  }

  if (request.method === 'DELETE') {
    setSessionCookie(response, '', 0)
    return sendJson(response, 200, { authenticated: false })
  }

  if (request.method !== 'POST') {
    response.setHeader('Allow', 'GET, POST, DELETE')
    return sendJson(response, 405, { error: 'Method not allowed.' })
  }

  const config = getConfig()
  if (!config) return sendJson(response, 503, { error: 'Administrator sign-in is not configured on the server.' })

  const contentLength = Number(request.headers['content-length'] || 0)
  if (contentLength > MAX_BODY_BYTES) return sendJson(response, 413, { error: 'Request is too large.' })

  let credentials
  try {
    credentials = await readBody(request)
  } catch {
    return sendJson(response, 400, { error: 'Invalid sign-in request.' })
  }

  const email = typeof credentials?.email === 'string' ? credentials.email.trim().toLowerCase() : ''
  const password = typeof credentials?.password === 'string' ? credentials.password : ''
  if (!constantTimeEqual(email, config.email) || !constantTimeEqual(password, config.password)) {
    return sendJson(response, 401, { error: 'Email or password is incorrect.' })
  }

  const payload = Buffer.from(JSON.stringify({
    sub: config.email,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  })).toString('base64url')
  const token = `${payload}.${signature(payload, config.secret)}`
  setSessionCookie(response, token, SESSION_TTL_SECONDS)
  return sendJson(response, 200, { authenticated: true })
}
