(() => {
  "use strict";

  const STORAGE_KEY = "custom_desktop_workspace_v1";
  const NOTE_COLORS = ["amber", "mint", "sky", "rose", "violet"];
  const FONT_SCALES = { sm: 0.9, md: 1, lg: 1.12 };

  const desktopEl = document.getElementById("desktop");
  const settingsBackdrop = document.getElementById("settings-backdrop");
  const toastEl = document.getElementById("toast");
  const toastMessage = document.getElementById("toast-message");
  const toastUndo = document.getElementById("toast-undo");

  let topZ = 10;
  let toastTimer = null;
  let lastDeletedNote = null;
  let calendarCursor = new Date();
  let saveNoteTimer = null;

  function createDefaultState() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rightColX = Math.max(360, vw - 350);

    return {
      settings: {
        theme: "slate",
        clockFormat: "24",
        opacity: 85,
        fontSize: "md",
        showNotes: true,
        hideAll: false,
      },
      widgets: {
        clock: {
          x: 28,
          y: 28,
          width: 310,
          height: 155,
          isVisible: true,
          zIndex: 2,
        },
        calendar: {
          x: rightColX,
          y: 28,
          width: 320,
          height: 310,
          isVisible: true,
          zIndex: 3,
        },
        todo: {
          x: rightColX,
          y: Math.max(358, vh - 360),
          width: 320,
          height: 270,
          isVisible: true,
          zIndex: 4,
        },
      },
      notes: [
        {
          id: uid("note"),
          title: "Selamat Datang",
          content:
            "• Geser header widget untuk memindahkan posisi.\n• Tarik sudut kanan bawah untuk mengubah ukuran.\n• Semua perubahan tersimpan otomatis secara lokal.",
          color: "amber",
          x: 28,
          y: 205,
          width: 280,
          height: 210,
          zIndex: 5,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      tasks: [
        {
          id: uid("task"),
          title: "Coba tambah atau selesaikan tugas ini",
          isCompleted: false,
          createdAt: new Date().toISOString(),
        },
        {
          id: uid("task"),
          title: "Atur tema & transparansi di menu Pengaturan",
          isCompleted: true,
          createdAt: new Date().toISOString(),
        },
      ],
    };
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.settings || !parsed.widgets) {
        return createDefaultState();
      }
      return parsed;
    } catch (err) {
      showToast("Gagal memuat data lokal. Menggunakan pengaturan awal.");
      return createDefaultState();
    }
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      showToast("Gagal menyimpan perubahan ke penyimpanan lokal.");
    }
  }

  function showToast(message, undoHandler = null) {
    toastMessage.textContent = message;
    if (undoHandler) {
      toastUndo.hidden = false;
      toastUndo.onclick = () => {
        undoHandler();
        hideToast();
      };
    } else {
      toastUndo.hidden = true;
      toastUndo.onclick = null;
    }
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undoHandler ? 5000 : 3000);
  }

  function hideToast() {
    toastEl.hidden = true;
    clearTimeout(toastTimer);
  }

  // Apply settings to DOM
  function applySettings() {
    const { theme, opacity, fontSize, clockFormat, showNotes, hideAll } = state.settings;
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.setProperty("--widget-opacity", (opacity / 100).toFixed(2));
    document.documentElement.style.setProperty("--font-scale", String(FONT_SCALES[fontSize] || 1));

    // Clock format button & segmented controls
    document.getElementById("toggle-clock-format").textContent = `${clockFormat}H`;
    document.querySelectorAll("[data-clock-format]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.clockFormat === clockFormat);
    });
    document.querySelectorAll("[data-theme-option]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.themeOption === theme);
    });
    document.querySelectorAll("[data-font-size]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.fontSize === fontSize);
    });

    const opacitySlider = document.getElementById("setting-opacity");
    opacitySlider.value = String(opacity);
    document.getElementById("opacity-value").textContent = `${opacity}%`;

    // Visibility checkboxes
    ["clock", "calendar", "todo"].forEach((id) => {
      const cb = document.querySelector(`[data-setting-visible="${id}"]`);
      if (cb) cb.checked = !!state.widgets[id].isVisible;
      const el = document.getElementById(`widget-${id}`);
      if (el) {
        const visible = !hideAll && state.widgets[id].isVisible;
        el.classList.toggle("is-hidden", !visible);
      }
    });

    const notesCb = document.getElementById("setting-show-notes");
    if (notesCb) notesCb.checked = !!showNotes;
    document.querySelectorAll(".widget-note").forEach((el) => {
      el.classList.toggle("is-hidden", hideAll || !showNotes);
    });

    // Dock toggle all button
    const toggleAllBtn = document.getElementById("btn-toggle-all");
    toggleAllBtn.setAttribute("aria-pressed", String(hideAll));
    document.getElementById("toggle-all-label").textContent = hideAll ? "Tampilkan" : "Sembunyikan";
    document.getElementById("toggle-all-icon").textContent = hideAll ? "○" : "◉";
  }

  // Position & size helpers
  function clampBox(x, y, width, height) {
    const maxW = Math.max(220, window.innerWidth - 16);
    const maxH = Math.max(140, window.innerHeight - 70);
    const w = Math.min(Math.max(210, width), maxW);
    const h = Math.min(Math.max(130, height), maxH);
    const clampedX = Math.min(Math.max(0, x), Math.max(0, window.innerWidth - 80));
    const clampedY = Math.min(Math.max(0, y), Math.max(0, window.innerHeight - 80));
    return { x: clampedX, y: clampedY, width: w, height: h };
  }

  function applyBox(el, box) {
    const c = clampBox(box.x, box.y, box.width, box.height);
    el.style.left = `${c.x}px`;
    el.style.top = `${c.y}px`;
    el.style.width = `${c.width}px`;
    el.style.height = `${c.height}px`;
    if (box.zIndex) {
      el.style.zIndex = String(box.zIndex);
      if (box.zIndex > topZ) topZ = box.zIndex;
    }
  }

  function bringToFront(el, model) {
    topZ += 1;
    el.style.zIndex = String(topZ);
    if (model) {
      model.zIndex = topZ;
      saveState();
    }
  }

  // Drag & Resize wiring
  function makeInteractive(el, getModel) {
    const dragHandle = el.querySelector("[data-drag-handle]");
    const resizeHandle = el.querySelector("[data-resize-handle]");

    el.addEventListener("pointerdown", () => bringToFront(el, getModel()));

    if (dragHandle) {
      dragHandle.addEventListener("pointerdown", (e) => {
        if (e.target.closest("button, input, textarea")) return;
        if (window.innerWidth <= 720) return;

        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        const originX = rect.left;
        const originY = rect.top;

        el.classList.add("is-dragging");
        dragHandle.setPointerCapture(e.pointerId);

        const onMove = (ev) => {
          const next = clampBox(
            originX + (ev.clientX - startX),
            originY + (ev.clientY - startY),
            rect.width,
            rect.height
          );
          el.style.left = `${next.x}px`;
          el.style.top = `${next.y}px`;
        };

        const onUp = () => {
          el.classList.remove("is-dragging");
          dragHandle.removeEventListener("pointermove", onMove);
          dragHandle.removeEventListener("pointerup", onUp);
          const model = getModel();
          if (model) {
            model.x = parseFloat(el.style.left) || 0;
            model.y = parseFloat(el.style.top) || 0;
            saveState();
          }
        };

        dragHandle.addEventListener("pointermove", onMove);
        dragHandle.addEventListener("pointerup", onUp);
      });
    }

    if (resizeHandle) {
      resizeHandle.addEventListener("pointerdown", (e) => {
        if (window.innerWidth <= 720) return;
        e.preventDefault();
        e.stopPropagation();

        const rect = el.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        const originW = rect.width;
        const originH = rect.height;

        el.classList.add("is-dragging");
        resizeHandle.setPointerCapture(e.pointerId);

        const onMove = (ev) => {
          const next = clampBox(
            rect.left,
            rect.top,
            originW + (ev.clientX - startX),
            originH + (ev.clientY - startY)
          );
          el.style.width = `${next.width}px`;
          el.style.height = `${next.height}px`;
        };

        const onUp = () => {
          el.classList.remove("is-dragging");
          resizeHandle.removeEventListener("pointermove", onMove);
          resizeHandle.removeEventListener("pointerup", onUp);
          const model = getModel();
          if (model) {
            model.width = parseFloat(el.style.width) || originW;
            model.height = parseFloat(el.style.height) || originH;
            saveState();
          }
        };

        resizeHandle.addEventListener("pointermove", onMove);
        resizeHandle.addEventListener("pointerup", onUp);
      });
    }
  }

  // Clock Widget
  function updateClock() {
    const now = new Date();
    const is12 = state.settings.clockFormat === "12";
    let hours = now.getHours();
    let period = "";

    if (is12) {
      period = hours >= 12 ? "PM" : "AM";
      hours = hours % 12 || 12;
    }

    const hh = String(hours).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");

    document.getElementById("clock-time").textContent = `${hh}:${mm}:${ss}`;
    document.getElementById("clock-period").textContent = period;
    document.getElementById("clock-date").textContent = now.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  // Calendar Widget
  function renderCalendar() {
    const year = calendarCursor.getFullYear();
    const month = calendarCursor.getMonth();
    const today = new Date();

    const monthLabel = calendarCursor.toLocaleDateString("id-ID", {
      month: "long",
      year: "numeric",
    });
    document.getElementById("cal-month-label").textContent =
      monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

    const grid = document.getElementById("calendar-grid");
    grid.innerHTML = "";

    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const cell = document.createElement("div");
      cell.className = "cal-day is-outside";
      cell.textContent = String(prevMonthDays - i);
      grid.appendChild(cell);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const cell = document.createElement("div");
      cell.className = "cal-day";
      cell.textContent = String(d);
      if (
        d === today.getDate() &&
        month === today.getMonth() &&
        year === today.getFullYear()
      ) {
        cell.classList.add("is-today");
      }
      grid.appendChild(cell);
    }

    const totalCells = firstDayIndex + daysInMonth;
    const trailing = (7 - (totalCells % 7)) % 7;
    for (let t = 1; t <= trailing; t++) {
      const cell = document.createElement("div");
      cell.className = "cal-day is-outside";
      cell.textContent = String(t);
      grid.appendChild(cell);
    }
  }

  // To-do List Widget
  function renderTasks() {
    const list = document.getElementById("todo-list");
    const empty = document.getElementById("todo-empty");
    const summary = document.getElementById("todo-summary");

    list.innerHTML = "";
    const total = state.tasks.length;
    const completed = state.tasks.filter((t) => t.isCompleted).length;
    summary.textContent = `${completed}/${total}`;
    empty.hidden = total > 0;

    state.tasks.forEach((task) => {
      const li = document.createElement("li");
      li.className = `todo-item${task.isCompleted ? " is-completed" : ""}`;

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = task.isCompleted;
      checkbox.setAttribute("aria-label", `Tandai selesai: ${task.title}`);
      checkbox.addEventListener("change", () => {
        task.isCompleted = checkbox.checked;
        saveState();
        renderTasks();
      });

      const span = document.createElement("span");
      span.className = "todo-item-text";
      span.textContent = task.title;

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "icon-btn";
      delBtn.textContent = "✕";
      delBtn.setAttribute("aria-label", `Hapus tugas: ${task.title}`);
      delBtn.addEventListener("click", () => {
        state.tasks = state.tasks.filter((t) => t.id !== task.id);
        saveState();
        renderTasks();
      });

      li.append(checkbox, span, delBtn);
      list.appendChild(li);
    });
  }

  // Sticky Notes
  function createNoteElement(note) {
    const el = document.createElement("section");
    el.className = "widget widget-note";
    el.id = `widget-${note.id}`;
    el.dataset.noteId = note.id;
    el.dataset.noteColor = note.color;
    el.setAttribute("aria-label", note.title || "Catatan Sticky Note");

    const header = document.createElement("div");
    header.className = "widget-header";
    header.setAttribute("data-drag-handle", "");

    const colorGroup = document.createElement("div");
    colorGroup.className = "note-colors";
    NOTE_COLORS.forEach((c) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "note-color-dot";
      dot.dataset.color = c;
      dot.title = `Ubah warna ke ${c}`;
      dot.setAttribute("aria-label", `Ubah warna catatan ke ${c}`);
      dot.addEventListener("click", () => {
        note.color = c;
        note.updatedAt = new Date().toISOString();
        el.dataset.noteColor = c;
        saveState();
      });
      colorGroup.appendChild(dot);
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "icon-btn";
    delBtn.textContent = "✕";
    delBtn.title = "Hapus catatan";
    delBtn.setAttribute("aria-label", "Hapus catatan");
    delBtn.addEventListener("click", () => deleteNote(note.id));

    header.append(colorGroup, delBtn);

    const body = document.createElement("div");
    body.className = "widget-body note-body";

    const titleInput = document.createElement("input");
    titleInput.type = "text";
    titleInput.className = "note-title-input";
    titleInput.placeholder = "Judul (opsional)";
    titleInput.value = note.title;
    titleInput.addEventListener("input", () => {
      note.title = titleInput.value;
      note.updatedAt = new Date().toISOString();
      debouncedSave();
    });

    const contentInput = document.createElement("textarea");
    contentInput.className = "note-content-input";
    contentInput.placeholder = "Tulis catatan di sini...";
    contentInput.value = note.content;
    contentInput.addEventListener("input", () => {
      note.content = contentInput.value;
      note.updatedAt = new Date().toISOString();
      debouncedSave();
    });

    body.append(titleInput, contentInput);

    const resizeHandle = document.createElement("div");
    resizeHandle.className = "resize-handle";
    resizeHandle.setAttribute("data-resize-handle", "");
    resizeHandle.setAttribute("aria-hidden", "true");

    el.append(header, body, resizeHandle);
    applyBox(el, note);
    if (state.settings.hideAll || !state.settings.showNotes) {
      el.classList.add("is-hidden");
    }

    makeInteractive(el, () => state.notes.find((n) => n.id === note.id));
    return el;
  }

  function debouncedSave() {
    clearTimeout(saveNoteTimer);
    saveNoteTimer = setTimeout(saveState, 300);
  }

  function renderNotes() {
    document.querySelectorAll(".widget-note").forEach((el) => el.remove());
    state.notes.forEach((note) => {
      desktopEl.appendChild(createNoteElement(note));
    });
  }

  function addNote() {
    const offset = (state.notes.length % 5) * 28;
    const color = NOTE_COLORS[state.notes.length % NOTE_COLORS.length];
    const newNote = {
      id: uid("note"),
      title: "",
      content: "",
      color,
      x: 120 + offset,
      y: 120 + offset,
      width: 260,
      height: 200,
      zIndex: ++topZ,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.settings.showNotes = true;
    state.settings.hideAll = false;
    state.notes.push(newNote);
    saveState();

    const el = createNoteElement(newNote);
    desktopEl.appendChild(el);
    applySettings();
    el.querySelector(".note-content-input").focus();
  }

  function deleteNote(noteId) {
    const idx = state.notes.findIndex((n) => n.id === noteId);
    if (idx === -1) return;
    lastDeletedNote = { note: state.notes[idx], index: idx };
    state.notes.splice(idx, 1);
    saveState();
    const el = document.getElementById(`widget-${noteId}`);
    if (el) el.remove();

    showToast("Catatan dihapus.", () => {
      if (!lastDeletedNote) return;
      state.notes.splice(lastDeletedNote.index, 0, lastDeletedNote.note);
      saveState();
      renderNotes();
      applySettings();
      lastDeletedNote = null;
    });
  }

  // Event bindings
  function bindEvents() {
    // Dock buttons
    document.getElementById("btn-add-note").addEventListener("click", addNote);

    document.getElementById("btn-toggle-all").addEventListener("click", () => {
      state.settings.hideAll = !state.settings.hideAll;
      saveState();
      applySettings();
    });

    document.getElementById("btn-open-settings").addEventListener("click", () => {
      settingsBackdrop.hidden = false;
    });

    document.getElementById("btn-close-settings").addEventListener("click", () => {
      settingsBackdrop.hidden = true;
    });

    settingsBackdrop.addEventListener("click", (e) => {
      if (e.target === settingsBackdrop) settingsBackdrop.hidden = true;
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !settingsBackdrop.hidden) {
        settingsBackdrop.hidden = true;
      }
    });

    // Hide buttons on core widgets
    document.querySelectorAll("[data-hide-widget]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.hideWidget;
        state.widgets[id].isVisible = false;
        saveState();
        applySettings();
      });
    });

    // Clock format quick toggle
    document.getElementById("toggle-clock-format").addEventListener("click", () => {
      state.settings.clockFormat = state.settings.clockFormat === "24" ? "12" : "24";
      saveState();
      applySettings();
      updateClock();
    });

    // Calendar navigation
    document.getElementById("cal-prev").addEventListener("click", () => {
      calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1);
      renderCalendar();
    });
    document.getElementById("cal-next").addEventListener("click", () => {
      calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1);
      renderCalendar();
    });
    document.getElementById("cal-today").addEventListener("click", () => {
      calendarCursor = new Date();
      renderCalendar();
    });

    // Todo form
    document.getElementById("todo-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("todo-input");
      const title = input.value.trim();
      if (!title) return;
      state.tasks.unshift({
        id: uid("task"),
        title,
        isCompleted: false,
        createdAt: new Date().toISOString(),
      });
      input.value = "";
      saveState();
      renderTasks();
    });

    // Settings panel controls
    document.querySelectorAll("[data-setting-visible]").forEach((cb) => {
      cb.addEventListener("change", () => {
        state.widgets[cb.dataset.settingVisible].isVisible = cb.checked;
        saveState();
        applySettings();
      });
    });

    document.getElementById("setting-show-notes").addEventListener("change", (e) => {
      state.settings.showNotes = e.target.checked;
      saveState();
      applySettings();
    });

    document.querySelectorAll("[data-clock-format]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.settings.clockFormat = btn.dataset.clockFormat;
        saveState();
        applySettings();
        updateClock();
      });
    });

    document.querySelectorAll("[data-theme-option]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.settings.theme = btn.dataset.themeOption;
        saveState();
        applySettings();
      });
    });

    document.getElementById("setting-opacity").addEventListener("input", (e) => {
      state.settings.opacity = Number(e.target.value);
      document.getElementById("opacity-value").textContent = `${state.settings.opacity}%`;
      document.documentElement.style.setProperty(
        "--widget-opacity",
        (state.settings.opacity / 100).toFixed(2)
      );
      debouncedSave();
    });

    document.querySelectorAll("[data-font-size]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.settings.fontSize = btn.dataset.fontSize;
        saveState();
        applySettings();
      });
    });

    document.getElementById("btn-reset-all").addEventListener("click", () => {
      const ok = window.confirm(
        "Reset seluruh layout, pengaturan, catatan, dan tugas ke kondisi awal?"
      );
      if (!ok) return;
      state = createDefaultState();
      saveState();
      initWidgets();
      renderNotes();
      renderTasks();
      applySettings();
      updateClock();
      settingsBackdrop.hidden = true;
      showToast("Workspace telah dikembalikan ke pengaturan awal.");
    });
  }

  function initWidgets() {
    ["clock", "calendar", "todo"].forEach((id) => {
      const el = document.getElementById(`widget-${id}`);
      if (!el) return;
      applyBox(el, state.widgets[id]);
    });
  }

  // Boot
  initWidgets();
  ["clock", "calendar", "todo"].forEach((id) => {
    const el = document.getElementById(`widget-${id}`);
    makeInteractive(el, () => state.widgets[id]);
  });
  renderNotes();
  renderTasks();
  renderCalendar();
  applySettings();
  updateClock();
  setInterval(updateClock, 1000);
  bindEvents();
})();
