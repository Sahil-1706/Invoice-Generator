const state = {
  mode: 'login',
  token: localStorage.getItem('invoiceToken') || '',
  user: JSON.parse(localStorage.getItem('invoiceUser') || 'null')
};

const form = document.querySelector('#invoiceForm');
const itemsEl = document.querySelector('#items');
const formMessage = document.querySelector('#formMessage');
const authForm = document.querySelector('#authForm');
const authMessage = document.querySelector('#authMessage');
const loginMode = document.querySelector('#loginMode');
const registerMode = document.querySelector('#registerMode');
const authName = document.querySelector('#authName');
const userLabel = document.querySelector('#userLabel');
const logoutBtn = document.querySelector('#logoutBtn');
const savedList = document.querySelector('#savedList');

function today() {
  return new Date().toISOString().slice(0, 10);
}

function makeInvoiceNumber() {
  return `INV-${String(Date.now()).slice(-6)}`;
}

function setInitialValues() {
  form.elements.invoiceNumber.value = makeInvoiceNumber();
  form.elements.issueDate.value = today();
  addItem({ description: 'Website design', quantity: 1, price: 500 });
  refreshSession();
  updatePreview();
}

function addItem(item = {}) {
  const row = document.createElement('div');
  row.className = 'item-row';
  row.innerHTML = `
    <label>
      Description
      <input name="description" value="${escapeHtml(item.description || '')}" required />
    </label>
    <label>
      Qty
      <input name="quantity" type="number" min="0.01" step="0.01" value="${item.quantity || 1}" required />
    </label>
    <label>
      Price
      <input name="price" type="number" min="0" step="0.01" value="${item.price || 0}" required />
    </label>
    <button class="ghost" type="button" aria-label="Remove item">x</button>
  `;

  row.querySelector('button').addEventListener('click', () => {
    if (itemsEl.children.length > 1) {
      row.remove();
      updatePreview();
    }
  });

  row.addEventListener('input', updatePreview);
  itemsEl.appendChild(row);
}

function getInvoiceData() {
  const itemRows = [...itemsEl.querySelectorAll('.item-row')];
  return {
    invoiceNumber: form.elements.invoiceNumber.value,
    currency: form.elements.currency.value,
    issueDate: form.elements.issueDate.value,
    dueDate: form.elements.dueDate.value,
    sender: {
      name: form.elements.senderName.value,
      email: form.elements.senderEmail.value,
      address: form.elements.senderAddress.value
    },
    client: {
      name: form.elements.clientName.value,
      email: form.elements.clientEmail.value,
      address: form.elements.clientAddress.value
    },
    items: itemRows.map((row) => ({
      description: row.querySelector('[name="description"]').value,
      quantity: Number(row.querySelector('[name="quantity"]').value || 0),
      price: Number(row.querySelector('[name="price"]').value || 0)
    })),
    taxRate: Number(form.elements.taxRate.value || 0),
    discount: Number(form.elements.discount.value || 0),
    notes: form.elements.notes.value
  };
}

function calculate(invoice) {
  const subtotal = invoice.items.reduce((sum, item) => sum + item.quantity * item.price, 0);
  const tax = subtotal * (invoice.taxRate / 100);
  const discount = invoice.discount;
  return {
    subtotal,
    tax,
    discount,
    total: Math.max(subtotal + tax - discount, 0)
  };
}

function formatMoney(value, currency) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value);
  } catch (_error) {
    return `${currency} ${Number(value).toFixed(2)}`;
  }
}

function updatePreview() {
  const invoice = getInvoiceData();
  const totals = calculate(invoice);
  const money = (value) => formatMoney(value, invoice.currency);

  document.querySelector('#previewNumber').textContent = invoice.invoiceNumber || 'INV-001';
  document.querySelector('#previewDate').textContent = invoice.issueDate || today();
  document.querySelector('#previewClient').textContent = invoice.client.name || 'Client name';
  document.querySelector('#subtotal').textContent = money(totals.subtotal);
  document.querySelector('#tax').textContent = money(totals.tax);
  document.querySelector('#discount').textContent = money(totals.discount);
  document.querySelector('#total').textContent = money(totals.total);

  const previewItems = document.querySelector('#previewItems');
  previewItems.innerHTML = '';
  invoice.items.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'preview-item';
    row.innerHTML = `<span>${escapeHtml(item.description || 'Item')}</span><strong>${money(item.quantity * item.price)}</strong>`;
    previewItems.appendChild(row);
  });
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;

  const response = await fetch(path, { ...options, headers });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.blob();

  if (!response.ok) {
    throw new Error(data.message || 'Request failed.');
  }

  return data;
}

async function handleAuth(event) {
  event.preventDefault();
  authMessage.textContent = '';

  const payload = {
    email: document.querySelector('#authEmail').value,
    password: document.querySelector('#authPassword').value
  };

  if (state.mode === 'register') {
    payload.name = authName.value;
  }

  try {
    const data = await api(`/api/auth/${state.mode === 'register' ? 'register' : 'login'}`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('invoiceToken', data.token);
    localStorage.setItem('invoiceUser', JSON.stringify(data.user));
    authForm.reset();
    refreshSession();
    loadSavedInvoices();
  } catch (error) {
    authMessage.textContent = error.message;
  }
}

async function saveInvoice(event) {
  event.preventDefault();
  formMessage.textContent = '';

  if (!state.token) {
    formMessage.textContent = 'Please login or register before saving PDFs.';
    return;
  }

  try {
    const invoice = getInvoiceData();
    await api('/api/invoices', {
      method: 'POST',
      body: JSON.stringify(invoice)
    });
    formMessage.style.color = '#0f766e';
    formMessage.textContent = 'PDF generated and saved.';
    form.elements.invoiceNumber.value = makeInvoiceNumber();
    await loadSavedInvoices();
  } catch (error) {
    formMessage.style.color = '#b42318';
    formMessage.textContent = error.message;
  }
}

async function loadSavedInvoices() {
  if (!state.token) {
    savedList.innerHTML = '<p class="muted">Login to see saved invoices.</p>';
    return;
  }

  try {
    const { invoices } = await api('/api/invoices');
    if (!invoices.length) {
      savedList.innerHTML = '<p class="muted">No saved invoices yet.</p>';
      return;
    }

    savedList.innerHTML = '';
    invoices.forEach((invoice) => {
      const item = document.createElement('div');
      item.className = 'saved-item';
      item.innerHTML = `
        <div>
          <strong>${escapeHtml(invoice.invoiceNumber)}</strong>
          <p class="muted">${escapeHtml(invoice.clientName)} · ${formatMoney(invoice.total, invoice.currency)}</p>
        </div>
        <div class="saved-actions">
          <a href="/api/invoices/${invoice._id}/download" data-download>PDF</a>
          <button class="ghost" type="button" data-delete="${invoice._id}">Delete</button>
        </div>
      `;
      item.querySelector('[data-download]').addEventListener('click', downloadInvoice);
      item.querySelector('[data-delete]').addEventListener('click', deleteInvoice);
      savedList.appendChild(item);
    });
  } catch (error) {
    savedList.innerHTML = `<p class="message">${escapeHtml(error.message)}</p>`;
  }
}

async function downloadInvoice(event) {
  event.preventDefault();
  const url = event.currentTarget.getAttribute('href');
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${state.token}` }
  });

  if (!response.ok) {
    formMessage.textContent = 'Could not download PDF.';
    return;
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = 'invoice.pdf';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

async function deleteInvoice(event) {
  const id = event.currentTarget.dataset.delete;
  await api(`/api/invoices/${id}`, { method: 'DELETE' });
  await loadSavedInvoices();
}

function setMode(mode) {
  state.mode = mode;
  loginMode.classList.toggle('active', mode === 'login');
  registerMode.classList.toggle('active', mode === 'register');
  authName.classList.toggle('hidden', mode !== 'register');
  document.querySelector('#authSubmit').textContent = mode === 'register' ? 'Register' : 'Login';
}

function refreshSession() {
  if (state.user) {
    userLabel.textContent = state.user.name;
    logoutBtn.classList.remove('hidden');
    document.querySelector('#authPanel').classList.add('hidden');
  } else {
    userLabel.textContent = 'Guest mode';
    logoutBtn.classList.add('hidden');
    document.querySelector('#authPanel').classList.remove('hidden');
  }
}

function logout() {
  state.token = '';
  state.user = null;
  localStorage.removeItem('invoiceToken');
  localStorage.removeItem('invoiceUser');
  refreshSession();
  loadSavedInvoices();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  }[char]));
}

document.querySelector('#addItemBtn').addEventListener('click', () => addItem());
document.querySelector('#refreshSavedBtn').addEventListener('click', loadSavedInvoices);
form.addEventListener('input', updatePreview);
form.addEventListener('submit', saveInvoice);
authForm.addEventListener('submit', handleAuth);
loginMode.addEventListener('click', () => setMode('login'));
registerMode.addEventListener('click', () => setMode('register'));
logoutBtn.addEventListener('click', logout);

setInitialValues();
loadSavedInvoices();
