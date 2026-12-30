const $ = selector => document.querySelector(selector);
const loginView = $('#loginView');
const dashboard = $('#dashboardView');
const form = $('#loginForm');
const sectionSelect = $('#sectionSelect');
const fields = $('#fields');
const editorPanel = $('#editorPanel');
const messagesPanel = $('#messagesPanel');
let token = sessionStorage.getItem('portfolioAdminToken') || '';
let content = null;
let current = 'home';
let loginPending = false;

const sections = {
  home: 'Home', experience: 'Experience', skills: 'Skills', projects: 'Projects',
  education: 'Education', achievements: 'Achievements & Certifications',
  contact: 'Contact', socials: 'Social Links', messages: 'Messages'
};
const fieldNames = {
  name: 'Name', role: 'Role / headline', roles: 'Rotating hero roles (one per line)',
  description: 'Introduction / description', image: 'Profile image', title: 'Title / role / degree',
  organization: 'Organization / institution', category: 'Category', project: 'Project',
  date: 'Duration / year', startDate: 'Start date', endDate: 'End date',
  achievements: 'Achievements', responsibilities: 'Detailed responsibilities',
  technologies: 'Technologies', cgpa: 'CGPA', details: 'Technologies (comma separated)',
  tags: 'Skills / tags (comma separated)', github: 'GitHub URL', demo: 'Live Demo URL',
  featured: 'Featured project', issuer: 'Organization / issuer', url: 'Verification URL',
  profileUrl: 'Profile URL', certificateImage: 'Certificate image', icon: 'Icon',
  email: 'Email', location: 'Location', education: 'Education detail', website: 'Website / link'
};

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(!(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...options.headers
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) logout();
    const error = Error(data.error || 'Request failed.');
    error.status = response.status;
    throw error;
  }
  return data;
}

function logout() {
  token = '';
  sessionStorage.removeItem('portfolioAdminToken');
  dashboard.hidden = true;
  loginView.hidden = false;
}

function status(message) {
  $('#status').textContent = message;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (loginPending) return;
  $('#loginMessage').textContent = '';
  if (location.hostname.endsWith('.github.io')) {
    $('#loginMessage').textContent = 'Admin sign-in is unavailable on GitHub Pages because it cannot run the portfolio API. Open the Admin Panel on the configured Node.js backend.';
    return;
  }
  const submitButton = form.querySelector('button[type="submit"],button:not([type])');
  loginPending = true;
  if (submitButton) submitButton.disabled = true;
  try {
    const result = await api('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username: form.username.value.trim(), password: form.password.value })
    });
    token = result.token;
    sessionStorage.setItem('portfolioAdminToken', token);
    await start();
  } catch (error) {
    $('#loginMessage').textContent = error.status === 429
      ? 'Too many login attempts. Please wait before trying again.'
      : error.message;
  } finally {
    loginPending = false;
    if (submitButton) submitButton.disabled = false;
  }
});

$('#forgotPassword').addEventListener('click', async () => {
  const button = $('#forgotPassword');
  const message = $('#loginMessage');
  message.textContent = '';
  if (location.hostname.endsWith('.github.io')) {
    message.textContent = 'Password reset needs the portfolio API, which is unavailable on GitHub Pages.';
    return;
  }
  button.disabled = true;
  try {
    const result = await api('/api/admin/forgot-password', { method: 'POST' });
    message.textContent = result.message || 'If the admin account is configured, a reset link will be sent.';
  } catch {
    message.textContent = 'Password reset is temporarily unavailable.';
  } finally {
    button.disabled = false;
  }
});

$('#logoutButton').addEventListener('click', logout);

async function start() {
  loginView.hidden = true;
  dashboard.hidden = false;
  try {
    content = await api('/api/admin/content');
    sectionSelect.innerHTML = Object.entries(sections)
      .map(([key, label]) => '<option value="' + key + '">' + label + '</option>')
      .join('');
    draw();
  } catch (error) {
    status(error.message);
  }
}

sectionSelect.addEventListener('change', () => {
  current = sectionSelect.value;
  draw();
});

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));
}

function draw() {
  if (!content) return;
  if (current === 'messages') {
    $('#addItem').hidden = true;
    editorPanel.hidden = true;
    messagesPanel.hidden = false;
    loadMessages();
    return;
  }
  messagesPanel.hidden = true;
  editorPanel.hidden = false;
  const scalar = content[current];
  const isList = Array.isArray(scalar);
  const items = isList ? scalar : [scalar];
  if (current === 'projects') items.forEach(item => { if (item && !Object.prototype.hasOwnProperty.call(item, 'image')) item.image = ''; });
  $('#sectionTitle').textContent = sections[current];
  $('#addItem').hidden = !isList;
  fields.innerHTML = items.map((item, index) => '<article class="edit-card" data-index="' + index + '">' +
    (isList ? '<div class="item-actions"><button type="button" data-up title="Move up">↑</button><button type="button" data-down title="Move down">↓</button><button type="button" class="delete" data-remove>Delete</button></div>' : '') +
    Object.entries(item || {}).map(([key, value]) => {
      const label = fieldNames[key] || key.replace(/[A-Z]/g, character => ' ' + character.toLowerCase()).replace(/^./, character => character.toUpperCase());
      if (typeof value === 'boolean') return '<label class="check-label"><input data-key="' + esc(key) + '" type="checkbox" ' + (value ? 'checked' : '') + '> ' + esc(label) + '</label>';
      if (key === 'image' || key === 'certificateImage') return '<div class="image-field"><label>' + esc(label) + '<input data-key="' + esc(key) + '" type="text" maxlength="3000" value="' + esc(value) + '" placeholder="Optional image URL"></label><div class="image-actions"><input class="upload-control" data-upload="' + esc(key) + '" type="file" accept="image/png,image/jpeg,image/webp"><button type="button" class="quiet-button" data-upload-button>Upload Image</button>' + (value ? '<button type="button" class="quiet-button image-remove" data-image-remove>Remove</button>' : '') + '</div><small>PNG, JPG, JPEG or WEBP · up to 5 MB</small>' + (value ? '<img class="image-preview" src="' + esc(value) + '" alt="Image preview">' : '') + '</div>';
      const val = Array.isArray(value) ? value.join(', ') : value;
      if (/description|introduction|^roles$|achievements|responsibilities/i.test(key)) return '<label>' + esc(label) + '<textarea data-key="' + esc(key) + '" rows="' + (key === 'roles' ? 6 : 4) + '" maxlength="3000">' + esc(Array.isArray(value) ? value.join('\n') : val) + '</textarea></label>';
      return '<label>' + esc(label) + '<input data-key="' + esc(key) + '" type="text" maxlength="3000" value="' + esc(val) + '"></label>';
    }).join('') + '</article>').join('');

  fields.querySelectorAll('[data-remove]').forEach(button => button.addEventListener('click', () => {
    if (!confirm('Delete this item from the draft?')) return;
    content[current].splice(Number(button.closest('.edit-card').dataset.index), 1);
    draw();
  }));
  fields.querySelectorAll('[data-up],[data-down]').forEach(button => button.addEventListener('click', () => {
    const index = Number(button.closest('.edit-card').dataset.index);
    const next = index + (button.hasAttribute('data-up') ? -1 : 1);
    if (next < 0 || next >= content[current].length) return;
    [content[current][index], content[current][next]] = [content[current][next], content[current][index]];
    draw();
  }));
  fields.querySelectorAll('[data-key]').forEach(input => input.addEventListener('input', () => {
    const card = input.closest('.edit-card');
    const item = isList ? content[current][Number(card.dataset.index)] : content[current];
    const key = input.dataset.key;
    if (input.type === 'checkbox') item[key] = input.checked;
    else item[key] = Array.isArray(item[key])
      ? input.value.split(key === 'roles' ? /\r?\n/ : ',').map(value => value.trim()).filter(Boolean)
      : input.value;
  }));
  fields.querySelectorAll('[data-upload]').forEach(input => input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      status('Uploading image…');
      const data = new FormData();
      data.append('image', file);
      const result = await api('/api/admin/upload', { method: 'POST', body: data });
      const card = input.closest('.edit-card');
      const item = isList ? content[current][Number(card.dataset.index)] : content[current];
      item[input.dataset.upload] = result.url;
      draw();
      status('Image uploaded. Save draft to keep this change.');
    } catch (error) {
      status(error.message);
    }
  }));
  fields.querySelectorAll('[data-upload-button]').forEach(button => button.addEventListener('click', () => button.closest('.image-field').querySelector('[data-upload]').click()));
  fields.querySelectorAll('[data-image-remove]').forEach(button => button.addEventListener('click', () => {
    const card = button.closest('.edit-card');
    const item = isList ? content[current][Number(card.dataset.index)] : content[current];
    item[button.closest('.image-field').querySelector('[data-upload]').dataset.upload] = '';
    draw();
    status('Image removed. Save draft to keep this change.');
  }));
}

function renderMessages(messages) {
  const list = $('#messagesList');
  if (!messages.length) {
    list.innerHTML = '<p class="empty">Your inbox is clear. New contact messages will appear here.</p>';
    return;
  }
  list.replaceChildren(...messages.map(message => {
    const card = document.createElement('article');
    card.className = 'inbox-card' + (message.is_read ? '' : ' unread');
    const header = document.createElement('div');
    header.className = 'inbox-head';
    const sender = document.createElement('div');
    const name = document.createElement('h3');
    name.textContent = message.name || 'Unknown sender';
    const email = document.createElement('p');
    email.className = 'inbox-email';
    email.textContent = message.email || '';
    sender.append(name, email);
    const badge = document.createElement('span');
    badge.className = 'message-badge' + (message.is_read ? '' : ' unread');
    badge.textContent = message.is_read ? 'Read' : 'Unread';
    header.append(sender, badge);
    const date = document.createElement('time');
    date.className = 'inbox-date';
    if (message.created_at) {
      date.dateTime = message.created_at;
      date.textContent = new Date(message.created_at).toLocaleString();
    }
    const body = document.createElement('p');
    body.className = 'inbox-body';
    body.textContent = message.message || '';
    const actions = document.createElement('div');
    actions.className = 'inbox-actions';
    if (!message.is_read) {
      const markRead = document.createElement('button');
      markRead.className = 'quiet-button';
      markRead.type = 'button';
      markRead.textContent = 'Mark as read';
      markRead.addEventListener('click', () => updateMessage(message.id, 'read'));
      actions.append(markRead);
    }
    const remove = document.createElement('button');
    remove.className = 'quiet-button delete-message';
    remove.type = 'button';
    remove.textContent = 'Delete';
    remove.addEventListener('click', () => updateMessage(message.id, 'delete'));
    actions.append(remove);
    card.append(header, date, body, actions);
    return card;
  }));
}

async function loadMessages() {
  const refresh = $('#refreshMessages');
  refresh.disabled = true;
  status('Loading messages…');
  try {
    const [messages, stats] = await Promise.all([
      api('/api/admin/messages'),
      api('/api/admin/messages/stats')
    ]);
    renderMessages(messages);
    $('#messageSummary').textContent = stats.total + ' total · ' + stats.unread + ' unread';
    status('Messages loaded.');
  } catch (error) {
    $('#messagesList').replaceChildren();
    $('#messageSummary').textContent = 'Could not load the inbox.';
    status(error.message);
  } finally {
    refresh.disabled = false;
  }
}

async function updateMessage(id, action) {
  if (action === 'delete' && !confirm('Delete this message permanently?')) return;
  try {
    const endpoint = '/api/admin/messages/' + encodeURIComponent(id);
    await api(action === 'read' ? endpoint + '/read' : endpoint, {
      method: action === 'read' ? 'PUT' : 'DELETE'
    });
    await loadMessages();
  } catch (error) {
    status(error.message);
  }
}

$('#refreshMessages').addEventListener('click', loadMessages);

$('#addItem').addEventListener('click', () => {
  const defaults = {
    home: {}, contact: {},
    experience: { title: '', organization: '', category: '', project: '', date: '', startDate: '', endDate: '', description: '', achievements: '', responsibilities: '', technologies: '', tags: [], profileUrl: '', demo: '', github: '' },
    skills: { name: '', details: '' },
    projects: { title: '', description: '', tags: [], github: '', demo: '', image: '', emoji: '✦', featured: false },
    education: { title: '', organization: '', date: '', cgpa: '', description: '' },
    achievements: { title: '', issuer: '', date: '', url: '', certificateImage: '', icon: '🏆' },
    socials: { name: '', url: '' }
  };
  if (Array.isArray(content[current])) {
    content[current].push(defaults[current]);
    draw();
  }
});

async function save() {
  await api('/api/admin/content', { method: 'PUT', body: JSON.stringify(content) });
  status('Draft saved.');
}

$('#saveDraft').addEventListener('click', async () => {
  try { await save(); } catch (error) { status(error.message); }
});

$('#preview').addEventListener('click', async () => {
  const preview = window.open('about:blank', '_blank');
  try {
    await save();
    if (preview) {
      preview.sessionStorage.setItem('portfolioAdminToken', token);
      preview.location = '/';
    }
    status('Draft saved. Preview opened.');
  } catch (error) {
    if (preview) preview.close();
    status(error.message);
  }
});

$('#publish').addEventListener('click', async () => {
  if (!confirm('Publish all draft changes to the public portfolio?')) return;
  try {
    await save();
    await api('/api/admin/publish', { method: 'POST' });
    status('Changes published.');
  } catch (error) {
    status(error.message);
  }
});

if (token) start();
