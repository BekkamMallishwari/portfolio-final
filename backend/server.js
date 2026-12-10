'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const { put } = require('@vercel/blob');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

// Direct imports (including Vercel's function loader) must see local config
// before this module captures the authentication environment.
require('./lib/load-local-env').loadLocalEnv(path.resolve(__dirname, '..'));

const projectRoot = path.resolve(__dirname, '..');
const publicDir = path.join(projectRoot, 'public');

function validateContent(value) {
  const sections = ['experience', 'skills', 'projects', 'education', 'achievements'];
  if (!value || typeof value !== 'object' || Array.isArray(value) || !value.home || !value.contact || !Array.isArray(value.socials)) return false;
  if (sections.some(key => !Array.isArray(value[key]) || value[key].length > 200)) return false;
  const safeUrl = url => !url || (typeof url === 'string' && url.length < 2048 && /^(https?:|mailto:|\/|(?:[\w.-]+\/)*[\w.-]+\.(?:pdf|jpe?g|png|webp|gif)$)/i.test(url));
  const allRows = [...value.experience, ...value.skills, ...value.projects, ...value.education, ...value.achievements];
  const validScalar = (key, item) => (typeof item === 'string' && item.length <= 3000 && (!/(url|image|github|demo)$/i.test(key) || safeUrl(item))) ||
    typeof item === 'boolean' || (Array.isArray(item) && item.length <= 30 && item.every(child => typeof child === 'string' && child.length <= 300));
  return value.socials.every(item => item && typeof item.name === 'string' && item.name.length <= 50 && safeUrl(item.url)) &&
    value.projects.every(item => item && typeof item.title === 'string' && item.title.trim() && item.title.length <= 120 && typeof item.description === 'string' && item.description.length <= 3000 && Array.isArray(item.tags) && item.tags.length <= 30 && safeUrl(item.github) && safeUrl(item.demo) && safeUrl(item.image)) &&
    allRows.every(item => item && typeof item === 'object' && Object.entries(item).every(([key, child]) => validScalar(key, child))) &&
    Object.entries(value.home).every(([key, child]) => key === 'roles' ? Array.isArray(child) && child.length <= 20 && child.every(role => typeof role === 'string' && role.length <= 300) : typeof child === 'string' && child.length <= 3000) &&
    Object.values(value.contact).every(child => typeof child === 'string' && child.length <= 3000);
}

function validPassword(password) {
  return typeof password === 'string' && password.length >= 12 && password.length <= 128 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /[0-9]/.test(password);
}

function safeFileExtension(image) {
  if (image.length >= 8 && image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return '.png';
  if (image.length >= 3 && image[0] === 255 && image[1] === 216 && image[2] === 255) return '.jpg';
  if (image.length >= 12 && image.toString('ascii', 0, 4) === 'RIFF' && image.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  if (image.length >= 6 && /^GIF8[79]a$/.test(image.toString('ascii', 0, 6))) return '.gif';
  return null;
}

function parseUploadedImage(body, contentType) {
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!body || !boundaryMatch) return null;
  const marker = Buffer.from('--' + (boundaryMatch[1] || boundaryMatch[2]));
  let start = body.indexOf(marker);
  while (start !== -1) {
    let headerStart = start + marker.length;
    if (body.subarray(headerStart, headerStart + 2).equals(Buffer.from('--'))) break;
    if (body.subarray(headerStart, headerStart + 2).equals(Buffer.from('\r\n'))) headerStart += 2;
    const headerEnd = body.indexOf(Buffer.from('\r\n\r\n'), headerStart);
    if (headerEnd < 0) break;
    const headers = body.subarray(headerStart, headerEnd).toString('utf8');
    const next = body.indexOf(marker, headerEnd + 4);
    if (next < 0) break;
    if (/content-disposition:[^\r\n]*name="image"[^\r\n]*filename="[^"]+"/i.test(headers)) return body.subarray(headerEnd + 4, next - 2);
    start = next;
  }
  return null;
}

async function sendResetEmail({ to, link }) {
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.RESEND_FROM_EMAIL,
      to: [to],
      subject: 'Reset your portfolio admin password',
      text: `Use this link to reset the portfolio admin password. If you did not request this, ignore this message.\n\n${link}`
    })
  });
  return response.ok;
}

async function sendContactNotification({ to, replyTo, name, email, message }) {
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.RESEND_FROM_EMAIL,
      to: [to],
      reply_to: replyTo,
      subject: 'New portfolio contact message',
      text: `From: ${name} <${email}>\n\n${message}`
    })
  });
  return response.ok;
}

function createApp({ store, config = {}, emailSender = sendResetEmail } = {}) {
  if (!store) throw new TypeError('A portfolio store is required.');
  const adminUsername = config.adminUsername ?? process.env.ADMIN_USERNAME;
  const adminPasswordHash = config.adminPasswordHash ?? process.env.ADMIN_PASSWORD_HASH;
  const jwtSecret = config.jwtSecret ?? process.env.JWT_SECRET;
  const uploadDir = config.uploadDir ?? process.env.UPLOAD_DIR ?? path.join(projectRoot, 'uploads');
  const vercelDeployment = config.vercel ?? process.env.VERCEL === '1';
  const blobPut = config.blobPut ?? put;
  const adminEmail = config.adminEmail ?? process.env.ADMIN_EMAIL;
  const resetEmailConfigured = config.emailConfigured ?? Boolean(adminEmail && process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.use((req, res, next) => {
    let pathname;
    try { pathname = decodeURIComponent(req.path); } catch { return res.sendStatus(400); }
    if (/^\/(?:server\.js|package(?:-lock)?\.json|README\.md)$/.test(pathname) ||
        pathname.startsWith('/lib/') || pathname.startsWith('/backend/') ||
        (pathname.startsWith('/api/') && path.extname(pathname) === '.js') ||
        pathname.startsWith('/node_modules/')) return res.sendStatus(404);
    next();
  });
  app.use('/uploads', express.static(uploadDir, { fallthrough: false, index: false }));
  app.use(express.static(publicDir, { index: false, dotfiles: 'deny' }));
  app.get('/', (_req, res) => res.sendFile(path.join(publicDir, 'index.html')));
  app.get('/admin.html', (_req, res) => res.sendFile(path.join(publicDir, 'admin.html')));
  app.get('/admin', (_req, res) => res.sendFile(path.join(publicDir, 'admin.html')));
  app.get('/admin/', (_req, res) => res.sendFile(path.join(publicDir, 'admin.html')));
  app.get('/reset-password.html', (_req, res) => res.sendFile(path.join(publicDir, 'reset-password.html')));
  app.get('/api/github-activity', require('./api/github-activity'));

  const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });
  const contactLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });
  const uploadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
  const resetLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });
  const passwordChangeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });

  async function readContent(version, res) {
    try {
      const content = await store.getContent(version);
      if (!content) return res.status(404).json({ error: 'Portfolio content is not initialized. Run the SQLite-to-Redis migration.' });
      res.set('Cache-Control', 'no-store');
      return res.json(content);
    } catch {
      return res.status(500).json({ error: 'Could not load portfolio content.' });
    }
  }

  async function requireAdmin(req, res, next) {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token || !jwtSecret) return res.status(401).json({ error: 'Login required.' });
    let payload;
    try {
      payload = jwt.verify(token, jwtSecret, { issuer: 'portfolio-admin' });
    } catch {
      return res.status(401).json({ error: 'Invalid admin session. Please sign in again.' });
    }
    try {
      const settings = await store.getAdminSettings();
      if (!settings || payload.username !== adminUsername) return res.status(401).json({ error: 'Invalid admin session. Please sign in again.' });
      req.admin = { username: adminUsername };
      return next();
    } catch { return res.status(500).json({ error: 'Admin authentication is temporarily unavailable.' }); }
  }

  app.get('/api/content', (_req, res) => readContent('published', res));
  app.get('/api/projects', async (_req, res) => {
    try {
      const content = await store.getContent('published');
      if (!content) return res.status(404).json({ error: 'Portfolio content is not initialized. Run the SQLite-to-Redis migration.' });
      return res.json(content.projects.map((project, index) => ({ ...project, id: index + 1, sort_order: index })));
    } catch { return res.status(500).json({ error: 'Could not load projects.' }); }
  });

  app.post('/api/admin/login', loginLimiter, async (req, res) => {
    const { username, password } = req.body || {};
    if (!adminUsername || !adminPasswordHash || !jwtSecret || jwtSecret.length < 32) return res.status(503).json({ error: 'Admin sign-in is not configured on this server.' });
    if (typeof username !== 'string' || typeof password !== 'string' || username.length > 128 || password.length > 256) return res.status(400).json({ error: 'Enter username and password.' });
    try {
      const settings = await store.ensureAdminSettings({ username: adminUsername, passwordHash: adminPasswordHash });
      const input = Buffer.from(username);
      const expected = Buffer.from(adminUsername);
      const userMatches = input.length === expected.length && crypto.timingSafeEqual(input, expected);
      const passwordHash = settings.passwordOverride === '1' ? settings.passwordHash : adminPasswordHash;
      const passwordMatches = await bcrypt.compare(password, passwordHash).catch(() => false);
      if (!userMatches || !passwordMatches) return res.status(401).json({ error: 'Invalid username or password.' });
      const token = jwt.sign({ username: adminUsername }, jwtSecret, { expiresIn: '8h', issuer: 'portfolio-admin' });
      return res.set('Cache-Control', 'no-store').json({ token, username: adminUsername });
    } catch { return res.status(500).json({ error: 'Login is temporarily unavailable.' }); }
  });

  app.post('/api/admin/forgot-password', resetLimiter, async (req, res) => {
    const generic = { success: true, message: 'If the admin account is configured, a reset link will be sent.' };
    if (!adminEmail || !resetEmailConfigured) return res.status(503).json({ error: 'Admin password reset email is not configured.' });
    try {
      const settings = await store.ensureAdminSettings({ username: adminUsername, passwordHash: adminPasswordHash });
      const token = crypto.randomBytes(32).toString('hex');
      await store.createPasswordResetToken(token, settings.username);
      const siteUrl = config.siteUrl ?? process.env.SITE_URL;
      if (!siteUrl) return res.status(503).json({ error: 'SITE_URL is required for admin password reset.' });
      const link = new URL('/reset-password.html#type=recovery&access_token=' + encodeURIComponent(token), siteUrl).toString();
      const sent = await emailSender({ to: adminEmail, link });
      return sent ? res.json(generic) : res.status(502).json({ error: 'Could not send the password reset email.' });
    } catch { return res.status(500).json({ error: 'Password reset is temporarily unavailable.' }); }
  });

  app.post('/api/admin/reset-password', resetLimiter, async (req, res) => {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const { newPassword } = req.body || {};
    if (!token || !validPassword(newPassword)) return res.status(400).json({ error: 'Use a valid reset link and a 12–128 character password with lowercase, uppercase, and a number.' });
    try {
      const username = await store.consumePasswordResetToken(token);
      const settings = await store.getAdminSettings();
      if (!username || !settings || username !== settings.username) return res.status(401).json({ error: 'This password reset link is invalid or expired.' });
      await store.updateAdminPassword(await bcrypt.hash(newPassword, 12));
      return res.set('Cache-Control', 'no-store').json({ success: true });
    } catch { return res.status(500).json({ error: 'Password reset is temporarily unavailable.' }); }
  });

  app.use('/api/admin', requireAdmin);

  app.get('/api/admin/settings', async (_req, res) => {
    try {
      const settings = await store.getAdminSettings();
      if (!settings) return res.status(404).json({ error: 'Admin settings are not initialized.' });
      return res.set('Cache-Control', 'no-store').json({ username: settings.username, passwordConfigured: true });
    } catch { return res.status(500).json({ error: 'Could not load admin settings.' }); }
  });

  app.get('/api/admin/content', (_req, res) => readContent('draft', res));
  app.get('/api/admin/preview', (_req, res) => readContent('draft', res));
  app.put('/api/admin/content', async (req, res) => {
    if (!validateContent(req.body)) return res.status(400).json({ error: 'Content is incomplete or contains invalid values.' });
    try { await store.saveDraft(req.body); return res.json({ success: true }); }
    catch { return res.status(500).json({ error: 'Could not save draft.' }); }
  });
  app.post('/api/admin/publish', async (_req, res) => {
    try { await store.publish(); return res.json({ success: true }); }
    catch { return res.status(500).json({ error: 'Could not publish changes.' }); }
  });

  async function readProjectList(version, res) {
    try {
      const content = await store.getContent(version);
      if (!content) return res.status(404).json({ error: 'Portfolio content is not initialized. Run the SQLite-to-Redis migration.' });
      return res.set('Cache-Control', 'no-store').json(content.projects.map((project, index) => ({ ...project, id: index + 1, sort_order: index })));
    } catch { return res.status(500).json({ error: 'Could not load projects.' }); }
  }

  async function editDraftProjects(res, mutate) {
    try {
      const content = await store.getContent('draft');
      if (!content) return res.status(404).json({ error: 'Portfolio content is not initialized. Run the SQLite-to-Redis migration.' });
      const result = mutate(content);
      if (result?.error) return res.status(result.status || 400).json({ error: result.error });
      if (!validateContent(content)) return res.status(400).json({ error: 'Project fields are invalid.' });
      await store.saveDraft(content);
      return res.json({ success: true, ...(result || {}) });
    } catch { return res.status(500).json({ error: 'Could not save project.' }); }
  }

  app.get('/api/admin/projects', (_req, res) => readProjectList('draft', res));
  app.post('/api/admin/projects', async (req, res) => editDraftProjects(res, content => {
    if (!req.body || typeof req.body.title !== 'string' || typeof req.body.description !== 'string') return { status: 400, error: 'Project title and description are required.' };
    content.projects.push({ ...req.body, tags: Array.isArray(req.body.tags) ? req.body.tags : [] });
    return { id: content.projects.length };
  }));
  app.put('/api/admin/projects/:id', async (req, res) => editDraftProjects(res, content => {
    const index = Number(req.params.id) - 1;
    if (!Number.isInteger(index) || !content.projects[index]) return { status: 404, error: 'Project not found.' };
    content.projects[index] = { ...content.projects[index], ...req.body };
    return { id: index + 1 };
  }));
  app.delete('/api/admin/projects/:id', async (req, res) => editDraftProjects(res, content => {
    const index = Number(req.params.id) - 1;
    if (!Number.isInteger(index) || !content.projects[index]) return { status: 404, error: 'Project not found.' };
    content.projects.splice(index, 1);
    return {};
  }));

  app.post('/api/admin/upload', uploadLimiter, express.raw({ type: 'multipart/form-data', limit: '5mb' }), async (req, res) => {
    const image = parseUploadedImage(req.body, req.headers['content-type'] || '');
    if (!image?.length) return res.status(400).json({ error: 'Choose an image file.' });
    const ext = safeFileExtension(image);
    if (!ext) return res.status(400).json({ error: 'Upload a valid JPEG, PNG, WebP, or GIF image.' });
    const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    if (vercelDeployment) {
      const contentType = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' }[ext];
      try {
        const blob = await blobPut(`portfolio-images/${filename}`, image, {
          access: 'public',
          contentType,
          addRandomSuffix: true
        });
        return res.status(201).json({ url: blob.url });
      } catch {
        return res.status(500).json({ error: 'Could not save image.' });
      }
    }
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(uploadDir, filename), image, { flag: 'wx' });
      return res.status(201).json({ url: '/uploads/' + filename });
    } catch { return res.status(500).json({ error: 'Could not save image.' }); }
  });

  app.get('/api/admin/messages', async (_req, res) => {
    try { return res.json(await store.listMessages()); }
    catch { return res.status(500).json({ error: 'Could not load messages.' }); }
  });
  app.get('/api/admin/messages/stats', async (_req, res) => {
    try { return res.json(await store.getMessageStats()); }
    catch { return res.status(500).json({ error: 'Could not load message stats.' }); }
  });
  app.put('/api/admin/messages/:id/read', async (req, res) => {
    try {
      const updated = await store.markMessageRead(req.params.id);
      return updated ? res.json({ success: true }) : res.status(404).json({ error: 'Message not found.' });
    } catch { return res.status(500).json({ error: 'Could not update message.' }); }
  });
  app.delete('/api/admin/messages/:id', async (req, res) => {
    try { await store.deleteMessage(req.params.id); return res.json({ success: true }); }
    catch { return res.status(500).json({ error: 'Could not delete message.' }); }
  });

  app.put('/api/admin/change-password', passwordChangeLimiter, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || currentPassword.length > 256 || !validPassword(newPassword)) return res.status(400).json({ error: 'Enter your current password and a new password of 12–128 characters with lowercase, uppercase, and a number.' });
    try {
      const settings = await store.getAdminSettings();
      const currentPasswordHash = settings?.passwordOverride === '1' ? settings.passwordHash : adminPasswordHash;
      if (!settings || !(await bcrypt.compare(currentPassword, currentPasswordHash))) return res.status(401).json({ error: 'Current password is incorrect.' });
      await store.updateAdminPassword(await bcrypt.hash(newPassword, 12));
      return res.set('Cache-Control', 'no-store').json({ success: true });
    } catch { return res.status(500).json({ error: 'Password change is temporarily unavailable.' }); }
  });

  app.post('/api/contact', contactLimiter, async (req, res) => {
    const { name, email, message } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.length > 120 || typeof email !== 'string' || email.length > 254 || !/^\S+@\S+\.\S+$/.test(email) || typeof message !== 'string' || message.trim().length < 10 || message.length > 5000) {
      return res.status(400).json({ error: 'Enter a name, valid email, and message of at least 10 characters.' });
    }
    try {
      await store.insertMessage({ name: name.trim(), email: email.trim(), message: message.trim() });
    } catch { return res.status(500).json({ error: 'Could not save message.' }); }
    let emailSent = false;
    try {
      const content = await store.getContent('published');
      const to = process.env.CONTACT_EMAIL || content?.contact?.email;
      if (to) emailSent = await sendContactNotification({ to, replyTo: email.trim(), name: name.trim(), email: email.trim(), message: message.trim() });
    } catch { emailSent = false; }
    return res.status(201).json({
      success: true,
      emailSent,
      message: emailSent ? 'Thanks for reaching out. Your message was sent.' : 'Thanks for reaching out. Your message was saved.'
    });
  });

  app.use((err, _req, res, _next) => {
    if (res.headersSent) return;
    const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
    res.status(status).json({ error: status === 413 ? 'Request is too large.' : status === 400 ? 'Request data is invalid.' : 'Server error.' });
  });
  return app;
}

module.exports = { createApp, validateContent, validPassword };
