(() => {
  'use strict';

  const API_TASKS = 'api/tasks.php';
  const API_CATEGORIES = 'api/categories.php';

  const state = {
    tasks: [],
    categories: [],
    filters: {
      q: '',
      status: 'all',
      category_id: 'all',
      sort: 'newest',
    },
    pendingDeleteId: null,
    lastFocusedElement: null,
  };

  // Elemen DOM utama
  const el = {
    totalCount: document.getElementById('totalCount'),
    activeCount: document.getElementById('activeCount'),
    completedCount: document.getElementById('completedCount'),

    createTaskForm: document.getElementById('createTaskForm'),
    taskTitle: document.getElementById('taskTitle'),
    taskCategory: document.getElementById('taskCategory'),
    taskPriority: document.getElementById('taskPriority'),
    taskDueDate: document.getElementById('taskDueDate'),
    taskNotes: document.getElementById('taskNotes'),
    submitTaskBtn: document.getElementById('submitTaskBtn'),
    formFeedback: document.getElementById('formFeedback'),

    createCategoryForm: document.getElementById('createCategoryForm'),
    newCategoryName: document.getElementById('newCategoryName'),
    submitCategoryBtn: document.getElementById('submitCategoryBtn'),
    categoryFeedback: document.getElementById('categoryFeedback'),

    searchInput: document.getElementById('searchInput'),
    filterStatus: document.getElementById('filterStatus'),
    filterCategory: document.getElementById('filterCategory'),
    sortBy: document.getElementById('sortBy'),

    loadingState: document.getElementById('loadingState'),
    errorState: document.getElementById('errorState'),
    errorMessage: document.getElementById('errorMessage'),
    retryBtn: document.getElementById('retryBtn'),
    emptyState: document.getElementById('emptyState'),
    emptyTitle: document.getElementById('emptyTitle'),
    emptyDesc: document.getElementById('emptyDesc'),
    resetFilterBtn: document.getElementById('resetFilterBtn'),
    taskList: document.getElementById('taskList'),

    editModal: document.getElementById('editModal'),
    editTaskForm: document.getElementById('editTaskForm'),
    editTaskId: document.getElementById('editTaskId'),
    editTaskTitle: document.getElementById('editTaskTitle'),
    editTaskCategory: document.getElementById('editTaskCategory'),
    editTaskPriority: document.getElementById('editTaskPriority'),
    editTaskDueDate: document.getElementById('editTaskDueDate'),
    editTaskNotes: document.getElementById('editTaskNotes'),
    editTaskCompleted: document.getElementById('editTaskCompleted'),
    editFormFeedback: document.getElementById('editFormFeedback'),
    saveEditBtn: document.getElementById('saveEditBtn'),
    cancelEditBtn: document.getElementById('cancelEditBtn'),
    closeEditModalBtn: document.getElementById('closeEditModalBtn'),

    deleteModal: document.getElementById('deleteModal'),
    deleteTaskTitlePreview: document.getElementById('deleteTaskTitlePreview'),
    confirmDeleteBtn: document.getElementById('confirmDeleteBtn'),
    cancelDeleteBtn: document.getElementById('cancelDeleteBtn'),
    closeDeleteModalBtn: document.getElementById('closeDeleteModalBtn'),
  };

  function showFeedback(node, message, isError) {
    node.textContent = message;
    node.className = 'form-feedback ' + (isError ? 'is-error' : 'is-success');
    node.hidden = false;
  }

  function clearFeedback(node) {
    node.textContent = '';
    node.hidden = true;
  }

  async function requestJson(url, options = {}) {
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });

    let data = null;
    try {
      data = await response.json();
    } catch (_) {
      throw new Error('Server mengembalikan respons yang tidak dapat dibaca.');
    }

    if (!response.ok || !data || data.success === false) {
      const msg = (data && data.message) ? data.message : 'Permintaan gagal diproses.';
      throw new Error(msg);
    }

    return data;
  }

  function formatDateDisplay(isoDate) {
    if (!isoDate) return '';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function setListViewMode(mode, errorText = '') {
    el.loadingState.hidden = mode !== 'loading';
    el.errorState.hidden = mode !== 'error';
    el.emptyState.hidden = mode !== 'empty';
    el.taskList.hidden = mode !== 'list';

    if (mode === 'error' && errorText) {
      el.errorMessage.textContent = errorText;
    }
  }

  function hasActiveFilters() {
    return (
      state.filters.q.trim() !== '' ||
      state.filters.status !== 'all' ||
      state.filters.category_id !== 'all'
    );
  }

  function populateCategorySelects() {
    const selectedCreate = el.taskCategory.value;
    const selectedFilter = el.filterCategory.value;
    const selectedEdit = el.editTaskCategory.value;

    el.taskCategory.innerHTML = '';
    el.editTaskCategory.innerHTML = '';
    el.filterCategory.innerHTML = '<option value="all">Semua Kategori</option>';

    if (state.categories.length === 0) {
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent = 'Belum ada kategori';
      el.taskCategory.appendChild(emptyOpt);
      return;
    }

    state.categories.forEach((cat) => {
      const idStr = String(cat.id);

      const optCreate = document.createElement('option');
      optCreate.value = idStr;
      optCreate.textContent = cat.name;
      el.taskCategory.appendChild(optCreate);

      const optEdit = document.createElement('option');
      optEdit.value = idStr;
      optEdit.textContent = cat.name;
      el.editTaskCategory.appendChild(optEdit);

      const optFilter = document.createElement('option');
      optFilter.value = idStr;
      optFilter.textContent = `${cat.name} (${cat.task_count})`;
      el.filterCategory.appendChild(optFilter);
    });

    if (selectedCreate && state.categories.some((c) => String(c.id) === selectedCreate)) {
      el.taskCategory.value = selectedCreate;
    }
    if (selectedEdit && state.categories.some((c) => String(c.id) === selectedEdit)) {
      el.editTaskCategory.value = selectedEdit;
    }
    if (selectedFilter && (selectedFilter === 'all' || state.categories.some((c) => String(c.id) === selectedFilter))) {
      el.filterCategory.value = selectedFilter;
    }
  }

  function renderTasks() {
    el.taskList.innerHTML = '';

    if (state.tasks.length === 0) {
      const filtering = hasActiveFilters();
      el.emptyTitle.textContent = filtering
        ? 'Tidak ada tugas yang cocok'
        : 'Belum ada tugas tersimpan';
      el.emptyDesc.textContent = filtering
        ? 'Ubah kata kunci pencarian atau filter status untuk melihat tugas lainnya.'
        : 'Gunakan formulir di samping untuk menambahkan tugas pertama Anda.';
      el.resetFilterBtn.hidden = !filtering;
      setListViewMode('empty');
      return;
    }

    const fragment = document.createDocumentFragment();

    state.tasks.forEach((task) => {
      const li = document.createElement('li');
      li.className = 'task-item';
      if (task.is_completed) {
        li.classList.add('is-completed');
      }
      if (task.priority_code === 'high') {
        li.classList.add('is-high-priority');
      }

      const mainDiv = document.createElement('div');
      mainDiv.className = 'task-main';

      const checkLabel = document.createElement('label');
      checkLabel.className = 'task-check-wrap';
      checkLabel.setAttribute('for', `check-task-${task.id}`);

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = `check-task-${task.id}`;
      checkbox.className = 'task-checkbox';
      checkbox.checked = Boolean(task.is_completed);
      checkbox.setAttribute('aria-label', `Tandai "${task.title}" selesai`);
      checkbox.addEventListener('change', () => handleToggleComplete(task.id, checkbox.checked));

      checkLabel.appendChild(checkbox);

      const contentDiv = document.createElement('div');
      contentDiv.className = 'task-content';

      const titleEl = document.createElement('p');
      titleEl.className = 'task-title';
      titleEl.textContent = task.title;
      contentDiv.appendChild(titleEl);

      if (task.notes) {
        const notesEl = document.createElement('p');
        notesEl.className = 'task-notes';
        notesEl.textContent = task.notes;
        contentDiv.appendChild(notesEl);
      }

      const metaDiv = document.createElement('div');
      metaDiv.className = 'task-meta';

      const catTag = document.createElement('span');
      catTag.className = 'meta-tag';
      catTag.textContent = task.category_name;
      metaDiv.appendChild(catTag);

      const prioTag = document.createElement('span');
      prioTag.className = `meta-tag meta-priority-${task.priority_code}`;
      prioTag.textContent = `Prioritas: ${task.priority_label}`;
      metaDiv.appendChild(prioTag);

      if (task.due_date) {
        const dateTag = document.createElement('span');
        dateTag.className = 'meta-tag meta-date';
        dateTag.textContent = `Tenggat: ${formatDateDisplay(task.due_date)}`;
        metaDiv.appendChild(dateTag);
      }

      contentDiv.appendChild(metaDiv);
      mainDiv.appendChild(checkLabel);
      mainDiv.appendChild(contentDiv);

      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'task-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-secondary btn-sm';
      editBtn.textContent = 'Ubah';
      editBtn.setAttribute('aria-label', `Ubah tugas ${task.title}`);
      editBtn.addEventListener('click', () => openEditModal(task, editBtn));

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn btn-secondary btn-sm';
      deleteBtn.textContent = 'Hapus';
      deleteBtn.setAttribute('aria-label', `Hapus tugas ${task.title}`);
      deleteBtn.addEventListener('click', () => openDeleteModal(task, deleteBtn));

      actionsDiv.appendChild(editBtn);
      actionsDiv.appendChild(deleteBtn);

      li.appendChild(mainDiv);
      li.appendChild(actionsDiv);
      fragment.appendChild(li);
    });

    el.taskList.appendChild(fragment);
    setListViewMode('list');
  }

  async function loadCategories() {
    const res = await requestJson(API_CATEGORIES);
    state.categories = Array.isArray(res.data) ? res.data : [];
    populateCategorySelects();
  }

  async function loadTasks() {
    setListViewMode('loading');

    const params = new URLSearchParams({
      q: state.filters.q.trim(),
      status: state.filters.status,
      category_id: state.filters.category_id,
      sort: state.filters.sort,
    });

    try {
      const res = await requestJson(`${API_TASKS}?${params.toString()}`);
      const payload = res.data || {};
      state.tasks = Array.isArray(payload.tasks) ? payload.tasks : [];

      const summary = payload.summary || { total: 0, active: 0, completed: 0 };
      el.totalCount.textContent = String(summary.total ?? 0);
      el.activeCount.textContent = String(summary.active ?? 0);
      el.completedCount.textContent = String(summary.completed ?? 0);

      renderTasks();
    } catch (err) {
      setListViewMode('error', err.message || 'Gagal memuat daftar tugas.');
    }
  }

  async function refreshAll() {
    setListViewMode('loading');
    try {
      await loadCategories();
      await loadTasks();
    } catch (err) {
      setListViewMode('error', err.message || 'Gagal terhubung ke server.');
    }
  }

  async function handleCreateTask(event) {
    event.preventDefault();
    clearFeedback(el.formFeedback);

    const title = el.taskTitle.value.trim();
    const categoryId = Number(el.taskCategory.value);
    const priorityId = Number(el.taskPriority.value);
    const dueDate = el.taskDueDate.value.trim();
    const notes = el.taskNotes.value.trim();

    if (!title) {
      showFeedback(el.formFeedback, 'Judul tugas wajib diisi.', true);
      el.taskTitle.focus();
      return;
    }

    if (!categoryId) {
      showFeedback(el.formFeedback, 'Pilih kategori tugas terlebih dahulu.', true);
      el.taskCategory.focus();
      return;
    }

    el.submitTaskBtn.disabled = true;
    try {
      await requestJson(API_TASKS, {
        method: 'POST',
        body: JSON.stringify({
          title,
          category_id: categoryId,
          priority_id: priorityId,
          due_date: dueDate || null,
          notes,
        }),
      });

      el.createTaskForm.reset();
      el.taskPriority.value = '2';
      showFeedback(el.formFeedback, 'Tugas baru berhasil disimpan.', false);
      await loadCategories();
      await loadTasks();
    } catch (err) {
      showFeedback(el.formFeedback, err.message, true);
    } finally {
      el.submitTaskBtn.disabled = false;
    }
  }

  async function handleCreateCategory(event) {
    event.preventDefault();
    clearFeedback(el.categoryFeedback);

    const name = el.newCategoryName.value.trim();
    if (!name) {
      showFeedback(el.categoryFeedback, 'Nama kategori wajib diisi.', true);
      el.newCategoryName.focus();
      return;
    }

    el.submitCategoryBtn.disabled = true;
    try {
      const res = await requestJson(API_CATEGORIES, {
        method: 'POST',
        body: JSON.stringify({ name }),
      });

      el.newCategoryName.value = '';
      showFeedback(el.categoryFeedback, 'Kategori berhasil ditambahkan.', false);
      await loadCategories();
      if (res.data && res.data.id) {
        el.taskCategory.value = String(res.data.id);
      }
    } catch (err) {
      showFeedback(el.categoryFeedback, err.message, true);
    } finally {
      el.submitCategoryBtn.disabled = false;
    }
  }

  async function handleToggleComplete(taskId, isCompleted) {
    try {
      await requestJson(`${API_TASKS}?id=${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ id: taskId, is_completed: isCompleted }),
      });
      await loadTasks();
    } catch (err) {
      setListViewMode('error', err.message || 'Gagal memperbarui status tugas.');
    }
  }

  function openEditModal(task, triggerEl) {
    state.lastFocusedElement = triggerEl || document.activeElement;
    clearFeedback(el.editFormFeedback);

    el.editTaskId.value = String(task.id);
    el.editTaskTitle.value = task.title;
    el.editTaskCategory.value = String(task.category_id);
    el.editTaskPriority.value = String(task.priority_id);
    el.editTaskDueDate.value = task.due_date || '';
    el.editTaskNotes.value = task.notes || '';
    el.editTaskCompleted.checked = Boolean(task.is_completed);

    el.editModal.hidden = false;
    el.editTaskTitle.focus();
  }

  function closeEditModal() {
    el.editModal.hidden = true;
    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === 'function') {
      state.lastFocusedElement.focus();
    }
  }

  async function handleUpdateTask(event) {
    event.preventDefault();
    clearFeedback(el.editFormFeedback);

    const id = Number(el.editTaskId.value);
    const title = el.editTaskTitle.value.trim();
    const categoryId = Number(el.editTaskCategory.value);
    const priorityId = Number(el.editTaskPriority.value);
    const dueDate = el.editTaskDueDate.value.trim();
    const notes = el.editTaskNotes.value.trim();
    const isCompleted = el.editTaskCompleted.checked;

    if (!title) {
      showFeedback(el.editFormFeedback, 'Judul tugas tidak boleh kosong.', true);
      el.editTaskTitle.focus();
      return;
    }

    el.saveEditBtn.disabled = true;
    try {
      await requestJson(`${API_TASKS}?id=${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          id,
          title,
          category_id: categoryId,
          priority_id: priorityId,
          due_date: dueDate || null,
          notes,
          is_completed: isCompleted,
        }),
      });

      closeEditModal();
      await loadCategories();
      await loadTasks();
    } catch (err) {
      showFeedback(el.editFormFeedback, err.message, true);
    } finally {
      el.saveEditBtn.disabled = false;
    }
  }

  function openDeleteModal(task, triggerEl) {
    state.lastFocusedElement = triggerEl || document.activeElement;
    state.pendingDeleteId = task.id;
    el.deleteTaskTitlePreview.textContent = `"${task.title}"`;
    el.deleteModal.hidden = false;
    el.confirmDeleteBtn.focus();
  }

  function closeDeleteModal() {
    state.pendingDeleteId = null;
    el.deleteModal.hidden = true;
    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === 'function') {
      state.lastFocusedElement.focus();
    }
  }

  async function handleConfirmDelete() {
    if (!state.pendingDeleteId) return;

    const id = state.pendingDeleteId;
    el.confirmDeleteBtn.disabled = true;

    try {
      await requestJson(`${API_TASKS}?id=${id}`, {
        method: 'DELETE',
        body: JSON.stringify({ id }),
      });

      closeDeleteModal();
      await loadCategories();
      await loadTasks();
    } catch (err) {
      closeDeleteModal();
      setListViewMode('error', err.message || 'Gagal menghapus tugas.');
    } finally {
      el.confirmDeleteBtn.disabled = false;
    }
  }

  function debounce(fn, delay) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  function bindEvents() {
    el.createTaskForm.addEventListener('submit', handleCreateTask);
    el.createCategoryForm.addEventListener('submit', handleCreateCategory);
    el.editTaskForm.addEventListener('submit', handleUpdateTask);

    el.retryBtn.addEventListener('click', refreshAll);

    el.resetFilterBtn.addEventListener('click', () => {
      state.filters.q = '';
      state.filters.status = 'all';
      state.filters.category_id = 'all';
      el.searchInput.value = '';
      el.filterStatus.value = 'all';
      el.filterCategory.value = 'all';
      loadTasks();
    });

    el.searchInput.addEventListener('input', debounce((e) => {
      state.filters.q = e.target.value;
      loadTasks();
    }, 250));

    el.filterStatus.addEventListener('change', (e) => {
      state.filters.status = e.target.value;
      loadTasks();
    });

    el.filterCategory.addEventListener('change', (e) => {
      state.filters.category_id = e.target.value;
      loadTasks();
    });

    el.sortBy.addEventListener('change', (e) => {
      state.filters.sort = e.target.value;
      loadTasks();
    });

    el.cancelEditBtn.addEventListener('click', closeEditModal);
    el.closeEditModalBtn.addEventListener('click', closeEditModal);
    el.editModal.addEventListener('click', (e) => {
      if (e.target === el.editModal) closeEditModal();
    });

    el.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    el.closeDeleteModalBtn.addEventListener('click', closeDeleteModal);
    el.confirmDeleteBtn.addEventListener('click', handleConfirmDelete);
    el.deleteModal.addEventListener('click', (e) => {
      if (e.target === el.deleteModal) closeDeleteModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!el.editModal.hidden) closeEditModal();
        if (!el.deleteModal.hidden) closeDeleteModal();
      }
    });
  }

  bindEvents();
  refreshAll();
})();
