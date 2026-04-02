// ==============================
// Task Manager - Interactive Application
// ==============================
// This file combines both the core functions (which you need to implement)
// and the application setup code (which is provided).
//
// LEARNER REFERENCE - TODO FUNCTIONS TO IMPLEMENT:
// -------------------------------------------------
// Line 28:  showStatus()              - Display status messages using alert
// Line 33:  escapeHtml()              - Escape HTML to prevent XSS attacks
// Line 42:  addTask()                 - Add new task with validation
// Line 48:  completeTask()            - Mark task as completed
// Line 53:  deleteTask()              - Delete task from all data structures
// Line 58:  saveTasksToStorage()      - Save tasks to localStorage
// Line 63:  loadTasksFromStorage()    - Load tasks from localStorage
// Replace file content with improved, consistent implementation


function clearAll(renderCallback, updateCountCallback) {
  tasks = [];
  taskMap.clear();
  taskTitles.clear();
  localStorage.removeItem("tasks");
  renderCallback();
  updateCountCallback();
  showStatus("All tasks cleared successfully.", "success");
}

// ==============================
// Bulk / Import/Export Helpers
// ==============================

function getSelectedTaskIds() {
  return Array.from(document.querySelectorAll(".select-task:checked")).map((cb) => Number(cb.dataset.id));
}

function completeSelected(renderCallback, updateCountCallback) {
  const ids = getSelectedTaskIds();
  if (ids.length === 0) {
    showStatus("No tasks selected.", "info");
    return;
  }
  let changed = false;
  ids.forEach((id) => {
    const t = taskMap.get(id);
    if (t && t.status === "pending") {
      const before = t.status;
      t.status = "completed";
      pushAction({ type: 'complete', id: t.id, previousStatus: before });
      changed = true;
    }
  });
  if (changed) renderCallback();
}

function deleteSelected(renderCallback, updateCountCallback) {
  const ids = new Set(getSelectedTaskIds());
  if (ids.size === 0) {
    showStatus("No tasks selected.", "info");
    return;
  }
  // record items and indices for undo
  const items = [];
  tasks.forEach((t, idx) => {
    if (ids.has(t.id)) {
      items.push({ data: t, _index: idx });
      taskMap.delete(t.id);
      taskTitles.delete(t.title);
    }
  });
  pushAction({ type: 'delete', items });
  tasks = tasks.filter((t) => !ids.has(t.id));
  renderCallback();
  updateCountCallback();
  showStatus("Selected tasks deleted.", "success");
}

function exportTasks() {
  const data = JSON.stringify(tasks, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "tasks-export.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showStatus("Tasks exported.", "success");
}

function importTasksFromFile(file, renderCallback, updateCountCallback) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!Array.isArray(parsed)) throw new Error("Invalid format");
      parsed.forEach((t) => {
        if (typeof t.id !== "number" || typeof t.title !== "string") throw new Error("Invalid task shape");
      });
      tasks = [];
      taskMap.clear();
      taskTitles.clear();
      parsed.forEach((t) => {
        // ensure reminded flag exists
        if (typeof t.reminded === 'undefined') t.reminded = false;
        tasks.push(t);
        taskMap.set(t.id, t);
        taskTitles.add(t.title);
        if (t.id >= taskId) taskId = t.id + 1;
      });
      renderCallback();
      updateCountCallback();
      showStatus("Tasks imported successfully.", "success");
    } catch (err) {
      showStatus("Failed to import tasks: " + err.message, "error");
    }
  };
  reader.readAsText(file);
}

// ==============================
// DOM & UI
// ==============================

// Clean, single implementation
const appName = "Interactive Task Manager";
let tasks = [];
let taskId = 1;
const taskMap = new Map();
const taskTitles = new Set();

function showStatus(message, type = "success") {
  const statusEl = document.getElementById("statusMessage");
  if (!statusEl) return console.log(`${type.toUpperCase()}: ${message}`);
  statusEl.textContent = message;
  statusEl.className = "alert";
  const map = { success: "alert-success", error: "alert-danger", info: "alert-info" };
  statusEl.classList.add(map[type] || "alert-secondary");
  statusEl.style.display = "block";
  if (showStatus._t) clearTimeout(showStatus._t);
  showStatus._t = setTimeout(() => (statusEl.style.display = "none"), 4000);
}

function escapeHtml(text) {
  if (typeof text !== "string") return text;
  const m = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return text.replace(/[&<>"']/g, (c) => m[c]);
}

function addTask(e, taskInput, addTaskError, renderCallback, updateCountCallback) {
  e.preventDefault();
  addTaskError.textContent = "";
  addTaskError.style.display = "none";
  const title = taskInput.value.trim();
  const priority = (document.getElementById("taskPriority") || {}).value || "medium";
  const dueDate = (document.getElementById("taskDueDate") || {}).value || null;
  const recurrence = (document.getElementById("taskRecurrence") || {}).value || 'none';
  const tagsRaw = (document.getElementById('taskTags') || {}).value || '';
  const tags = tagsRaw.split(',').map(s=>s.trim()).filter(Boolean);
  if (!title) {
    addTaskError.textContent = "Task title cannot be empty.";
    addTaskError.style.display = "block";
    taskInput.focus();
    return;
  }
  if (taskTitles.has(title)) {
    addTaskError.textContent = "Task title must be unique.";
    addTaskError.style.display = "block";
    taskInput.focus();
    return;
  }
  const t = { id: taskId++, title, priority, status: "pending", dueDate: dueDate || null, recurrence: recurrence || 'none', subtasks: [], tags };
  tasks.push(t);
  taskMap.set(t.id, t);
  taskTitles.add(title);
  taskInput.value = "";
  if (taskTagsInput) taskTagsInput.value = '';
  renderCallback();
  updateCountCallback();
}

function completeTask(id, render) {
  const t = taskMap.get(id);
  if (!t || t.status !== "pending") return;
  // If task has subtasks and some are incomplete, prevent completing
  if (Array.isArray(t.subtasks) && t.subtasks.some((s) => !s.completed)) {
    showStatus('Complete all subtasks first.', 'info');
    return;
  }
  const prevStatus = t.status;
  t.status = "completed";
  pushAction({ type: 'complete', id: t.id, previousStatus: prevStatus });
  // Handle recurrence: create next occurrence when completed
  if (t.recurrence && t.recurrence !== 'none') {
    const from = t.dueDate ? new Date(t.dueDate) : new Date();
    const next = computeNextDate(t.recurrence, from);
    if (next) {
      const newTask = {
        id: taskId++,
        title: t.title,
        priority: t.priority,
        status: 'pending',
        dueDate: next.toISOString().slice(0,10),
        recurrence: t.recurrence,
        subtasks: t.subtasks ? t.subtasks.map(s=>({id: Date.now()+Math.random(), title: s.title, completed: false})) : []
      };
      tasks.push(newTask);
      taskMap.set(newTask.id, newTask);
      taskTitles.add(newTask.title);
      const last = actionStack[actionStack.length-1];
      if (last && last.type === 'complete' && last.id === t.id) last.createdTaskId = newTask.id;
    }
  }
  render();
}

// Compute next date for recurrence ('daily','weekly','monthly')
function computeNextDate(recurrence, fromDate) {
  if (!recurrence || recurrence === 'none') return null;
  const dt = new Date(fromDate.getTime());
  if (recurrence === 'daily') dt.setDate(dt.getDate() + 1);
  else if (recurrence === 'weekly') dt.setDate(dt.getDate() + 7);
  else if (recurrence === 'monthly') dt.setMonth(dt.getMonth() + 1);
  return dt;
}

// Subtask helpers
function addSubtask(taskId, title) {
  const task = taskMap.get(taskId);
  if (!task) return;
  if (!task.subtasks) task.subtasks = [];
  const sid = Date.now() + Math.floor(Math.random()*1000);
  task.subtasks.push({ id: sid, title, completed: false });
  renderTasks(getFilteredTasks());
}

function toggleSubtask(taskId, subtaskId) {
  const t = taskMap.get(taskId);
  if (!t || !t.subtasks) return;
  const s = t.subtasks.find((x) => x.id === subtaskId);
  if (!s) return;
  s.completed = !s.completed;
  renderTasks(getFilteredTasks());
}

function deleteSubtask(taskId, subtaskId) {
  const t = taskMap.get(taskId);
  if (!t || !t.subtasks) return;
  t.subtasks = t.subtasks.filter((x) => x.id !== subtaskId);
  renderTasks(getFilteredTasks());
}

function openEditPanel(id) {
  const task = taskMap.get(id);
  if (!task) return;
  const item = document.querySelector(`.task-item[data-id="${id}"]`);
  if (!item) return;
  const container = item.querySelector('.flex-grow-1');
  const tagsStr = (task.tags || []).join(', ');
  container.innerHTML = `
    <div class="edit-panel">
      <div class="input-group mb-2">
        <input id="editTitle-${id}" class="form-control form-control-sm" value="${escapeHtml(task.title)}" />
        <select id="editPriority-${id}" class="form-select form-select-sm" style="max-width:120px">
          <option value="high" ${task.priority==='high'?'selected':''}>High</option>
          <option value="medium" ${task.priority==='medium'?'selected':''}>Medium</option>
          <option value="low" ${task.priority==='low'?'selected':''}>Low</option>
        </select>
      </div>
      <div class="d-flex gap-2 mb-2">
        <select id="editStatus-${id}" class="form-select form-select-sm" style="max-width:150px">
          <option value="pending" ${task.status==='pending'?'selected':''}>Pending</option>
          <option value="completed" ${task.status==='completed'?'selected':''}>Completed</option>
        </select>
        <input id="editTags-${id}" class="form-control form-control-sm" placeholder="tags (comma separated)" value="${escapeHtml(tagsStr)}" />
      </div>
      <div class="d-flex gap-2">
        <button id="saveEdit-${id}" class="btn btn-sm btn-primary">Save</button>
        <button id="cancelEdit-${id}" class="btn btn-sm btn-secondary">Cancel</button>
      </div>
    </div>
  `;
  const saveBtn = document.getElementById(`editTitle-${id}`).parentElement.querySelector(`#saveEdit-${id}`) || document.getElementById(`saveEdit-${id}`);
  const cancelBtn = document.getElementById(`cancelEdit-${id}`) || document.getElementById(`cancelEdit-${id}`);
  // wire buttons
  if (saveBtn) saveBtn.addEventListener('click', () => {
    const newTitle = document.getElementById(`editTitle-${id}`).value.trim();
    const newPriority = document.getElementById(`editPriority-${id}`).value;
    const newStatus = document.getElementById(`editStatus-${id}`).value;
    const newTags = (document.getElementById(`editTags-${id}`).value || '').split(',').map(s=>s.trim()).filter(Boolean);
    if (!newTitle) return showStatus('Title cannot be empty.', 'error');
    if (newTitle !== task.title && taskTitles.has(newTitle)) return showStatus('Task title must be unique.', 'error');
    const before = { title: task.title, priority: task.priority, status: task.status, tags: task.tags ? [...task.tags] : [] };
    pushAction({ type: 'edit', id, before });
    taskTitles.delete(task.title);
    task.title = newTitle;
    task.priority = newPriority;
    task.status = newStatus;
    task.tags = newTags;
    taskTitles.add(task.title);
    renderTasks(getFilteredTasks());
  });
  if (cancelBtn) cancelBtn.addEventListener('click', () => renderTasks(getFilteredTasks()));
}

function deleteTask(id, render, updateCount) {
  const t = taskMap.get(id);
  if (!t) return;
  const idx = tasks.findIndex(x=>x.id===id);
  pushAction({ type: 'delete', items: [{ data: t, _index: idx }] });
  tasks = tasks.filter((x) => x.id !== id);
  taskMap.delete(id);
  taskTitles.delete(t.title);
  render();
  updateCount();
}

function saveTasksToStorage() {
  localStorage.setItem("tasks", JSON.stringify(tasks));
  showStatus("Tasks saved successfully.", "success");
}

function loadTasksFromStorage(render, updateCount) {
  const s = localStorage.getItem("tasks");
  if (!s) return showStatus("No saved tasks found in storage.", "info");
  try {
    const parsed = JSON.parse(s);
    if (!Array.isArray(parsed)) throw new Error("Invalid data");
    tasks = [];
    taskMap.clear();
    taskTitles.clear();
    parsed.forEach((x) => {
      if (typeof x.reminded === 'undefined') x.reminded = false;
      tasks.push(x);
      taskMap.set(x.id, x);
      taskTitles.add(x.title);
      if (x.id >= taskId) taskId = x.id + 1;
    });
    render();
    updateCount();
    showStatus("Tasks loaded successfully.", "success");
  } catch (err) {
    showStatus("Failed to load tasks: " + err.message, "error");
  }
}

function clearAll(render, updateCount) {
  tasks = [];
  taskMap.clear();
  taskTitles.clear();
  localStorage.removeItem("tasks");
  render();
  updateCount();
  showStatus("All tasks cleared successfully.", "success");
}


// CSV export/import
function exportCsv() {
  const headers = ['id','title','priority','status','dueDate','recurrence','subtasks'];
  const rows = tasks.map(t => {
    const subt = (t.subtasks && t.subtasks.length) ? JSON.stringify(t.subtasks) : '';
    // Ensure fields are quoted
    return headers.map(h => {
      const v = (h === 'subtasks') ? subt : (t[h] == null ? '' : String(t[h]));
      return `"${v.replace(/"/g,'""')}"`;
    }).join(',');
  });
  const csv = `"${headers.join('","')}"\n${rows.join('\n')}`;
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'tasks-export.csv'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  showStatus('CSV exported.', 'success');
}

function importCsvFile(file, render, updateCount) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const text = e.target.result;
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (lines.length < 1) throw new Error('Empty CSV');
      const header = lines[0].replace(/^"|"$/g,'').split('","');
      const items = [];
      for (let i=1;i<lines.length;i++) {
        const cols = parseCsvLine(lines[i]);
        const obj = {};
        header.forEach((h,idx) => { obj[h]=cols[idx]||''; });
        const subt = obj.subtasks ? JSON.parse(obj.subtasks) : [];
        const idn = Number(obj.id) || (taskId++);
        const task = { id: idn, title: obj.title, priority: obj.priority||'medium', status: obj.status||'pending', dueDate: obj.dueDate||null, recurrence: obj.recurrence||'none', subtasks: subt, tags: [], reminded: false };
        items.push(task);
      }
      // replace current
      tasks = items;
      taskMap.clear(); taskTitles.clear();
      tasks.forEach(t => { taskMap.set(t.id,t); taskTitles.add(t.title); if (t.id>=taskId) taskId = t.id+1; });
      render(); updateCount(); showStatus('CSV imported.', 'success');
    } catch (err) {
      showStatus('Failed to import CSV: '+err.message, 'error');
    }
  };
  reader.readAsText(file);
}

function parseCsvLine(line) {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i=0;i<line.length;i++) {
    const ch = line[i];
    if (ch === '"') { if (inQuotes && line[i+1]==='"') { cur += '"'; i++; } else inQuotes = !inQuotes; }
    else if (ch === ',' && !inQuotes) { cols.push(cur); cur=''; }
    else cur += ch;
  }
  cols.push(cur);
  return cols.map(c => c.replace(/^"|"$/g,''));
}

// DOM
const taskInput = document.getElementById('taskInput');
const addTaskForm = document.getElementById('addTaskForm');
const addTaskError = document.getElementById('addTaskError');
const tasksList = document.getElementById('tasksList');
const taskCount = document.getElementById('taskCount');
const saveBtn = document.getElementById('saveBtn');
const loadBtn = document.getElementById('loadBtn');
const clearBtn = document.getElementById('clearBtn');
const completeSelectedBtn = document.getElementById('completeSelectedBtn');
const deleteSelectedBtn = document.getElementById('deleteSelectedBtn');
const exportBtn = document.getElementById('exportBtn');
const importFileInput = document.getElementById('importFileInput');
const importJsonInput = document.getElementById('importJsonInput');
const taskTagsInput = document.getElementById('taskTags');
const filterStatus = document.getElementById('filterStatus');
const filterPriority = document.getElementById('filterPriority');
const filterTag = document.getElementById('filterTag');
const undoBtn = document.getElementById('undoBtn');
const searchInput = document.getElementById('searchInput');

// Undo / action stack
const actionStack = [];

function pushAction(action) {
  actionStack.push(action);
  if (actionStack.length > 50) actionStack.shift();
  if (undoBtn) undoBtn.disabled = false;
}

function undoLastAction() {
  if (!actionStack.length) return showStatus('Nothing to undo.', 'info');
  const a = actionStack.pop();
  if (undoBtn && actionStack.length === 0) undoBtn.disabled = true;
  try {
    if (a.type === 'delete') {
      // restore items at original indices
      a.items.forEach((it) => {
        const idx = it._index != null ? it._index : tasks.length;
        tasks.splice(idx, 0, it.data);
        taskMap.set(it.data.id, it.data);
        taskTitles.add(it.data.title);
      });
      renderTasks(getFilteredTasks()); updateTaskCount();
      showStatus('Undo delete completed.', 'success');
    } else if (a.type === 'complete') {
      const t = taskMap.get(a.id);
      if (t) t.status = a.previousStatus || 'pending';
      // if completion created a follow-up task, remove it
      if (a.createdTaskId) {
        const idx = tasks.findIndex(x=>x.id===a.createdTaskId);
        if (idx>=0) { const ct = tasks.splice(idx,1)[0]; taskMap.delete(ct.id); taskTitles.delete(ct.title); }
      }
      renderTasks(getFilteredTasks()); updateTaskCount();
      showStatus('Undo complete.', 'success');
    } else if (a.type === 'edit') {
      const t = taskMap.get(a.id);
      if (t) {
        // restore previous
        t.title = a.before.title;
        t.priority = a.before.priority;
        t.status = a.before.status;
        t.tags = a.before.tags || [];
        renderTasks(getFilteredTasks());
        showStatus('Edit undone.', 'success');
      }
    }
  } catch (err) {
    showStatus('Undo failed: '+err.message, 'error');
  }
}

function updateTaskCount() {
  const count = tasks.length;
  taskCount.textContent = `${count} task${count !== 1 ? 's' : ''}`;
}

function renderTasks(filtered = tasks) {
  if (!filtered.length) {
    tasksList.innerHTML = `<div class="empty-state"><i class="bi bi-inbox"></i><p>No tasks available. Add your first task above!</p></div>`;
    return;
  }
  tasksList.innerHTML = filtered
    .map((task) => `
    <div class="task-item ${task.status}" data-id="${task.id}" draggable="true">
      <div class="d-flex justify-content-between align-items-center">
        <div class="d-flex align-items-center">
          <span class="drag-handle me-2" title="Drag to reorder"><i class="bi bi-grip-vertical"></i></span>
          <input type="checkbox" class="form-check-input select-task me-2" data-id="${task.id}" />
          <div class="flex-grow-1">
            <div class="d-flex align-items-center gap-2 mb-1">
              <span class="task-id">#${task.id}</span>
              <span class="task-status status-${task.status}">${task.status}</span>
              <span class="badge ms-2 priority-badge priority-${task.priority}">${task.priority}</span>
              ${task.dueDate ? `<small class="text-muted ms-2">Due: ${escapeHtml(task.dueDate)}</small>` : ''}
              ${task.recurrence && task.recurrence !== 'none' ? `<small class="text-muted ms-2">(${escapeHtml(task.recurrence)})</small>` : ''}
            </div>
            <p class="task-title" data-id="${task.id}">${escapeHtml(task.title)}</p>
            ${Array.isArray(task.tags) && task.tags.length ? `<div class="mt-1">${task.tags.map(tag=>`<span class="badge bg-secondary me-1">${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
            <div class="subtasks">
              ${Array.isArray(task.subtasks) && task.subtasks.length ? task.subtasks.map(s => `
                <div class="subtask-item">
                  <input type="checkbox" class="form-check-input subtask-checkbox me-2" data-task="${task.id}" data-sub="${s.id}" ${s.completed ? 'checked' : ''} />
                  <span class="subtask-title ${s.completed ? 'text-decoration-line-through text-muted' : ''}">${escapeHtml(s.title)}</span>
                  <button class="btn btn-sm btn-link text-danger ms-2 subtask-delete" data-task="${task.id}" data-sub="${s.id}"><i class="bi bi-x"></i></button>
                </div>`).join('') : ''}
              <div class="d-flex mt-2">
                <input class="form-control form-control-sm add-subtask-input me-2" placeholder="Add subtask..." data-task="${task.id}" />
                <button class="btn btn-sm btn-primary add-subtask-btn" data-task="${task.id}">Add</button>
              </div>
            </div>
          </div>
        </div>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-secondary btn-sm edit-btn" data-id="${task.id}"><i class="bi bi-pencil"></i> Edit</button>
          ${task.status === 'pending' ? `<button class="btn btn-success btn-sm complete-btn" data-id="${task.id}"><i class="bi bi-check-lg"></i> Complete</button>` : ''}
          <button class="btn btn-danger btn-sm delete-btn" data-id="${task.id}"><i class="bi bi-trash"></i> Delete</button>
        </div>
      </div>
    </div>
  `)
    .join('');
  attachTaskEventListeners();
}

function attachTaskEventListeners() {
  document.querySelectorAll('.complete-btn').forEach((b) => b.addEventListener('click', () => completeTask(Number(b.dataset.id), () => renderTasks(getFilteredTasks()))));
  document.querySelectorAll('.delete-btn').forEach((b) => b.addEventListener('click', () => deleteTask(Number(b.dataset.id), () => renderTasks(getFilteredTasks()), updateTaskCount)));
  document.querySelectorAll('.edit-btn').forEach((b) => b.addEventListener('click', () => openEditPanel(Number(b.dataset.id))));

  // Drag & drop handlers
  let dragSrcId = null;
  document.querySelectorAll('.task-item').forEach((item) => {
    item.addEventListener('dragstart', (e) => {
      dragSrcId = item.dataset.id;
      item.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    item.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    });
    item.addEventListener('drop', (e) => {
      e.preventDefault();
      const targetId = item.dataset.id;
      if (!dragSrcId || dragSrcId === targetId) return;
      const srcIndex = tasks.findIndex((t) => String(t.id) === String(dragSrcId));
      const dstIndex = tasks.findIndex((t) => String(t.id) === String(targetId));
      if (srcIndex < 0 || dstIndex < 0) return;
      const [moved] = tasks.splice(srcIndex, 1);
      tasks.splice(dstIndex, 0, moved);
      renderTasks(getFilteredTasks());
    });
    item.addEventListener('dragend', () => item.classList.remove('dragging'));
  });

  // Subtask handlers
  document.querySelectorAll('.add-subtask-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = Number(btn.dataset.task);
      const input = document.querySelector(`.add-subtask-input[data-task="${tid}"]`);
      if (!input) return;
      const v = input.value.trim();
      if (!v) return;
      addSubtask(tid, v);
      input.value = '';
    });
  });
  document.querySelectorAll('.subtask-checkbox').forEach((cb) => {
    cb.addEventListener('change', () => {
      const tid = Number(cb.dataset.task);
      const sid = Number(cb.dataset.sub);
      toggleSubtask(tid, sid);
    });
  });
  document.querySelectorAll('.subtask-delete').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = Number(btn.dataset.task);
      const sid = Number(btn.dataset.sub);
      deleteSubtask(tid, sid);
    });
  });

  // Inline title edit
  document.querySelectorAll('.task-title').forEach((el) => {
    el.addEventListener('dblclick', (ev) => {
      const titleEl = ev.currentTarget;
      const id = Number(titleEl.dataset.id);
      titleEl.contentEditable = 'true';
      titleEl.classList.add('editing');
      titleEl.focus();
      document.execCommand('selectAll', false, null);
      document.getSelection().collapseToEnd();
      function finish(save) {
        titleEl.contentEditable = 'false';
        titleEl.classList.remove('editing');
        const newTitle = titleEl.textContent.trim();
        const task = taskMap.get(id);
        if (!task) return;
        if (!save) {
          titleEl.textContent = task.title;
          return;
        }
        if (!newTitle) return showStatus('Title cannot be empty.', 'error');
        if (newTitle !== task.title && taskTitles.has(newTitle)) return showStatus('Task title must be unique.', 'error');
        taskTitles.delete(task.title);
        task.title = newTitle;
        taskTitles.add(task.title);
        renderTasks(getFilteredTasks());
      }
      const onBlur = () => {
        finish(true);
        titleEl.removeEventListener('blur', onBlur);
        titleEl.removeEventListener('keydown', onKey);
      };
      const onKey = (ke) => {
        if (ke.key === 'Enter') {
          ke.preventDefault();
          titleEl.blur();
        } else if (ke.key === 'Escape') {
          ke.preventDefault();
          finish(false);
          titleEl.removeEventListener('blur', onBlur);
          titleEl.removeEventListener('keydown', onKey);
        }
      };
      titleEl.addEventListener('blur', onBlur);
      titleEl.addEventListener('keydown', onKey);
    });
  });
}

function getFilteredTasks() {
  const q = (searchInput && searchInput.value && searchInput.value.trim().toLowerCase()) || '';
  const statusF = (filterStatus && filterStatus.value) || 'all';
  const prioF = (filterPriority && filterPriority.value) || 'all';
  const tagF = (filterTag && filterTag.value && filterTag.value.trim().toLowerCase()) || '';
  return tasks.filter((t) => {
    if (q && !t.title.toLowerCase().includes(q) && !(t.priority && t.priority.toLowerCase().includes(q)) && !(t.status && t.status.toLowerCase().includes(q))) return false;
    if (statusF !== 'all' && t.status !== statusF) return false;
    if (prioF !== 'all' && t.priority !== prioF) return false;
    if (tagF) {
      const tags = (t.tags || []).map(x=>String(x).toLowerCase());
      if (!tags.some(x=>x.includes(tagF))) return false;
    }
    return true;
  });
}

addTaskForm.addEventListener('submit', (e) => addTask(e, taskInput, addTaskError, () => renderTasks(getFilteredTasks()), updateTaskCount));
taskInput.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') addTaskForm.requestSubmit(); });
saveBtn.addEventListener('click', () => saveTasksToStorage());
loadBtn.addEventListener('click', () => loadTasksFromStorage(() => renderTasks(getFilteredTasks()), updateTaskCount));
clearBtn.addEventListener('click', () => clearAll(() => renderTasks(getFilteredTasks()), updateTaskCount));
if (completeSelectedBtn) completeSelectedBtn.addEventListener('click', () => completeSelected(() => renderTasks(getFilteredTasks()), updateTaskCount));
if (deleteSelectedBtn) deleteSelectedBtn.addEventListener('click', () => deleteSelected(() => renderTasks(getFilteredTasks()), updateTaskCount));
if (exportBtn) exportBtn.addEventListener('click', () => exportTasks());
if (importFileInput) importFileInput.addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) importTasksFromFile(f, () => renderTasks(getFilteredTasks()), updateTaskCount); e.target.value = ''; });
if (importJsonInput) importJsonInput.addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) importTasksFromFile(f, () => renderTasks(getFilteredTasks()), updateTaskCount); e.target.value = ''; });
if (searchInput) searchInput.addEventListener('input', () => renderTasks(getFilteredTasks()));
if (filterStatus) filterStatus.addEventListener('change', () => renderTasks(getFilteredTasks()));
if (filterPriority) filterPriority.addEventListener('change', () => renderTasks(getFilteredTasks()));
if (filterTag) filterTag.addEventListener('input', () => renderTasks(getFilteredTasks()));
if (undoBtn) { undoBtn.addEventListener('click', undoLastAction); undoBtn.disabled = true; }

function initApp() { renderTasks(); updateTaskCount(); console.log(`${appName} initialized successfully!`); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp); else initApp();

// Reminders: check every minute for due tasks
function checkReminders() {
  const now = new Date();
  const todayStr = now.toISOString().slice(0,10);
  tasks.forEach(t => {
    if (t && t.dueDate && t.status === 'pending' && !t.reminded) {
      if (t.dueDate <= todayStr) {
        // try Notification API
        if (window.Notification && Notification.permission === 'granted') {
          try { new Notification('Task reminder', { body: t.title }); }
          catch(e) { showStatus('Reminder: ' + t.title, 'info'); }
        } else if (window.Notification && Notification.permission !== 'denied') {
          Notification.requestPermission().then(p => { if (p === 'granted') new Notification('Task reminder', { body: t.title }); else showStatus('Reminder: ' + t.title, 'info'); });
        } else {
          showStatus('Reminder: ' + t.title, 'info');
        }
        t.reminded = true;
      }
    }
  });
}
setInterval(checkReminders, 60 * 1000);
