// script.js
(() => {
  "use strict";

  /**
   * Session / role:
   * - role: "staff" | "manager" via URL (?role=staff) or localStorage
   * - userId: via URL (?user=U001) or localStorage
   */
  const qs = new URLSearchParams(window.location.search);
  const role = (qs.get("role") || localStorage.getItem("cms_role") || "staff").toLowerCase();
  const userId = (qs.get("user") || localStorage.getItem("cms_user") || "TEMP-USER").toUpperCase();

  localStorage.setItem("cms_role", role);
  localStorage.setItem("cms_user", userId);

  // DOM
  const todayDateEl = document.getElementById("todayDate");
  const sessionMetaEl = document.getElementById("sessionMeta");

  // 本日清潔項目清單  
  const dailyRoutineList = document.getElementById("dailyRoutineList");
  const scheduledList = document.getElementById("scheduledList");
  const specialList = document.getElementById("specialList");
  //館長交辦事項清單
  const managerTasksList = document.getElementById("managerTasksList");   
  const cardScheduled = document.getElementById("cardScheduled");
  const cardSpecial = document.getElementById("cardSpecial");

  const btnStaffConfirm = document.getElementById("btnStaffConfirm");
  const auditLog = document.getElementById("auditLog");

  const infoToggle = document.getElementById("infoToggle");
  const infoBody = document.getElementById("infoBody");
  // 清潔事項須知清單
  const remindersList = document.getElementById("remindersList");

  const toast = document.getElementById("toast");

  // Date (local)
  const now = new Date();
  const isoDateKey = toISODateKey(now); // YYYY-MM-DD

  // Header
  todayDateEl.textContent = formatFullDate(now);
  sessionMetaEl.textContent = `${roleLabel(role)} · User ${userId}`;

  // Tasks (scheduling rules hidden here)
  const tasks = getTasksForDate(now);

  // 渲染：本日清潔檢核項目
  renderChecklist(dailyRoutineList, tasks.dailyRoutine, `daily-${isoDateKey}`);

  // 渲染：館長臨時交辦事項
  renderChecklist(managerTasksList, tasks.managerTasks, `manager-${isoDateKey}`);

  // Render: Scheduled (conditional)
  if (tasks.scheduled.length > 0) {
    cardScheduled.classList.remove("is-hidden");
    renderChecklist(scheduledList, tasks.scheduled, `scheduled-${isoDateKey}`);
  } else {
    cardScheduled.classList.add("is-hidden");
  }

  // Render: Special (conditional)
  if (tasks.special.length > 0) {
    cardSpecial.classList.remove("is-hidden");
    renderChecklist(specialList, tasks.special, `special-${isoDateKey}`);
  } else {
    cardSpecial.classList.add("is-hidden");
  }

  // Reminders (collapsible, informational only)
  const reminders = getReminders();
  remindersList.innerHTML = "";
  reminders.forEach((t) => {
    const li = document.createElement("li");
    li.textContent = t;
    remindersList.appendChild(li);
  });
  //清潔事項下拉按鈕收合邏輯
  infoToggle.addEventListener("click", () => {
    const expanded = infoToggle.getAttribute("aria-expanded") === "true";
    infoToggle.setAttribute("aria-expanded", String(!expanded));
    infoBody.classList.toggle("is-collapsed", expanded === false ? false : true);
    // The line above is a bit cryptic; keep it explicit:
    if (expanded) infoBody.classList.add("is-collapsed");
    else infoBody.classList.remove("is-collapsed");
  });

  // Default collapsed
  infoBody.classList.add("is-collapsed");
  infoToggle.setAttribute("aria-expanded", "false");



  btnStaffConfirm.addEventListener("click", () => {
    recordConfirmation({
      type: "STAFF_CLEANING_DONE",
      actorId: userId,
      actorRole: role,
      dateKey: isoDateKey
    });
  });



  // Load audit display
  refreshAudit();

  // ---- Functions ----

  /**
   * Checklist rendering with persisted state.
   * State key: `${scopeKey}::${taskId}`
   */
  function renderChecklist(container, items, scopeKey) {
    container.innerHTML = "";

    items.forEach((item) => {
      const taskId = item.id;
      const stateKey = `${scopeKey}::${taskId}`;

      const li = document.createElement("li");
      li.className = "check";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.id = stateKey;
      cb.checked = localStorage.getItem(stateKey) === "1";

      const label = document.createElement("label");
      label.setAttribute("for", stateKey);
      label.textContent = item.label;

      if (cb.checked) li.classList.add("is-done");

      cb.addEventListener("change", () => {
        localStorage.setItem(stateKey, cb.checked ? "1" : "0");
        li.classList.toggle("is-done", cb.checked);
      });

      li.appendChild(cb);
      li.appendChild(label);
      container.appendChild(li);
    });
  }

  function recordConfirmation(payload) {
    // In real backend: write to DB with auth user id & timestamp.
    // Here: simulate in localStorage.
    const record = {
      ...payload,
      timestamp: new Date().toISOString()
    };

    const key = `confirm::${payload.dateKey}`;
    const existing = safeParse(localStorage.getItem(key)) || [];
    existing.push(record);
    localStorage.setItem(key, JSON.stringify(existing));

    showToast("Recorded.");
    refreshAudit();
  }

  function refreshAudit() {
    const key = `confirm::${isoDateKey}`;
    const entries = safeParse(localStorage.getItem(key)) || [];

    if (entries.length === 0) {
      auditLog.textContent = "";
      return;
    }

    // Show last two entries (keep minimal)
    const last = entries.slice(-2).reverse();
    auditLog.innerHTML = last
      .map((e) => {
        const ts = formatTime(new Date(e.timestamp));
        const who = `${roleLabel(e.actorRole)} ${e.actorId}`;
        const what = e.type === "MANAGER_INSPECTION_DONE" ? "Inspection" : "Cleaning";
        return `<div>• ${what} confirmed by ${who} @ ${ts}</div>`;
      })
      .join("");
  }

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("is-show");
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => toast.classList.remove("is-show"), 1400);
  }

  function safeParse(s) {
    try { return s ? JSON.parse(s) : null; } catch { return null; }
  }

  function roleLabel(r) {
    return r === "manager" ? "Manager" : "Staff";
  }

  function toISODateKey(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function formatFullDate(d) {
    // Example: February 14, 2026 (Saturday)
    const datePart = d.toLocaleDateString("en-US", {
      month: "long",
      day: "2-digit",
      year: "numeric"
    });
    const weekday = d.toLocaleDateString("en-US", { weekday: "long" });
    return `${datePart} (${weekday})`;
  }

  function formatTime(d) {
    return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  }

  /**
   * Scheduling rules (hidden logic)
   * Replace this with backend API results in production.
   */
  function getTasksForDate(dateObj) {
    // 呼叫dailyRoutine欄位，取得當天打掃項目內容
    const dailyRoutine = [
      { id: "indoor", label: "館內打掃" },
      { id: "outdoor", label: "館外打掃" }
    ];

    // 呼叫managerTasks欄位，取得館長臨時交辦事項內容
    const managerTasks = [
      { id: "ventilation", label: "將攤位架歸位" },
      { id: "pest-control", label: "佈置新年飾品" }
    ];

    // Scheduled (weekly recurring) — example hidden rules
    const scheduled = [];
    const day = dateObj.getDay(); // 0=Sun ... 6=Sat

    // Example: Mon/Wed/Fri => floor mopping; Tue/Thu => trash
    if ([1, 3, 5].includes(day)) {
      scheduled.push({ id: "mop-zones", label: "Zone A/B/C/D Floor Mopping" });
    }
    if ([2, 4].includes(day)) {
      scheduled.push({ id: "trash", label: "Trash Disposal" });
    }

    // Special / monthly — example hidden rules
    const special = [];
    if (isLastSundayOfMonth(dateObj)) {
      special.push({ id: "rockwall", label: "Rock Wall Safety Reinforcement" });
    }
    if (isEveryTwoMonths(dateObj)) {
      special.push({ id: "trail", label: "Trail Cleaning" });
    }

    return { dailyRoutine, managerTasks, scheduled, special };
  }

  function isLastSundayOfMonth(d) {
    // hidden monthly rule
    if (d.getDay() !== 0) return false; // Sunday
    const nextWeek = new Date(d);
    nextWeek.setDate(d.getDate() + 7);
    return nextWeek.getMonth() !== d.getMonth();
  }

  function isEveryTwoMonths(d) {
    // hidden bi-monthly rule (example): even month + 2nd Saturday
    const month = d.getMonth() + 1; // 1..12
    if (month % 2 !== 0) return false;
    if (d.getDay() !== 6) return false; // Saturday
    const dayOfMonth = d.getDate();
    return dayOfMonth >= 8 && dayOfMonth <= 14; // second Saturday
  }
  // 清潔須知清單項目
  function getReminders() {
    //靜態資料，後續可連接資料庫或API
    return [
      "週三、週四環教負責開公廁",
      "木道植物竄出需修剪",
      "拖地每個禮拜六各區域輪流清潔",
      "因自動澆水管道有問題有些花盆要手動澆水",
      "戶外除草2個月1次，月底六日下午帶陽小執行",
      "攀岩加固每月最後禮拜日執行"
    ];
  }
})();
