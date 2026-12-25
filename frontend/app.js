'use strict';

// The browser calls relative /api paths; nginx proxies them to the backend.
const API = '/api/items';

const statusEl = document.getElementById('status');
const form = document.getElementById('item-form');
const formTitle = document.getElementById('form-title');
const nameInput = document.getElementById('name');
const descriptionInput = document.getElementById('description');
const submitBtn = document.getElementById('submit-btn');
const cancelBtn = document.getElementById('cancel-btn');
const formError = document.getElementById('form-error');
const itemsEl = document.getElementById('items');
const emptyEl = document.getElementById('empty');

let editingId = null;

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

async function checkHealth() {
  try {
    const health = await api('/health');
    statusEl.textContent = `API connected · storage: ${health.storage}`;
    statusEl.className = 'status ok';
  } catch {
    statusEl.textContent = 'API unreachable — is the backend running?';
    statusEl.className = 'status bad';
  }
}

function renderItems(items) {
  itemsEl.innerHTML = '';
  emptyEl.hidden = items.length > 0;

  for (const item of items) {
    const li = document.createElement('li');

    const text = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = item.name;
    const description = document.createElement('div');
    description.className = 'description';
    description.textContent = item.description || '';
    text.append(name, description);

    const actions = document.createElement('div');
    actions.className = 'row-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'small secondary';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => startEdit(item));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'danger';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => deleteItem(item.id));

    actions.append(editBtn, deleteBtn);
    li.append(text, actions);
    itemsEl.appendChild(li);
  }
}

async function loadItems() {
  try {
    const { items } = await api(API);
    renderItems(items);
  } catch (err) {
    formError.textContent = err.message;
  }
}

function startEdit(item) {
  editingId = item.id;
  nameInput.value = item.name;
  descriptionInput.value = item.description || '';
  formTitle.textContent = `Edit item #${item.id}`;
  submitBtn.textContent = 'Update';
  cancelBtn.hidden = false;
  nameInput.focus();
}

function resetForm() {
  editingId = null;
  form.reset();
  formTitle.textContent = 'Add an item';
  submitBtn.textContent = 'Create';
  cancelBtn.hidden = true;
  formError.textContent = '';
}

async function deleteItem(id) {
  try {
    await api(`${API}/${id}`, { method: 'DELETE' });
    if (editingId === id) resetForm();
    await loadItems();
  } catch (err) {
    formError.textContent = err.message;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  formError.textContent = '';
  const payload = JSON.stringify({
    name: nameInput.value.trim(),
    description: descriptionInput.value.trim(),
  });
  try {
    if (editingId === null) {
      await api(API, { method: 'POST', body: payload });
    } else {
      await api(`${API}/${editingId}`, { method: 'PUT', body: payload });
    }
    resetForm();
    await loadItems();
  } catch (err) {
    formError.textContent = err.message;
  }
});

cancelBtn.addEventListener('click', resetForm);

checkHealth();
loadItems();
