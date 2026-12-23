(function () {
  "use strict";

  const plan = window.STUDY_PLAN;
  if (!plan) {
    console.error("STUDY_PLAN data not found.");
    return;
  }

  const STORAGE_KEY = "study-plan-v1";
  const subjects = new Map(plan.subjects.map((s) => [s.key, s]));
  const allTaskIds = new Set(plan.days.flatMap((d) => d.tasks.map((t) => t.id)));
  let completed = loadCompleted();
  const initial = initialSelection();
  let selectedDate = initial.date;
  let selectionMode = initial.mode;
  let lastAutoDay = todayKey();

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const esc = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  function loadCompleted() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return new Set();
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return new Set();
      return new Set(list.filter((id) => allTaskIds.has(id)));
    } catch (error) {
      console.warn("Unable to read progress from localStorage.", error);
      return new Set();
    }
  }

  function saveCompleted() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(completed)));
    } catch (error) {
      console.warn("Unable to save progress to localStorage.", error);
    }
  }

  function dateFromKey(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function todayKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function initialSelection() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("day");
    const manual = params.get("manual") === "1";
    const validQuery = fromQuery && plan.days.some((d) => d.date === fromQuery);
    const today = todayKey();
    const hasToday = plan.days.some((d) => d.date === today);

    // 手动选择过的日期才保留；否则默认按当前日期自动定位。
    if (manual && validQuery) return { date: fromQuery, mode: "manual" };
    if (hasToday) return { date: today, mode: "auto" };

    const match = (window.location.hash || "").match(/^#day-(\d{4}-\d{2}-\d{2})$/);
    if (match && plan.days.some((d) => d.date === match[1])) {
      return { date: match[1], mode: "manual" };
    }
    if (validQuery) return { date: fromQuery, mode: "manual" };

    const first = plan.days[0];
    const last = plan.days[plan.days.length - 1];
    if (today < first.date) return { date: first.date, mode: "auto" };
    if (today > last.date) return { date: last.date, mode: "auto" };
    return { date: first.date, mode: "auto" };
  }

  function monthLabel(key) {
    const d = dateFromKey(key);
    return `${d.getFullYear()}年${d.getMonth() + 1}月`;
  }

  function dateLabel(key) {
    const d = dateFromKey(key);
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }

  function subjectOf(key) {
    return subjects.get(key) || subjects.get("review");
  }

  function getDay(key) {
    return plan.days.find((day) => day.date === key) || plan.days[0];
  }

  function kindBadge(task) {
    const labels = {
      exam: "考试",
      online: "线上",
      mock: "模拟",
    };
    const label = labels[task.kind];
    if (!label) return "";
    return `<span class="task-kind is-${task.kind}">${label}</span>`;
  }

  function renderLegend() {
    $("#legend").innerHTML = plan.subjects.map((subject) => `
      <span class="legend-chip" style="--c:${subject.color}">
        <span class="legend-dot"></span>
        ${esc(subject.name)}
        ${subject.name !== subject.full ? `<small>${esc(subject.full)}</small>` : ""}
      </span>
    `).join("");
  }

  function renderNotice() {
    const items = [
      ["ai", "AI：时间、机房看准考证"],
      ["english", "英语：5名藏南班学生另考"],
      ["politics", "思政 / 高数：“藏新”按学校政策确认"],
      ["psych", "心理：开卷"],
      ["security", "线上：建议 1/14 前完成"],
    ];
    $("#notice").innerHTML = items.map(([key, text]) => {
      const subject = subjectOf(key);
      return `<span class="notice-item" style="--c:${subject.color}"><span class="notice-dot"></span>${esc(text)}</span>`;
    }).join("");
  }

  function renderFooter() {
    $("#footerNotes").innerHTML = plan.meta.notes.map((note) => `<li>${esc(note)}</li>`).join("");
    $("#footerSource").textContent = `数据源：${plan.meta.source} · 页面生成于 ${plan.meta.generated}`;
  }

  function taskHtml(task, done) {
    const subject = subjectOf(task.subject);
    const aria = `标记任务完成：${subject.name}，${task.title}`;
    return `
      <label class="task${done ? " is-done" : ""}" data-task-id="${esc(task.id)}" style="--c:${subject.color}">
        <span class="task-time">${esc(task.time)}</span>
        <span class="task-body">
          <span class="subject-pill">${esc(subject.name)}</span>
          <span class="task-title">${esc(task.title)}</span>
          ${kindBadge(task)}
          ${task.detail ? `<span class="task-detail">${esc(task.detail)}</span>` : ""}
        </span>
        <span class="task-check">
          <input type="checkbox" ${done ? "checked" : ""} aria-label="${esc(aria)}">
          <span class="checkmark" aria-hidden="true"></span>
        </span>
      </label>
    `;
  }

  function dayHtml(day, today) {
    const subject = day.banner ? subjectOf(day.bannerSubject) : null;
    const doneCount = day.tasks.filter((t) => completed.has(t.id)).length;
    const complete = doneCount === day.tasks.length && day.tasks.length > 0;
    const isToday = day.date === today;

    return `
      <section class="day${isToday ? " is-today" : ""}${complete ? " is-complete" : ""}" id="day-${esc(day.date)}" data-date="${esc(day.date)}">
        <div class="day-date" aria-hidden="true">
          <span class="day-num">${dateFromKey(day.date).getDate()}</span>
          <span class="day-mon">${dateFromKey(day.date).getMonth() + 1}月</span>
        </div>
        <div class="day-card">
          <header class="day-head">
            <div class="day-title-row">
              <h3>${esc(dateLabel(day.date))}</h3>
              <span class="weekday">${esc(day.weekday)}</span>
              <span class="phase">${esc(day.phase)}</span>
              ${isToday ? `<span class="today-pill">今天</span>` : ""}
              <span class="day-progress">${doneCount} / ${day.tasks.length}</span>
            </div>
            ${day.banner ? `
              <div class="exam-banner" style="--c:${subject.color}">
                <span class="exam-badge">${day.bannerKind === "online" ? "线上" : "考试"}</span>
                <span class="exam-banner-text">${esc(day.banner)}</span>
              </div>
            ` : ""}
          </header>
          <div class="task-list">
            ${day.tasks.map((task) => taskHtml(task, completed.has(task.id))).join("")}
          </div>
          ${day.note ? `
            <footer class="day-note">
              <span class="day-note-label">今日验收</span>
              <p>${esc(day.note)}</p>
            </footer>
          ` : ""}
        </div>
      </section>
    `;
  }

  function dayChipHtml(day, today) {
    const doneCount = day.tasks.filter((t) => completed.has(t.id)).length;
    const complete = doneCount === day.tasks.length && day.tasks.length > 0;
    const active = day.date === selectedDate;
    const isToday = day.date === today;
    const subject = day.banner ? subjectOf(day.bannerSubject) : subjectOf("review");
    const mark = day.bannerKind === "exam" ? "考" : day.bannerKind === "online" ? "线" : "";
    const meta = complete ? "完成" : `${doneCount}/${day.tasks.length}`;
    const examNote = mark ? (day.bannerKind === "online" ? "，线上考试窗口" : "，考试日") : "";
    const aria = `${dateLabel(day.date)} ${day.weekday}，${meta}${examNote}`;

    return `
      <button class="day-chip${active ? " is-active" : ""}${isToday ? " is-today" : ""}${complete ? " is-complete" : ""}"
        type="button"
        data-date="${esc(day.date)}"
        style="--c:${subject.color}"
        aria-pressed="${active}"
        aria-label="${esc(aria)}">
        <span class="chip-top">
          <span class="chip-weekday">${esc(day.weekday)}</span>
          ${mark ? `<span class="chip-mark">${mark}</span>` : ""}
        </span>
        <span class="chip-day">${dateFromKey(day.date).getDate()}</span>
        <span class="chip-meta">${meta}</span>
      </button>
    `;
  }

  function renderDayPicker() {
    const today = todayKey();
    const groups = [];
    let currentMonth = "";

    for (const day of plan.days) {
      const month = monthLabel(day.date);
      if (month !== currentMonth) {
        if (currentMonth) groups.push("</div></div>");
        groups.push(`<div class="picker-group"><div class="picker-month">${esc(month)}</div><div class="picker-grid">`);
        currentMonth = month;
      }
      groups.push(dayChipHtml(day, today));
    }
    if (currentMonth) groups.push("</div></div>");
    $("#dayPicker").innerHTML = groups.join("");
  }

  function renderDayView() {
    const day = getDay(selectedDate);
    $("#dayView").innerHTML = dayHtml(day, todayKey());
  }

  function updateToolbar() {
    const index = plan.days.findIndex((d) => d.date === selectedDate);
    const today = todayKey();
    const inPlan = plan.days.some((d) => d.date === today);
    $("#dayCounter").textContent = `第 ${index + 1} / ${plan.days.length} 天`;
    $("#prevDay").disabled = index <= 0;
    $("#nextDay").disabled = index >= plan.days.length - 1;
    const todayBtn = $("#todayBtn");
    todayBtn.hidden = !inPlan || today === selectedDate;
  }

  function selectDate(date, options = {}) {
    if (!plan.days.some((d) => d.date === date)) return;
    selectedDate = date;
    selectionMode = options.auto ? "auto" : "manual";
    renderDayPicker();
    renderDayView();
    renderExamCountdown();
    updateToolbar();
    renderTimeDetect();
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("day", date);
      if (selectionMode === "manual") {
        url.searchParams.set("manual", "1");
      } else {
        url.searchParams.delete("manual");
      }
      url.hash = "";
      window.history.replaceState(null, "", url.pathname + url.search);
    } catch (error) {
      // file:// 下个别浏览器可能限制 replaceState，忽略即可。
    }
    ensureActiveChipVisible();
    if (options.scrollOnMobile && window.matchMedia("(max-width: 980px)").matches) {
      const panel = $(".day-panel");
      if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function ensureActiveChipVisible() {
    const chip = $(".day-chip.is-active");
    if (!chip) return;
    const scroller = chip.closest(".picker-grid");
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return;
    const chipRect = chip.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    const target = scroller.scrollLeft + chipRect.left - scrollerRect.left - (scroller.clientWidth - chipRect.width) / 2;
    scroller.scrollTo({ left: target, behavior: "smooth" });
  }

  function renderTimeDetect() {
    const el = $("#timeDetect");
    if (!el) return;

    const now = new Date();
    const today = todayKey();
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const current = `${now.getMonth() + 1}月${now.getDate()}日 ${time}`;
    const first = plan.days[0].date;
    const last = plan.days[plan.days.length - 1].date;

    let status;
    if (selectionMode === "manual") {
      status = `当前 ${current} · 手动查看 ${dateLabel(selectedDate)}`;
    } else if (today < first) {
      status = `当前 ${current} · 计划未开始，已定位到第 1 天`;
    } else if (today > last) {
      status = `当前 ${current} · 计划已结束，已定位到最后一天`;
    } else {
      status = `当前 ${current} · 已自动定位到今天`;
    }

    el.innerHTML = `<span class="time-dot" aria-hidden="true"></span>${esc(status)}`;
  }

  function handleTimeTick() {
    const today = todayKey();
    if (today !== lastAutoDay) {
      lastAutoDay = today;
      if (selectionMode === "auto") {
        const first = plan.days[0].date;
        const last = plan.days[plan.days.length - 1].date;
        const target = plan.days.some((d) => d.date === today)
          ? today
          : today < first
            ? first
            : last;
        selectDate(target, { auto: true });
        return;
      }
    }
    renderTimeDetect();
  }

  function updateProgress() {
    const total = allTaskIds.size;
    const done = Array.from(completed).filter((id) => allTaskIds.has(id)).length;
    const text = `${done} / ${total}`;
    const percent = total ? (done / total) * 100 : 0;
    $("#progressText").textContent = text;
    $("#progressFill").style.width = `${percent}%`;
    const track = $(".progress-track");
    if (track) {
      track.setAttribute("aria-valuenow", String(done));
      track.setAttribute("aria-valuemax", String(total));
    }
  }

  function shortDateRange(startKey, endKey) {
    const start = dateFromKey(startKey);
    const end = dateFromKey(endKey);
    const startText = `${start.getMonth() + 1}/${start.getDate()}`;
    if (startKey === endKey) return startText;
    if (start.getMonth() === end.getMonth()) {
      return `${startText}-${end.getDate()}`;
    }
    return `${startText}-${end.getMonth() + 1}/${end.getDate()}`;
  }

  function renderExamCountdown() {
    const root = $("#examCountdownGrid");
    if (!root) return;
    const selected = dateFromKey(selectedDate);
    const items = plan.examCountdown
      .map((exam) => {
        const start = dateFromKey(exam.date);
        const end = dateFromKey(exam.endDate || exam.date);
        if (selected > end) return null;

        let label;
        let labelClass = "";
        if (selected < start) {
          label = `${Math.round((start - selected) / 86400000)}天`;
        } else if (selected.getTime() === end.getTime()) {
          label = "今天";
          labelClass = " is-today";
        } else {
          label = "窗口内";
          labelClass = " is-window";
        }

        const subject = subjectOf(exam.subject);
        const dateText = shortDateRange(exam.date, exam.endDate || exam.date);
        const detail = `${exam.title} · ${exam.time} · ${exam.place}`;
        return `
          <div class="exam-count" style="--c:${subject.color}" title="${esc(detail)}">
            <span class="exam-count-name">${esc(exam.short)}</span>
            <span class="exam-count-date">${esc(dateText)}</span>
            <span class="exam-count-days${labelClass}">${esc(label)}</span>
          </div>
        `;
      })
      .filter(Boolean);

    root.innerHTML = items.length
      ? items.join("")
      : `<div class="exam-count-empty">本日没有未完成的考试</div>`;
  }

  function refreshAfterProgressChange() {
    const selectedEl = $(`#day-${selectedDate}`);
    if (selectedEl) {
      const checkboxes = $$(".task-check input", selectedEl);
      const done = checkboxes.filter((input) => input.checked).length;
      const progress = $(".day-progress", selectedEl);
      if (progress) progress.textContent = `${done} / ${checkboxes.length}`;
      selectedEl.classList.toggle("is-complete", checkboxes.length > 0 && done === checkboxes.length);
    }
    renderDayPicker();
    updateProgress();
  }

  function resetProgress() {
    if (!window.confirm("确定要清空全部勾选进度吗？")) return;
    completed = new Set();
    saveCompleted();
    $$(".task").forEach((taskEl) => {
      taskEl.classList.remove("is-done");
      const input = $(".task-check input", taskEl);
      if (input) input.checked = false;
    });
    const selectedEl = $(`#day-${selectedDate}`);
    if (selectedEl) {
      const progress = $(".day-progress", selectedEl);
      if (progress) progress.textContent = `0 / ${$$(".task-check input", selectedEl).length}`;
      selectedEl.classList.remove("is-complete");
    }
    renderDayPicker();
    updateProgress();
  }

  function bindEvents() {
    $("#dayPicker").addEventListener("click", (event) => {
      const chip = event.target.closest(".day-chip");
      if (!chip) return;
      selectDate(chip.dataset.date, { scrollOnMobile: true });
    });

    $("#dayView").addEventListener("change", (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || !input.matches(".task-check input")) return;
      const taskEl = input.closest(".task");
      const dayEl = input.closest(".day");
      if (!taskEl || !dayEl) return;
      const id = taskEl.dataset.taskId;
      if (!id) return;
      if (input.checked) {
        completed.add(id);
        taskEl.classList.add("is-done");
      } else {
        completed.delete(id);
        taskEl.classList.remove("is-done");
      }
      saveCompleted();
      refreshAfterProgressChange();
    });

    $("#prevDay").addEventListener("click", () => {
      const index = plan.days.findIndex((d) => d.date === selectedDate);
      if (index > 0) selectDate(plan.days[index - 1].date, { scrollOnMobile: true });
    });

    $("#nextDay").addEventListener("click", () => {
      const index = plan.days.findIndex((d) => d.date === selectedDate);
      if (index < plan.days.length - 1) selectDate(plan.days[index + 1].date, { scrollOnMobile: true });
    });

    $("#todayBtn").addEventListener("click", () => {
      const today = todayKey();
      if (plan.days.some((d) => d.date === today)) selectDate(today, { scrollOnMobile: true, auto: true });
    });

    $("#resetProgress").addEventListener("click", resetProgress);
    $("#resetProgressBottom").addEventListener("click", resetProgress);

    const backTop = $("#backTop");
    const toggleBackTop = () => backTop.classList.toggle("is-visible", window.scrollY > 600);
    window.addEventListener("scroll", toggleBackTop, { passive: true });
    toggleBackTop();
    backTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

    window.addEventListener("storage", (event) => {
      if (event.key !== STORAGE_KEY) return;
      completed = loadCompleted();
      renderDayView();
      renderDayPicker();
      updateProgress();
    });
  }

  function init() {
    $("#statDays").textContent = plan.meta.totalDays;
    $("#statTasks").textContent = plan.meta.totalTasks;
    renderLegend();
    renderNotice();
    renderFooter();
    renderDayPicker();
    renderDayView();
    renderExamCountdown();
    updateToolbar();
    updateProgress();
    renderTimeDetect();
    ensureActiveChipVisible();
    bindEvents();
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("day", selectedDate);
      if (selectionMode === "manual") {
        url.searchParams.set("manual", "1");
      } else {
        url.searchParams.delete("manual");
      }
      url.hash = "";
      window.history.replaceState(null, "", url.pathname + url.search);
    } catch (error) {
      // 忽略 file:// 下的 history 限制。
    }
    window.setInterval(handleTimeTick, 30000);
  }

  init();
})();
