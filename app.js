(() => {
  "use strict";

  /* ---------- Constants ---------- */

  const STORAGE_KEY = "tasks.v1";
  const THEME_KEY = "tasks.theme";
  const FILTERS = ["all", "active", "completed"];
  const MAX_TEXT = 500;

  const ICONS = {
    pencil:
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    trash:
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
  };

  /* ---------- Elements ---------- */

  const els = {
    form: document.getElementById("new-todo"),
    input: document.getElementById("new-todo-input"),
    list: document.getElementById("todo-list"),
    filters: document.getElementById("filters"),
    count: document.getElementById("items-left"),
    empty: document.getElementById("empty"),
    emptyTitle: document.getElementById("empty-title"),
    emptyText: document.getElementById("empty-text"),
    footer: document.getElementById("app-footer"),
    toggleAll: document.getElementById("toggle-all"),
    clearCompleted: document.getElementById("clear-completed"),
    themeToggle: document.getElementById("theme-toggle"),
    today: document.getElementById("today"),
    themeColor: document.querySelector('meta[name="theme-color"]'),
  };

  const themeMedia =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : null;

  /* ---------- State ---------- */

  let state = loadState();
  let editingId = null;
  let newId = null;
  let dragId = null;

  /* ---------- Utilities ---------- */

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function findTodo(id) {
    return state.todos.find((todo) => todo.id === id) || null;
  }

  function itemNode(id) {
    for (const node of els.list.children) {
      if (node.dataset.id === id) return node;
    }
    return null;
  }

  function shortLabel(text) {
    const compact = text.replace(/\s+/g, " ").trim();
    return compact.length > 48 ? `${compact.slice(0, 47)}…` : compact;
  }

  function checkboxLabel(todo) {
    return todo.done
      ? `Mark "${shortLabel(todo.text)}" as not done`
      : `Mark "${shortLabel(todo.text)}" as done`;
  }

  function isVisible(todo) {
    if (state.filter === "active") return !todo.done;
    if (state.filter === "completed") return todo.done;
    return true;
  }

  function hasKeyboardFocus(el) {
    try {
      return Boolean(el && el.matches && el.matches(":focus-visible"));
    } catch (error) {
      return false;
    }
  }

  function visibleTodos() {
    if (state.filter === "all") return state.todos;
    return state.todos.filter(isVisible);
  }

  /* ---------- Persistence ---------- */

  function loadState() {
    const fallback = { todos: [], filter: "all" };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;

      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.todos)) return fallback;

      const seen = new Set();
      const todos = [];

      for (const item of parsed.todos) {
        if (!item || typeof item.text !== "string") continue;

        const text = item.text.trim().slice(0, MAX_TEXT);
        if (!text) continue;

        let id = typeof item.id === "string" && item.id.trim() ? item.id : uid();
        if (seen.has(id)) id = uid();
        seen.add(id);

        todos.push({
          id,
          text,
          done: Boolean(item.done),
          createdAt: Number(item.createdAt) || Date.now(),
        });
      }

      return {
        todos,
        filter: FILTERS.includes(parsed.filter) ? parsed.filter : "all",
      };
    } catch (error) {
      return fallback;
    }
  }

  function save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ todos: state.todos, filter: state.filter })
      );
    } catch (error) {
      /* Storage can be unavailable (private mode, quota). The app still works. */
    }
  }

  /* ---------- Chrome (counts, filters, empty state) ---------- */

  function updateChrome() {
    const total = state.todos.length;
    const active = state.todos.filter((todo) => !todo.done).length;
    const done = total - active;
    const visible = visibleTodos();

    if (total === 0) {
      els.count.textContent = "No tasks yet";
    } else if (active === 0) {
      els.count.textContent = "All done";
    } else {
      els.count.textContent = `${active} ${active === 1 ? "task" : "tasks"} left`;
    }

    els.toggleAll.checked = total > 0 && active === 0;
    els.toggleAll.indeterminate = done > 0 && active > 0;

    els.footer.hidden = total === 0;
    els.clearCompleted.disabled = done === 0;

    for (const button of els.filters.querySelectorAll("button[data-filter]")) {
      const isActive = button.dataset.filter === state.filter;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    }

    const isEmpty = visible.length === 0;
    els.empty.hidden = !isEmpty;

    if (isEmpty) {
      if (total === 0) {
        els.emptyTitle.textContent = "A clean slate";
        els.emptyText.textContent = "Add your first task above and get moving.";
      } else if (state.filter === "active") {
        els.emptyTitle.textContent = "Nothing left to do";
        els.emptyText.textContent = "Everything is checked off. Enjoy the quiet.";
      } else {
        els.emptyTitle.textContent = "No completed tasks";
        els.emptyText.textContent = "Finished tasks will collect here.";
      }
    }
  }

  /* ---------- Item construction ---------- */

  function iconButton(label, icon, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.title = label;
    button.innerHTML = icon;
    button.addEventListener("click", onClick);
    return button;
  }

  function makeCheckbox(todo) {
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "todo-check";
    checkbox.checked = todo.done;
    checkbox.setAttribute("aria-label", checkboxLabel(todo));

    checkbox.addEventListener("change", () => toggleTodo(todo.id));

    // Keyboard reordering: Alt + Up/Down while a task checkbox is focused.
    checkbox.addEventListener("keydown", (event) => {
      if (!event.altKey) return;
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;

      event.preventDefault();
      moveTodoByOffset(todo.id, event.key === "ArrowUp" ? -1 : 1);
    });

    return checkbox;
  }

  function makeText(todo) {
    const text = document.createElement("span");
    text.className = "todo-text";
    text.textContent = todo.text;
    text.title = "Double-click to edit";
    text.addEventListener("dblclick", () => startEdit(todo.id));
    return text;
  }

  function makeActions(todo) {
    const actions = document.createElement("div");
    actions.className = "todo-actions";

    const label = shortLabel(todo.text);
    const editButton = iconButton(`Edit "${label}"`, ICONS.pencil, () =>
      startEdit(todo.id)
    );
    editButton.dataset.action = "edit";

    const deleteButton = iconButton(`Delete "${label}"`, ICONS.trash, () =>
      removeTodo(todo.id)
    );
    deleteButton.dataset.action = "delete";

    actions.append(editButton, deleteButton);
    return actions;
  }

  function buildItem(todo) {
    const li = document.createElement("li");
    li.className = "todo";
    li.dataset.id = todo.id;
    li.draggable = true;

    if (todo.done) li.classList.add("is-done");
    if (todo.id === newId) {
      li.classList.add("is-new");
      newId = null;
    }

    li.append(makeCheckbox(todo), makeText(todo), makeActions(todo));
    attachDrag(li, todo.id);

    return li;
  }

  function refreshItemLabels(li, todo) {
    const checkbox = li.querySelector(".todo-check");
    if (checkbox) {
      checkbox.checked = todo.done;
      checkbox.setAttribute("aria-label", checkboxLabel(todo));
    }
  }

  /* ---------- Editing ---------- */

  function makeEditInput(todo) {
    const input = document.createElement("input");
    input.type = "text";
    input.className = "todo-edit";
    input.value = todo.text;
    input.maxLength = MAX_TEXT;
    input.setAttribute("aria-label", `Edit "${shortLabel(todo.text)}"`);

    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        commitEdit(todo.id, input.value, { focus: true });
      } else if (event.key === "Escape") {
        event.preventDefault();
        cancelEdit();
      }
    });

    input.addEventListener("blur", () => {
      if (editingId === todo.id) {
        commitEdit(todo.id, input.value, { focus: false });
      }
    });

    return input;
  }

  function finishEditingUI(li, todo, { focus }) {
    const input = li.querySelector(".todo-edit");
    const text = makeText(todo);

    if (input) input.replaceWith(text);
    else if (!li.querySelector(".todo-text")) li.append(text);

    if (!li.querySelector(".todo-actions")) li.append(makeActions(todo));

    li.classList.remove("is-editing");
    li.draggable = true;
    refreshItemLabels(li, todo);

    if (focus) {
      const editButton = li.querySelector('.todo-actions button[data-action="edit"]');
      const checkbox = li.querySelector(".todo-check");
      if (editButton) editButton.focus();
      else if (checkbox) checkbox.focus();
    }
  }

  function commitActiveEdit() {
    if (!editingId) return;

    const id = editingId;
    const li = itemNode(id);
    const input = li && li.querySelector(".todo-edit");

    if (input) {
      commitEdit(id, input.value, { focus: false });
    } else {
      editingId = null;
    }
  }

  function startEdit(id) {
    if (editingId === id) return;
    commitActiveEdit();

    const todo = findTodo(id);
    const li = itemNode(id);
    if (!todo || !li) return;

    editingId = id;
    li.draggable = false;
    li.classList.add("is-editing");

    const text = li.querySelector(".todo-text");
    const actions = li.querySelector(".todo-actions");
    const input = makeEditInput(todo);

    if (text) text.replaceWith(input);
    else li.append(input);
    if (actions) actions.remove();

    queueMicrotask(() => {
      if (!input.isConnected) return;
      input.focus();
      const end = input.value.length;
      input.setSelectionRange(end, end);
    });
  }

  function commitEdit(id, value, { focus = false } = {}) {
    if (editingId !== id) return;

    const todo = findTodo(id);
    const li = itemNode(id);
    editingId = null;

    if (!todo) {
      if (li) li.remove();
      updateChrome();
      return;
    }

    const text = value.trim();

    if (!text) {
      state.todos = state.todos.filter((item) => item.id !== id);
      save();
      if (li) removeItemNode(li, false);
      updateChrome();
      if (focus) els.input.focus();
      return;
    }

    todo.text = text;
    save();

    if (li) finishEditingUI(li, todo, { focus });
    updateChrome();
  }

  function cancelEdit() {
    const id = editingId;
    if (!id) return;

    editingId = null;

    const todo = findTodo(id);
    const li = itemNode(id);

    if (!todo || !li) {
      updateChrome();
      return;
    }

    finishEditingUI(li, todo, { focus: true });
  }

  /* ---------- Item actions ---------- */

  function addTodo(text) {
    commitActiveEdit();

    const todo = {
      id: uid(),
      text,
      done: false,
      createdAt: Date.now(),
    };

    state.todos.unshift(todo);
    newId = todo.id;

    // A completed-only view would hide the task that was just added, so the
    // filter has to widen to "all". That also means the list needs a full
    // rebuild to bring the previously hidden active tasks back into view.
    const wasCompletedOnly = state.filter === "completed";
    if (wasCompletedOnly) state.filter = "all";

    save();

    if (wasCompletedOnly) {
      render();
      return;
    }

    els.list.prepend(buildItem(todo));
    updateChrome();
  }

  function toggleTodo(id) {
    const todo = findTodo(id);
    if (!todo) return;

    todo.done = !todo.done;
    save();

    const li = itemNode(id);
    if (li) {
      li.classList.toggle("is-done", todo.done);
      refreshItemLabels(li, todo);

      if (!isVisible(todo)) {
        const active = document.activeElement;
        removeItemNode(
          li,
          Boolean(active && li.contains(active) && hasKeyboardFocus(active))
        );
      }
    }

    updateChrome();
  }

  function removeTodo(id) {
    const li = itemNode(id);
    const active = document.activeElement;
    const hadKeyboardFocus = Boolean(
      li && active && li.contains(active) && hasKeyboardFocus(active)
    );

    state.todos = state.todos.filter((item) => item.id !== id);
    if (editingId === id) editingId = null;
    save();

    if (li) removeItemNode(li, hadKeyboardFocus);
    updateChrome();
  }

  function removeItemNode(li, moveFocus) {
    const neighbour = li.nextElementSibling || li.previousElementSibling;
    li.remove();

    if (!moveFocus) return;

    const nextCheckbox = neighbour && neighbour.querySelector(".todo-check");
    if (nextCheckbox) nextCheckbox.focus();
    else els.input.focus();
  }

  function moveTodo(id, targetId, after) {
    const from = state.todos.findIndex((item) => item.id === id);
    if (from === -1) return;

    const [moved] = state.todos.splice(from, 1);
    const to = state.todos.findIndex((item) => item.id === targetId);

    if (to === -1) {
      state.todos.splice(from, 0, moved);
      return;
    }

    state.todos.splice(to + (after ? 1 : 0), 0, moved);
  }

  function moveTodoByOffset(id, offset) {
    const visible = visibleTodos();
    const index = visible.findIndex((todo) => todo.id === id);
    const neighbour = visible[index + offset];
    if (index === -1 || !neighbour) return;

    moveTodo(id, neighbour.id, offset > 0);
    save();
    render();

    const moved = itemNode(id);
    const checkbox = moved && moved.querySelector(".todo-check");
    if (checkbox) checkbox.focus();
  }

  /* ---------- Drag & drop ---------- */

  function clearDragTargets() {
    for (const item of els.list.querySelectorAll(".drop-before, .drop-after")) {
      item.classList.remove("drop-before", "drop-after");
    }
  }

  function attachDrag(li, id) {
    li.addEventListener("dragstart", (event) => {
      commitActiveEdit();

      dragId = id;
      li.classList.add("is-dragging");

      if (!event.dataTransfer) return;
      event.dataTransfer.effectAllowed = "move";
      try {
        event.dataTransfer.setData("text/plain", id);
      } catch (error) {
        /* Some browsers restrict setData; dragging still works. */
      }
    });

    li.addEventListener("dragend", () => {
      dragId = null;
      li.classList.remove("is-dragging");
      clearDragTargets();
    });

    li.addEventListener("dragover", (event) => {
      if (!dragId || dragId === id) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";

      const rect = li.getBoundingClientRect();
      const after = event.clientY > rect.top + rect.height / 2;

      clearDragTargets();
      li.classList.add(after ? "drop-after" : "drop-before");
    });

    li.addEventListener("dragleave", (event) => {
      if (event.target === li) {
        li.classList.remove("drop-before", "drop-after");
      }
    });

    li.addEventListener("drop", (event) => {
      if (!dragId || dragId === id) return;
      event.preventDefault();

      const rect = li.getBoundingClientRect();
      const after = event.clientY > rect.top + rect.height / 2;

      moveTodo(dragId, id, after);
      dragId = null;
      clearDragTargets();
      save();
      render();
    });
  }

  /* ---------- Rendering ---------- */

  function render() {
    editingId = null;
    els.list.replaceChildren(...visibleTodos().map(buildItem));
    updateChrome();
  }

  function setFilter(filter) {
    if (!FILTERS.includes(filter) || state.filter === filter) return;

    commitActiveEdit();
    state.filter = filter;
    save();
    render();
  }

  /* ---------- Theme ---------- */

  function storedTheme() {
    try {
      const value = localStorage.getItem(THEME_KEY);
      return value === "dark" || value === "light" ? value : null;
    } catch (error) {
      return null;
    }
  }

  function updateThemeColor() {
    if (!els.themeColor) return;

    const isDark = document.documentElement.dataset.theme === "dark";
    let color = "";
    try {
      color = getComputedStyle(document.documentElement)
        .getPropertyValue("--bg")
        .trim();
    } catch (error) {
      color = "";
    }

    els.themeColor.setAttribute(
      "content",
      color || (isDark ? "#0f0f15" : "#f3f3f8")
    );
  }

  function updateThemeLabel() {
    const isDark = document.documentElement.dataset.theme === "dark";
    const label = isDark ? "Switch to light theme" : "Switch to dark theme";
    els.themeToggle.setAttribute("aria-label", label);
    els.themeToggle.title = label;
  }

  function applyTheme(theme, { persist = false } = {}) {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;

    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch (error) {
        /* Ignore unavailable storage. */
      }
    }

    updateThemeLabel();
    updateThemeColor();
  }

  /* ---------- Date ---------- */

  function refreshDate() {
    try {
      els.today.textContent = new Date().toLocaleDateString(undefined, {
        weekday: "long",
        month: "short",
        day: "numeric",
      });
    } catch (error) {
      els.today.textContent = "Today";
    }
  }

  function scheduleDateRefresh() {
    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1
    );

    window.setTimeout(() => {
      refreshDate();
      scheduleDateRefresh();
    }, nextMidnight.getTime() - now.getTime() + 1000);
  }

  /* ---------- Events ---------- */

  els.form.addEventListener("submit", (event) => {
    event.preventDefault();

    const text = els.input.value.trim().slice(0, MAX_TEXT);
    if (!text) {
      els.input.focus();
      return;
    }

    els.input.value = "";
    addTodo(text);
    els.input.focus();
  });

  els.input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      els.input.value = "";
    }
  });

  els.filters.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-filter]");
    if (button) setFilter(button.dataset.filter);
  });

  els.toggleAll.addEventListener("change", () => {
    commitActiveEdit();

    const markDone = els.toggleAll.checked;
    state.todos = state.todos.map((todo) => ({ ...todo, done: markDone }));
    save();
    render();
  });

  els.clearCompleted.addEventListener("click", () => {
    commitActiveEdit();

    state.todos = state.todos.filter((todo) => !todo.done);
    save();
    render();
  });

  els.themeToggle.addEventListener("click", () => {
    const isDark = document.documentElement.dataset.theme === "dark";
    applyTheme(isDark ? "light" : "dark", { persist: true });
  });

  if (themeMedia) {
    const onSystemThemeChange = (event) => {
      if (storedTheme()) return;
      applyTheme(event.matches ? "dark" : "light");
    };

    if (typeof themeMedia.addEventListener === "function") {
      themeMedia.addEventListener("change", onSystemThemeChange);
    } else if (typeof themeMedia.addListener === "function") {
      themeMedia.addListener(onSystemThemeChange);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshDate();
  });

  // Press "/" anywhere outside a field to jump to the composer.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;

    const tag = document.activeElement && document.activeElement.tagName;
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      (document.activeElement && document.activeElement.isContentEditable)
    ) {
      return;
    }

    event.preventDefault();
    els.input.focus();
  });

  /* ---------- Init ---------- */

  refreshDate();
  scheduleDateRefresh();
  updateThemeLabel();
  updateThemeColor();
  render();
})();
