const state = {
  settings: { currency: "₽", theme: "dark" },
  accounts: [],
  categories: [],
  summary: null,
  transactions: [],
  debts: [],
  activeTab: "dashboard",
  donutMode: "expense",
  barMode: "months",
  debtDir: "owed_to_me",
  debtTab: "active",
  period: "this_month",
  dateFrom: "",
  dateTo: "",
  filters: { q: "", type: "", category_id: "", account_id: "", sort: "date_desc" },
};

const TAB_TITLES = {
  dashboard: "Дашборд",
  transactions: "Операции",
  manage: "Счета и категории",
  settings: "Данные и настройки",
};

const MONTHS_RU = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];

function $(id) {
  return document.getElementById(id);
}

function esc(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function fmtMoney(val, showSign = false) {
  const num = Number(val || 0);
  const absStr = Math.abs(num).toLocaleString("ru-RU", {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  const cur = state.settings.currency || "₽";
  if (showSign) {
    const sign = num > 0 ? "+" : num < 0 ? "−" : "";
    return `${sign}${absStr} ${cur}`;
  }
  return `${num < 0 ? "−" : ""}${absStr} ${cur}`;
}

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function computePeriodDates(preset) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;

  if (preset === "this_month") {
    return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
  }
  if (preset === "last_month") {
    return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
  }
  if (preset === "last_3m") {
    return [iso(new Date(y, m - 2, 1)), iso(new Date(y, m + 1, 0))];
  }
  if (preset === "this_year") {
    return [`${y}-01-01`, `${y}-12-31`];
  }
  if (preset === "all") {
    return ["", ""];
  }
  return [state.dateFrom, state.dateTo];
}

function toast(msg, type = "info") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  $("toastContainer").appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

async function api(url, options = {}) {
  return window.LocalFinanceAPI.handle(url, options);
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  $("btnTheme").textContent = theme === "dark" ? "☀️" : "🌙";
  document.querySelectorAll("#themeSegmented .seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.themeVal === theme);
  });
}

function applyAccent(hex) {
  const color = /^#[0-9a-fA-F]{6}$/.test(hex || "") ? hex : "#10b981";
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const root = document.documentElement.style;
  root.setProperty("--primary", color);
  root.setProperty("--primary-hover", `rgb(${Math.max(0, r - 22)}, ${Math.max(0, g - 22)}, ${Math.max(0, b - 22)})`);
  root.setProperty("--primary-soft", `rgba(${r}, ${g}, ${b}, 0.14)`);
  root.setProperty("--primary-text", luminance > 0.58 ? "#071013" : "#ffffff");
  if ($("settingAccentColor")) $("settingAccentColor").value = color;
  document.querySelectorAll("#accentSwatches .swatch-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.accent.toLowerCase() === color.toLowerCase());
  });
}

async function refreshAll() {
  const params = new URLSearchParams();
  if (state.dateFrom) params.set("from", state.dateFrom);
  if (state.dateTo) params.set("to", state.dateTo);
  if (state.filters.q) params.set("q", state.filters.q);
  if (state.filters.type) params.set("type", state.filters.type);
  if (state.filters.category_id) params.set("category_id", state.filters.category_id);
  if (state.filters.account_id) params.set("account_id", state.filters.account_id);
  if (state.filters.sort) params.set("sort", state.filters.sort);

  const data = await api(`/api/bootstrap?${params.toString()}`);
  state.settings = data.settings;
  state.accounts = data.accounts;
  state.categories = data.categories;
  state.summary = data.summary;
  state.transactions = data.transactions;
  state.debts = data.debts || [];

  applyTheme(state.settings.theme || "dark");
  applyAccent(state.settings.accent_color || "#10b981");
  $("settingCurrency").value = state.settings.currency || "₽";
  if ($("settingGistToken")) {
    $("settingGistToken").value = state.settings.gist_token || "";
    $("settingGistId").value = state.settings.gist_id || "";
    $("settingGistAutosync").checked = state.settings.gist_autosync === "true";
  }

  renderDashboard();
  renderTransactions();
  renderManage();
  populateFilterSelects();
}

function renderDashboard() {
  const s = state.summary;
  if (!s) return;

  $("kpiBalance").textContent = fmtMoney(s.total_balance);
  $("kpiIncome").textContent = fmtMoney(s.total_income);
  $("kpiExpense").textContent = fmtMoney(s.total_expense);
  $("kpiNet").textContent = fmtMoney(s.net, true);
  $("kpiNet").style.color = s.net >= 0 ? "var(--income)" : "var(--expense)";
  $("kpiSavingsRate").textContent = `Норма сбережений: ${s.savings_rate}%`;

  // Тултип доходов по категориям на KPI-карточке
  const incCats = (s.income_by_category || []).filter((c) => c.total > 0);
  const incTip = $("incomeKpiTooltip");
  if (incTip) {
    if (incCats.length > 0) {
      incTip.innerHTML =
        `<div class="chart-tooltip-title">Доходы по категориям</div>` +
        incCats
          .map(
            (c) => `
          <div class="chart-tooltip-row">
            <span>${esc(c.icon)} ${esc(c.name)}</span>
            <span style="color:var(--income);font-weight:700">+${fmtMoney(c.total)}</span>
          </div>`
          )
          .join("");
    } else {
      incTip.innerHTML = `<div class="muted">Нет доходов за период</div>`;
    }
  }

  // Счета
  $("dashboardAccounts").innerHTML = state.accounts
    .map(
      (a) => `
      <div class="acc-pill">
        <div class="acc-badge" style="background: ${esc(a.color)}22; color: ${esc(a.color)}">${esc(a.icon)}</div>
        <div>
          <div class="acc-name">${esc(a.name)}</div>
          <div class="acc-bal">${fmtMoney(a.balance)}</div>
        </div>
      </div>`
    )
    .join("");

  renderDonut();
  renderBarChart();
  renderBudgets();
  renderRecentTx();
  renderDebts();
}

function renderDonut() {
  const container = $("donutContainer");
  const items =
    state.donutMode === "expense"
      ? (state.summary?.expense_by_category || []).filter((c) => c.total > 0)
      : (state.summary?.income_by_category || []).filter((c) => c.total > 0);

  if (items.length === 0) {
    container.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1">Нет данных за выбранный период</div>`;
    return;
  }

  const total = items.reduce((acc, c) => acc + c.total, 0);
  const r = 64;
  const cx = 85;
  const cy = 85;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const circles = items
    .map((c) => {
      const frac = c.total / total;
      const dash = frac * circ;
      const pct = Math.round(frac * 100);
      const svg = `<circle class="donut-seg" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${esc(c.color)}" stroke-width="22"
        stroke-dasharray="${dash} ${circ - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"
        data-seg-label="${esc(c.icon + " " + c.name)}" data-seg-val="${fmtMoney(c.total)} (${pct}%)" />`;
      offset += dash;
      return svg;
    })
    .join("");

  const legend = items
    .map((c) => {
      const pct = Math.round((c.total / total) * 100);
      return `
        <div class="legend-row">
          <div class="legend-left">
            <span class="legend-swatch" style="background:${esc(c.color)}"></span>
            <span class="legend-name">${esc(c.icon)} ${esc(c.name)}</span>
          </div>
          <div class="legend-val">${fmtMoney(c.total)} <span class="muted">(${pct}%)</span></div>
        </div>`;
    })
    .join("");

  container.innerHTML = `
    <div class="donut-svg-wrap">
      <svg viewBox="0 0 170 170" width="170" height="170">${circles}</svg>
      <div class="donut-center">
        <div class="donut-center-label" id="donutCenterLabel">${state.donutMode === "expense" ? "Расходы" : "Доходы"}</div>
        <div class="donut-center-val" id="donutCenterVal">${fmtMoney(total)}</div>
      </div>
    </div>
    <div class="donut-legend">${legend}</div>
  `;

  const defLabel = state.donutMode === "expense" ? "Расходы" : "Доходы";
  const defVal = fmtMoney(total);
  container.querySelectorAll(".donut-seg").forEach((seg) => {
    const show = () => {
      $("donutCenterLabel").textContent = seg.dataset.segLabel;
      $("donutCenterVal").textContent = seg.dataset.segVal;
    };
    seg.addEventListener("mouseenter", show);
    seg.addEventListener("click", (e) => {
      e.stopPropagation();
      show();
    });
  });
  container.querySelector("svg")?.addEventListener("mouseleave", () => {
    $("donutCenterLabel").textContent = defLabel;
    $("donutCenterVal").textContent = defVal;
  });
}

function renderBarChart() {
  const wrap = $("barChartContainer");
  const mode = state.barMode || "months";
  const items =
    mode === "week"
      ? state.summary?.daily_week || []
      : mode === "month"
      ? state.summary?.daily_month || []
      : state.summary?.monthly || [];

  if (items.length === 0) {
    wrap.innerHTML = `<div class="empty-state">Добавьте операции, чтобы увидеть динамику</div>`;
    return;
  }

  const maxVal = Math.max(1, ...items.flatMap((m) => [m.income, m.expense]));
  const width = 560;
  const height = 210;
  const padL = 12;
  const padR = 12;
  const padT = 18;
  const padB = 28;
  const plotH = height - padT - padB;
  const groupW = (width - padL - padR) / items.length;
  const barW = Math.min(20, Math.max(3, groupW * 0.3));
  const gap = mode === "month" ? 1 : 2;

  const gridLines = [0.25, 0.5, 0.75, 1]
    .map((f) => {
      const y = padT + plotH * (1 - f);
      return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 3" />`;
    })
    .join("");

  const bars = items
    .map((m, i) => {
      const centerX = padL + groupW * i + groupW / 2;
      const incH = m.income > 0 ? Math.max(3, (m.income / maxVal) * plotH) : 0;
      const expH = m.expense > 0 ? Math.max(3, (m.expense / maxVal) * plotH) : 0;
      const incY = padT + plotH - incH;
      const expY = padT + plotH - expH;

      let titleKey = m.month || m.date;
      let label = "";
      if (mode === "months") {
        const [, mm] = m.month.split("-");
        label = MONTHS_RU[Number(mm) - 1] || m.month;
      } else if (mode === "week") {
        const [, mm, dd] = m.date.split("-");
        label = `${dd}.${mm}`;
      } else {
        const [, , dd] = m.date.split("-");
        const dayNum = Number(dd);
        if (dayNum === 1 || dayNum % 5 === 0 || i === items.length - 1) {
          label = String(dayNum);
        }
      }

      const leftX = padL + groupW * i;
      const pctX = ((centerX / width) * 100).toFixed(2);
      const niceDate = m.date ? m.date.split("-").reverse().join(".") : `${label} ${m.month.slice(0, 4)}`;

      return `
        <g>
          ${incH > 0 ? `<rect x="${centerX - barW - gap / 2}" y="${incY}" width="${barW}" height="${incH}" rx="3" fill="var(--income)" />` : ""}
          ${expH > 0 ? `<rect x="${centerX + gap / 2}" y="${expY}" width="${barW}" height="${expH}" rx="3" fill="var(--expense)" />` : ""}
          ${label ? `<text x="${centerX}" y="${height - 8}" text-anchor="middle" fill="var(--text-muted)" font-size="11">${label}</text>` : ""}
          <rect class="bar-hit" x="${leftX}" y="${padT}" width="${groupW}" height="${plotH}" rx="4"
            data-tip-title="${esc(niceDate)}" data-tip-inc="${m.income}" data-tip-exp="${m.expense}" data-tip-x="${pctX}" />
        </g>`;
    })
    .join("");

  wrap.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto">${gridLines}${bars}</svg>
    <div class="chart-tooltip hidden" id="barTooltip"></div>
  `;

  const tip = $("barTooltip");
  const showTip = (el) => {
    const title = el.dataset.tipTitle;
    const inc = Number(el.dataset.tipInc || 0);
    const exp = Number(el.dataset.tipExp || 0);
    const xPct = Math.min(84, Math.max(16, Number(el.dataset.tipX || 50)));
    tip.style.left = `${xPct}%`;
    tip.innerHTML = `
      <div class="chart-tooltip-title">${esc(title)}</div>
      <div class="chart-tooltip-row"><span class="muted">Доходы:</span><span style="color:var(--income);font-weight:600">+${fmtMoney(inc)}</span></div>
      <div class="chart-tooltip-row"><span class="muted">Расходы:</span><span style="color:var(--expense);font-weight:600">−${fmtMoney(exp)}</span></div>
    `;
    tip.classList.remove("hidden");
  };
  wrap.querySelectorAll(".bar-hit").forEach((rect) => {
    rect.addEventListener("mouseenter", () => showTip(rect));
    rect.addEventListener("click", (e) => {
      e.stopPropagation();
      showTip(rect);
    });
  });
  wrap.addEventListener("mouseleave", () => tip.classList.add("hidden"));
}

function renderBudgets() {
  const list = $("budgetsList");
  const budgeted = (state.summary?.expense_by_category || []).filter((c) => c.budget_limit > 0);
  if (budgeted.length === 0) {
    list.innerHTML = `<div class="empty-state">Лимиты бюджета не заданы. Вы можете настроить их во вкладке «Счета и категории».</div>`;
    return;
  }

  list.innerHTML = budgeted
    .map((c) => {
      const pct = Math.min(100, Math.round((c.total / c.budget_limit) * 100));
      const over = c.total > c.budget_limit;
      const color = over ? "var(--expense)" : pct >= 80 ? "var(--warn)" : "var(--income)";
      return `
        <div>
          <div class="budget-item-head">
            <span>${esc(c.icon)} ${esc(c.name)}</span>
            <span class="budget-nums" style="${over ? "color:var(--expense);font-weight:600" : ""}">
              ${fmtMoney(c.total)} / ${fmtMoney(c.budget_limit)} (${Math.round((c.total / c.budget_limit) * 100)}%)
            </span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%;background:${color}"></div>
          </div>
        </div>`;
    })
    .join("");
}

function txRowHtml(t) {
  const isTransfer = t.type === "transfer";
  const icon = isTransfer ? "🔁" : t.category_icon || "📦";
  const color = isTransfer ? "#8b5cf6" : t.category_color || "#64748b";
  const title = isTransfer
    ? `Перевод: ${t.account_name} → ${t.to_account_name}`
    : t.category_name || "Без категории";
  const metaParts = [t.account_name];
  if (t.note) metaParts.push(t.note);
  if (t.type === "expense" && Number(t.debt_amount) > 0) {
    const own = Math.max(0, t.amount - Number(t.debt_amount));
    const who = t.debt_person || "долг";
    metaParts.push(
      t.debt_settled
        ? `✓ ${who} вернул(а) ${fmtMoney(t.debt_amount)}`
        : `себе ${fmtMoney(own)} · вернёт ${who}: ${fmtMoney(t.debt_amount)}`
    );
  }

  const amountText =
    t.type === "income"
      ? fmtMoney(t.amount, true)
      : t.type === "expense"
      ? fmtMoney(-t.amount, true)
      : fmtMoney(t.amount);

  return `
    <div class="tx-row" data-tx-id="${t.id}">
      <div class="tx-icon" style="background:${esc(color)}22; color:${esc(color)}">${esc(icon)}</div>
      <div class="tx-info">
        <div class="tx-title">${esc(title)}</div>
        <div class="tx-meta">${esc(t.date)} · ${esc(metaParts.join(" · "))}</div>
      </div>
      <div class="tx-amount ${esc(t.type)}">${amountText}</div>
    </div>`;
}

function renderRecentTx() {
  const list = $("recentTxList");
  const recent = state.transactions.slice(0, 6);
  if (recent.length === 0) {
    list.innerHTML = `<div class="empty-state">Операций пока нет. Нажмите «＋ Операция», чтобы добавить первую.</div>`;
    return;
  }
  list.innerHTML = recent.map(txRowHtml).join("");
}

function renderDebts() {
  const listEl = $("debtsList");
  if (!listEl) return;

  const combined = [
    ...state.debts.map((d) => ({
      kind: "debt",
      id: d.id,
      person: d.person,
      amount: Number(d.amount),
      date: d.date,
      direction: d.direction || "owed_to_me",
      note: d.note || ((d.direction || "owed_to_me") === "i_owe" ? "Я занял" : "Дал в долг"),
      settled: Boolean(d.settled),
    })),
    ...state.transactions
      .filter((t) => t.type === "expense" && Number(t.debt_amount) > 0)
      .map((t) => ({
        kind: "tx",
        id: t.id,
        person: t.debt_person || "Без имени",
        amount: Number(t.debt_amount),
        date: t.date,
        direction: "owed_to_me",
        note: `Из чека: ${t.category_name || "Расход"}${t.note ? " · " + t.note : ""}`,
        settled: Boolean(t.debt_settled),
      })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const byDir = combined.filter((d) => d.direction === state.debtDir);
  const activeTotal = byDir.filter((d) => !d.settled).reduce((acc, d) => acc + d.amount, 0);
  $("debtsTotalBadge").textContent = fmtMoney(activeTotal);

  const visible = byDir.filter((d) => (state.debtTab === "settled" ? d.settled : !d.settled));
  if (visible.length === 0) {
    listEl.innerHTML = `<div class="empty-state">${
      state.debtTab === "settled"
        ? "Закрытых долгов пока нет."
        : state.debtDir === "i_owe"
        ? "Ты никому ничего не должен 🎉"
        : "Никто ничего не должен 🎉"
    }</div>`;
    return;
  }

  listEl.innerHTML = visible
    .map(
      (d) => `
      <div class="debt-row ${d.direction === "i_owe" ? "i-owe" : ""} ${d.settled ? "settled" : ""}">
        <input type="checkbox" class="debt-checkbox" data-debt-kind="${d.kind}" data-debt-id="${d.id}" ${d.settled ? "checked" : ""} title="Отметить закрытие" />
        <div class="debt-info" data-open-debt-kind="${d.kind}" data-open-debt-id="${d.id}">
          <div class="debt-person">${esc(d.person)}</div>
          <div class="debt-meta">${esc(d.date)} · ${esc(d.note)}</div>
        </div>
        <div class="debt-sum">${fmtMoney(d.amount)}</div>
      </div>`
    )
    .join("");
}

function formatDateHeading(iso) {
  const today = todayISO();
  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  const yestIso = yest.toISOString().slice(0, 10);
  if (iso === today) return "Сегодня";
  if (iso === yestIso) return "Вчера";
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

function renderTransactions() {
  const list = $("allTxList");
  const txs = state.transactions;
  $("txCountBadge").textContent = txs.length;

  const ownExp = (t) => Math.max(0, t.amount - Number(t.debt_amount || 0));
  const inc = txs.filter((t) => t.type === "income").reduce((a, t) => a + t.amount, 0);
  const exp = txs.filter((t) => t.type === "expense").reduce((a, t) => a + ownExp(t), 0);
  $("txFilteredTotals").innerHTML = `
    <span style="color:var(--income)">+${fmtMoney(inc)}</span>
    <span style="color:var(--expense)">−${fmtMoney(exp)}</span>
  `;

  if (txs.length === 0) {
    list.innerHTML = `<div class="empty-state">По выбранным фильтрам операций не найдено.</div>`;
    return;
  }

  const dayTotals = new Map();
  for (const t of txs) {
    if (!dayTotals.has(t.date)) dayTotals.set(t.date, { income: 0, expense: 0 });
    const d = dayTotals.get(t.date);
    if (t.type === "income") d.income += t.amount;
    else if (t.type === "expense") d.expense += ownExp(t);
  }

  let html = "";
  let lastDate = "";
  const isDateSorted = (state.filters.sort || "date_desc").startsWith("date_");
  for (const t of txs) {
    if (isDateSorted && t.date !== lastDate) {
      lastDate = t.date;
      const dt = dayTotals.get(t.date) || { income: 0, expense: 0 };
      const parts = [];
      if (dt.income > 0) parts.push(`<span style="color:var(--income)">+${fmtMoney(dt.income)}</span>`);
      if (dt.expense > 0) parts.push(`<span style="color:var(--expense)">−${fmtMoney(dt.expense)}</span>`);
      html += `
        <div class="tx-date-header">
          <span>${esc(formatDateHeading(t.date))}</span>
          ${parts.length ? `<span class="tx-day-totals">${parts.join("")}</span>` : ""}
        </div>`;
    }
    html += txRowHtml(t);
  }
  list.innerHTML = html;
}

function renderManage() {
  $("accountsManageList").innerHTML = state.accounts
    .map(
      (a) => `
      <div class="manage-row">
        <div class="manage-left">
          <div class="acc-badge" style="background:${esc(a.color)}22;color:${esc(a.color)}">${esc(a.icon)}</div>
          <div>
            <div style="font-weight:600">${esc(a.name)}</div>
            <div class="muted" style="font-size:12px">Баланс: ${fmtMoney(a.balance)}</div>
          </div>
        </div>
        <div class="manage-actions">
          <button class="btn btn-sm btn-secondary" data-edit-acc="${a.id}">Изм.</button>
          <button class="btn btn-sm btn-danger" data-del-acc="${a.id}">✕</button>
        </div>
      </div>`
    )
    .join("");

  $("categoriesManageList").innerHTML = state.categories
    .map(
      (c) => `
      <div class="manage-row">
        <div class="manage-left">
          <div class="acc-badge" style="background:${esc(c.color)}22;color:${esc(c.color)}">${esc(c.icon)}</div>
          <div>
            <div style="font-weight:600">${esc(c.name)} <span class="muted" style="font-size:11.5px">(${c.type === "income" ? "доход" : "расход"})</span></div>
            ${c.type === "expense" ? `<div class="muted" style="font-size:12px">Лимит: ${c.budget_limit > 0 ? fmtMoney(c.budget_limit) : "не задан"}</div>` : ""}
          </div>
        </div>
        <div class="manage-actions">
          <button class="btn btn-sm btn-secondary" data-edit-cat="${c.id}">Изм.</button>
          <button class="btn btn-sm btn-danger" data-del-cat="${c.id}">✕</button>
        </div>
      </div>`
    )
    .join("");
}

function populateFilterSelects() {
  const catSel = $("filterCategory");
  const prevCat = catSel.value;
  catSel.innerHTML = `<option value="">Все категории</option>` +
    state.categories.map((c) => `<option value="${c.id}">${esc(c.icon)} ${esc(c.name)}</option>`).join("");
  catSel.value = prevCat;

  const accSel = $("filterAccount");
  const prevAcc = accSel.value;
  accSel.innerHTML = `<option value="">Все счета</option>` +
    state.accounts.map((a) => `<option value="${a.id}">${esc(a.icon)} ${esc(a.name)}</option>`).join("");
  accSel.value = prevAcc;
}

// ---------- Modals ----------
function openModal(id) {
  const dlg = $(id);
  if (dlg && typeof dlg.showModal === "function" && !dlg.open) {
    dlg.showModal();
  }
}

function closeModal(id) {
  const dlg = $(id);
  if (dlg && typeof dlg.close === "function" && dlg.open) {
    dlg.close();
  }
}

let currentTxType = "expense";

function setTxModalType(type) {
  currentTxType = type;
  document.querySelectorAll("#txTypeSwitch .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.txType === type);
  });

  const isTransfer = type === "transfer";
  $("txCategoryGroup").classList.toggle("hidden", isTransfer);
  $("txToAccountGroup").classList.toggle("hidden", !isTransfer);
  $("txAccountLabel").textContent = isTransfer ? "Со счёта" : "Счёт";
  if ($("txDebtSection")) {
    $("txDebtSection").classList.toggle("hidden", type !== "expense");
  }

  if (!isTransfer) {
    const cats = state.categories.filter((c) => c.type === type);
    $("txCategory").innerHTML = cats
      .map((c) => `<option value="${c.id}">${esc(c.icon)} ${esc(c.name)}</option>`)
      .join("");
  }
}

function evalAmountExpr(raw) {
  const s = String(raw ?? "").replaceAll(",", ".").replaceAll(/\s+/g, "");
  if (!s) return NaN;
  if (!/^[0-9.+\-*/()]+$/.test(s)) return NaN;
  let pos = 0;
  function parseExpr() {
    let val = parseTerm();
    while (pos < s.length && (s[pos] === "+" || s[pos] === "-")) {
      const op = s[pos++];
      const rhs = parseTerm();
      val = op === "+" ? val + rhs : val - rhs;
    }
    return val;
  }
  function parseTerm() {
    let val = parseFactor();
    while (pos < s.length && (s[pos] === "*" || s[pos] === "/")) {
      const op = s[pos++];
      const rhs = parseFactor();
      if (op === "/") {
        if (rhs === 0) return NaN;
        val /= rhs;
      } else {
        val *= rhs;
      }
    }
    return val;
  }
  function parseFactor() {
    if (s[pos] === "+" || s[pos] === "-") {
      const sign = s[pos++] === "-" ? -1 : 1;
      return sign * parseFactor();
    }
    if (s[pos] === "(") {
      pos++;
      const val = parseExpr();
      if (s[pos] !== ")") return NaN;
      pos++;
      return val;
    }
    const start = pos;
    let dots = 0;
    while (pos < s.length && ((s[pos] >= "0" && s[pos] <= "9") || s[pos] === ".")) {
      if (s[pos] === ".") dots++;
      pos++;
    }
    if (pos === start || dots > 1) return NaN;
    return Number(s.slice(start, pos));
  }
  const res = parseExpr();
  if (pos !== s.length || !Number.isFinite(res)) return NaN;
  return Math.round(res * 100) / 100;
}

function updateOwnSharePreview() {
  const rawAmt = $("txAmount").value;
  const total = evalAmountExpr(rawAmt);
  const hasOp = /[+\-*/]/.test(rawAmt.replace(/^-/, ""));
  $("txAmountCalc").textContent = hasOp && Number.isFinite(total) ? `= ${fmtMoney(total)}` : "";
  const debt = evalAmountExpr($("txDebtAmount").value);
  const safeTotal = Number.isFinite(total) ? total : 0;
  const safeDebt = Number.isFinite(debt) && debt > 0 ? debt : 0;
  const own = Math.max(0, safeTotal - safeDebt);
  $("txOwnShare").textContent = safeDebt > 0 ? `Твои траты: ${fmtMoney(own)}` : "";
  $("txDebtSettledWrap").classList.toggle("hidden", safeDebt <= 0);
}

function openTxModal(tx = null) {
  const accHtml = state.accounts
    .map((a) => `<option value="${a.id}">${esc(a.icon)} ${esc(a.name)} (${fmtMoney(a.balance)})</option>`)
    .join("");
  $("txAccount").innerHTML = accHtml;
  $("txToAccount").innerHTML = accHtml;
  if (state.accounts.length > 1) {
    $("txToAccount").value = String(state.accounts[1].id);
  }

  if (tx) {
    $("txModalTitle").textContent = "Редактировать операцию";
    $("txId").value = tx.id;
    setTxModalType(tx.type);
    $("txAmount").value = tx.amount;
    if (tx.category_id) $("txCategory").value = String(tx.category_id);
    $("txAccount").value = String(tx.account_id);
    if (tx.to_account_id) $("txToAccount").value = String(tx.to_account_id);
    $("txDate").value = tx.date;
    $("txNote").value = tx.note || "";
    $("txDebtAmount").value = tx.debt_amount > 0 ? tx.debt_amount : "";
    $("txDebtPerson").value = tx.debt_person || "";
    $("txDebtSettled").checked = Boolean(tx.debt_settled);
    $("btnDeleteTx").classList.remove("hidden");
  } else {
    $("txModalTitle").textContent = "Новая операция";
    $("txId").value = "";
    setTxModalType("expense");
    $("txAmount").value = "";
    $("txDate").value = todayISO();
    $("txNote").value = "";
    $("txDebtAmount").value = "";
    $("txDebtPerson").value = "";
    $("txDebtSettled").checked = false;
    $("btnDeleteTx").classList.add("hidden");
  }
  updateOwnSharePreview();
  openModal("txModal");
  setTimeout(() => $("txAmount").focus(), 50);
}

let currentDebtDir = "owed_to_me";

function setDebtModalDirection(dir) {
  currentDebtDir = dir === "i_owe" ? "i_owe" : "owed_to_me";
  document.querySelectorAll("#debtDirectionSwitch .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.debtModalDir === currentDebtDir);
  });
  const isIOwe = currentDebtDir === "i_owe";
  $("debtPersonLabel").textContent = isIOwe ? "Кому я должен" : "Кто должен";
  $("debtAccountLabel").textContent = isIOwe ? "На какой счёт получил" : "С какого счёта дал";
  $("debtSettledLabel").textContent = isIOwe ? "Уже отдал" : "Уже вернули";
  const firstOpt = $("debtAccount").querySelector('option[value=""]');
  if (firstOpt) firstOpt.textContent = isIOwe ? "Не зачислять на счёт" : "Не списывать со счёта";
}

function openDebtModal(debt = null) {
  const dir = debt ? (debt.direction || "owed_to_me") : state.debtDir;
  const accOptions =
    `<option value="">${dir === "i_owe" ? "Не зачислять на счёт" : "Не списывать со счёта"}</option>` +
    state.accounts.map((a) => `<option value="${a.id}">${esc(a.icon)} ${esc(a.name)} (${fmtMoney(a.balance)})</option>`).join("");
  $("debtAccount").innerHTML = accOptions;
  setDebtModalDirection(dir);

  if (debt) {
    $("debtModalTitle").textContent = "Редактировать долг";
    $("debtId").value = debt.id;
    $("debtPerson").value = debt.person;
    $("debtAmount").value = debt.amount;
    $("debtDate").value = debt.date;
    $("debtAccount").value = debt.account_id ? String(debt.account_id) : "";
    $("debtNote").value = debt.note || "";
    $("debtSettled").checked = Boolean(debt.settled);
    $("btnDeleteDebt").classList.remove("hidden");
  } else {
    $("debtModalTitle").textContent = dir === "i_owe" ? "Я занял в долг" : "Дал в долг";
    $("debtId").value = "";
    $("debtPerson").value = "";
    $("debtAmount").value = "";
    $("debtDate").value = todayISO();
    $("debtAccount").value = state.accounts[0] ? String(state.accounts[0].id) : "";
    $("debtNote").value = "";
    $("debtSettled").checked = false;
    $("btnDeleteDebt").classList.add("hidden");
  }
  openModal("debtModal");
  setTimeout(() => $("debtPerson").focus(), 50);
}

let pendingSettle = null;

function openSettleModal(kind, id, person, amount, defaultAccId, direction = "owed_to_me") {
  pendingSettle = { kind, id, direction };
  const isIOwe = direction === "i_owe";
  $("settleModalTitle").textContent = isIOwe ? "С какого счёта отдал?" : "Куда вернули деньги?";
  $("settleInfo").textContent = isIOwe ? `Отдаёшь ${person} ${fmtMoney(amount)}` : `${person} возвращает ${fmtMoney(amount)}`;
  $("settleAccountLabel").textContent = isIOwe ? "Счёт списания" : "Счёт зачисления";
  $("btnSettleCredit").textContent = isIOwe ? "Списать со счёта" : "Зачислить на счёт";
  $("settleAccount").innerHTML = state.accounts
    .map((a) => `<option value="${a.id}">${esc(a.icon)} ${esc(a.name)} (${fmtMoney(a.balance)})</option>`)
    .join("");
  if (defaultAccId && state.accounts.some((a) => a.id === Number(defaultAccId))) {
    $("settleAccount").value = String(defaultAccId);
  }
  openModal("settleModal");
}

// ---------- Batch Modal ----------
let batchItems = [];
let batchPrevDate = "";

function shiftISODate(iso, deltaDays) {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? new Date(iso + "T00:00:00") : new Date();
  base.setDate(base.getDate() + deltaDays);
  const pad = (n) => String(n).padStart(2, "0");
  return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
}

function makeEmptyBatchRow(dateStr) {
  const defaultExpCat = state.categories.find((c) => c.type === "expense")?.id || "";
  return { type: "expense", amount: "", category_id: defaultExpCat, note: "", date: dateStr };
}

function updateBatchTotals() {
  let inc = 0;
  let exp = 0;
  let valid = 0;
  for (const it of batchItems) {
    const val = evalAmountExpr(it.amount);
    if (Number.isFinite(val) && val > 0) {
      valid++;
      if (it.type === "income") inc += val;
      else exp += val;
    }
  }
  $("batchTotals").innerHTML = `
    <span style="color:var(--income)">+${fmtMoney(inc)}</span>
    <span style="color:var(--expense)">−${fmtMoney(exp)}</span>
  `;
  $("btnBatchSave").textContent = `Сохранить всё (${valid})`;
  $("btnBatchSave").disabled = valid === 0;
}

function renderBatchRows() {
  const expCats = state.categories.filter((c) => c.type === "expense");
  const incCats = state.categories.filter((c) => c.type === "income");
  $("batchRows").innerHTML = batchItems
    .map((it, i) => {
      const isExp = it.type === "expense";
      const cats = isExp ? expCats : incCats;
      const catOpts = cats
        .map((c) => `<option value="${c.id}" ${Number(it.category_id) === c.id ? "selected" : ""}>${esc(c.icon)} ${esc(c.name)}</option>`)
        .join("");
      return `
        <div class="batch-row" data-batch-idx="${i}">
          <button type="button" class="batch-type-btn ${it.type}" data-batch-toggle="${i}" title="Расход / Доход">${isExp ? "−" : "+"}</button>
          <input type="text" inputmode="decimal" class="input batch-amt" data-batch-field="amount" data-batch-idx="${i}" value="${esc(it.amount)}" placeholder="Сумма" />
          <select class="select batch-cat" data-batch-field="category_id" data-batch-idx="${i}">${catOpts}</select>
          <input type="text" class="input batch-note" data-batch-field="note" data-batch-idx="${i}" value="${esc(it.note)}" placeholder="Комментарий" maxlength="300" />
          <input type="date" class="input batch-date" data-batch-field="date" data-batch-idx="${i}" value="${esc(it.date)}" />
          <button type="button" class="batch-del-btn" data-batch-del="${i}" aria-label="Удалить строку">✕</button>
        </div>`;
    })
    .join("");
  updateBatchTotals();
}

function openBatchModal() {
  $("batchAccount").innerHTML = state.accounts
    .map((a) => `<option value="${a.id}">${esc(a.icon)} ${esc(a.name)} (${fmtMoney(a.balance)})</option>`)
    .join("");
  const today = todayISO();
  batchPrevDate = today;
  $("batchDate").value = today;
  batchItems = [makeEmptyBatchRow(today), makeEmptyBatchRow(today)];
  renderBatchRows();
  openModal("batchModal");
  setTimeout(() => $("batchRows").querySelector(".batch-amt")?.focus(), 50);
}

function openAccountModal(acc = null) {
  if (acc) {
    $("accModalTitle").textContent = "Редактировать счёт";
    $("accId").value = acc.id;
    $("accName").value = acc.name;
    $("accType").value = acc.type;
    $("accInitial").value = acc.initial_balance;
    $("accIcon").value = acc.icon;
    $("accColor").value = acc.color;
  } else {
    $("accModalTitle").textContent = "Новый счёт";
    $("accId").value = "";
    $("accName").value = "";
    $("accType").value = "card";
    $("accInitial").value = 0;
    $("accIcon").value = "💳";
    $("accColor").value = "#3b82f6";
  }
  openModal("accountModal");
}

function openCategoryModal(cat = null) {
  if (cat) {
    $("catModalTitle").textContent = "Редактировать категорию";
    $("catId").value = cat.id;
    $("catName").value = cat.name;
    $("catType").value = cat.type;
    $("catTypeGroup").classList.add("hidden");
    $("catIcon").value = cat.icon;
    $("catColor").value = cat.color;
    $("catBudget").value = cat.budget_limit;
    $("catBudgetGroup").classList.toggle("hidden", cat.type !== "expense");
  } else {
    $("catModalTitle").textContent = "Новая категория";
    $("catId").value = "";
    $("catName").value = "";
    $("catType").value = "expense";
    $("catTypeGroup").classList.remove("hidden");
    $("catIcon").value = "📦";
    $("catColor").value = "#3b82f6";
    $("catBudget").value = 0;
    $("catBudgetGroup").classList.remove("hidden");
  }
  openModal("categoryModal");
}

function switchTab(tab) {
  if (state.activeTab === tab) return;
  const updateDOM = () => {
    state.activeTab = tab;
    $("pageTitle").textContent = TAB_TITLES[tab] || "FinTrack";
    document.querySelectorAll(".nav-item, .mobile-nav-item").forEach((el) => {
      el.classList.toggle("active", el.dataset.tab === tab);
    });
    document.querySelectorAll(".tab-panel").forEach((el) => {
      el.classList.toggle("active", el.id === `tab-${tab}`);
    });
    $("periodBar").classList.toggle("hidden", tab === "manage" || tab === "settings");
  };

  if (!document.startViewTransition) {
    updateDOM();
    $("pageTitle")?.focus({ preventScroll: true });
    return;
  }
  const transition = document.startViewTransition(updateDOM);
  transition.finished.finally(() => {
    $("pageTitle")?.focus({ preventScroll: true });
  });
}

// ---------- Event Listeners ----------
function initEvents() {
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.goto));
  });

  $("btnNewTxSidebar").addEventListener("click", () => openTxModal());
  $("btnNewTxTop").addEventListener("click", () => openTxModal());
  $("btnBatchTxSidebar").addEventListener("click", () => openBatchModal());
  $("btnBatchTxTop").addEventListener("click", () => openBatchModal());

  document.querySelectorAll("[data-tx-date-offset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      $("txDate").value = shiftISODate(todayISO(), Number(btn.dataset.txDateOffset));
    });
  });
  document.querySelectorAll("[data-tx-date-step]").forEach((btn) => {
    btn.addEventListener("click", () => {
      $("txDate").value = shiftISODate($("txDate").value, Number(btn.dataset.txDateStep));
    });
  });

  // Batch modal events
  const applyBatchBaseDate = (newDate) => {
    $("batchDate").value = newDate;
    batchItems.forEach((it) => {
      if (it.date === batchPrevDate) it.date = newDate;
    });
    batchPrevDate = newDate;
    renderBatchRows();
  };
  $("batchDate").addEventListener("change", (e) => applyBatchBaseDate(e.target.value));
  $("btnBatchToday").addEventListener("click", () => applyBatchBaseDate(todayISO()));
  $("btnBatchYest").addEventListener("click", () => applyBatchBaseDate(shiftISODate(todayISO(), -1)));
  $("btnBatchMinus1").addEventListener("click", () => applyBatchBaseDate(shiftISODate($("batchDate").value, -1)));

  $("btnBatchAddRow").addEventListener("click", () => {
    const lastDate = batchItems[batchItems.length - 1]?.date || $("batchDate").value;
    batchItems.push(makeEmptyBatchRow(lastDate));
    renderBatchRows();
    const amts = $("batchRows").querySelectorAll(".batch-amt");
    amts[amts.length - 1]?.focus();
  });

  $("batchRows").addEventListener("click", (e) => {
    const toggleBtn = e.target.closest("[data-batch-toggle]");
    if (toggleBtn) {
      const idx = Number(toggleBtn.dataset.batchToggle);
      const it = batchItems[idx];
      it.type = it.type === "expense" ? "income" : "expense";
      it.category_id = state.categories.find((c) => c.type === it.type)?.id || "";
      renderBatchRows();
      return;
    }
    const delBtn = e.target.closest("[data-batch-del]");
    if (delBtn) {
      if (batchItems.length <= 1) {
        batchItems[0] = makeEmptyBatchRow($("batchDate").value);
      } else {
        batchItems.splice(Number(delBtn.dataset.batchDel), 1);
      }
      renderBatchRows();
    }
  });

  $("batchRows").addEventListener("input", (e) => {
    const field = e.target.dataset?.batchField;
    if (!field) return;
    const idx = Number(e.target.dataset.batchIdx);
    if (!batchItems[idx]) return;
    batchItems[idx][field] = e.target.value;
    if (field === "amount") updateBatchTotals();
  });

  $("batchRows").addEventListener("change", (e) => {
    const field = e.target.dataset?.batchField;
    if (!field) return;
    const idx = Number(e.target.dataset.batchIdx);
    if (!batchItems[idx]) return;
    batchItems[idx][field] = e.target.value;
  });

  $("batchRows").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.dataset?.batchField === "note") {
      e.preventDefault();
      $("btnBatchAddRow").click();
    }
  });

  $("btnBatchSave").addEventListener("click", async () => {
    const account_id = Number($("batchAccount").value);
    const payloadItems = [];
    for (let i = 0; i < batchItems.length; i++) {
      const it = batchItems[i];
      if (!String(it.amount || "").trim()) continue;
      const amt = evalAmountExpr(it.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        toast(`Некорректная сумма в строке ${i + 1}`, "error");
        return;
      }
      payloadItems.push({
        type: it.type,
        amount: amt,
        category_id: Number(it.category_id),
        account_id,
        date: it.date || $("batchDate").value,
        note: String(it.note || "").trim(),
      });
    }
    if (payloadItems.length === 0) {
      toast("Введите хотя бы одну сумму", "error");
      return;
    }
    try {
      const res = await api("/api/transactions/batch", {
        method: "POST",
        body: JSON.stringify({ items: payloadItems }),
      });
      toast(`Добавлено операций: ${res.inserted}`, "success");
      closeModal("batchModal");
      await refreshAll();
      maybeAutoSync();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
  });

  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => { pressedOutside = outside(e, dialog); });
      dialog.addEventListener("pointerup", (e) => { if (pressedOutside && outside(e, dialog)) dialog.close(); });
    }
  }

  // Период
  $("periodPreset").addEventListener("change", async (e) => {
    state.period = e.target.value;
    $("customDates").classList.toggle("hidden", state.period !== "custom");
    if (state.period !== "custom") {
      [state.dateFrom, state.dateTo] = computePeriodDates(state.period);
      await refreshAll();
    }
  });
  $("dateFrom").addEventListener("change", async (e) => {
    state.dateFrom = e.target.value;
    await refreshAll();
  });
  $("dateTo").addEventListener("change", async (e) => {
    state.dateTo = e.target.value;
    await refreshAll();
  });

  // Income KPI card hover/tap tooltip
  const incCard = $("kpiIncomeCard");
  const incTip = $("incomeKpiTooltip");
  if (incCard && incTip) {
    incCard.addEventListener("mouseenter", () => incTip.classList.remove("hidden"));
    incCard.addEventListener("mouseleave", () => incTip.classList.add("hidden"));
    incCard.addEventListener("click", (e) => {
      e.stopPropagation();
      incTip.classList.toggle("hidden");
    });
    document.addEventListener("click", () => incTip.classList.add("hidden"));
  }

  // Donut toggle
  document.querySelectorAll("#donutMode .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.donutMode = btn.dataset.mode;
      document.querySelectorAll("#donutMode .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderDonut();
    });
  });

  // Bar chart mode toggle
  document.querySelectorAll("#barMode .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.barMode = btn.dataset.barMode;
      document.querySelectorAll("#barMode .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderBarChart();
    });
  });

  // Theme
  const toggleTheme = async (targetTheme) => {
    const next = targetTheme || (state.settings.theme === "dark" ? "light" : "dark");
    await api("/api/settings", { method: "PUT", body: JSON.stringify({ theme: next }) });
    state.settings.theme = next;
    applyTheme(next);
  };
  $("btnTheme").addEventListener("click", () => toggleTheme());
  document.querySelectorAll("#themeSegmented .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => toggleTheme(btn.dataset.themeVal));
  });

  // Accent color
  const setAccent = async (color) => {
    applyAccent(color);
    state.settings.accent_color = color;
    await api("/api/settings", { method: "PUT", body: JSON.stringify({ accent_color: color }) });
  };
  document.querySelectorAll("#accentSwatches .swatch-btn").forEach((btn) => {
    btn.addEventListener("click", () => setAccent(btn.dataset.accent));
  });
  $("settingAccentColor").addEventListener("change", (e) => setAccent(e.target.value));

  // Currency
  $("settingCurrency").addEventListener("change", async (e) => {
    await api("/api/settings", { method: "PUT", body: JSON.stringify({ currency: e.target.value }) });
    toast("Валюта обновлена", "success");
    await refreshAll();
  });

  // Filters
  let searchTimer = null;
  $("filterSearch").addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.filters.q = e.target.value.trim();
      refreshAll();
    }, 200);
  });
  for (const [id, key] of [
    ["filterType", "type"],
    ["filterCategory", "category_id"],
    ["filterAccount", "account_id"],
    ["filterSort", "sort"],
  ]) {
    $(id).addEventListener("change", (e) => {
      state.filters[key] = e.target.value;
      refreshAll();
    });
  }

  // Click on transaction row
  document.addEventListener("click", (e) => {
    const row = e.target.closest(".tx-row");
    if (row) {
      const tx = state.transactions.find((t) => t.id === Number(row.dataset.txId));
      if (tx) openTxModal(tx);
    }
  });

  // Tx Modal type switch & submit
  document.querySelectorAll("#txTypeSwitch .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => setTxModalType(btn.dataset.txType));
  });

  $("txAmount").addEventListener("input", updateOwnSharePreview);
  $("txDebtAmount").addEventListener("input", updateOwnSharePreview);

  for (const fieldId of ["txAmount", "txDebtAmount", "debtAmount"]) {
    $(fieldId).addEventListener("blur", () => {
      const val = evalAmountExpr($(fieldId).value);
      if (Number.isFinite(val) && val >= 0) {
        $(fieldId).value = val === 0 && fieldId === "txDebtAmount" ? "" : String(val);
        updateOwnSharePreview();
      }
    });
  }

  $("txForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("txId").value;
    const parsedAmt = evalAmountExpr($("txAmount").value);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      toast("Введите корректную сумму", "error");
      return;
    }
    const parsedDebt = $("txDebtAmount").value.trim() ? evalAmountExpr($("txDebtAmount").value) : 0;
    if (!Number.isFinite(parsedDebt) || parsedDebt < 0) {
      toast("Введите корректную сумму долга", "error");
      return;
    }
    const debtAmt = currentTxType === "expense" ? parsedDebt : 0;
    const payload = {
      type: currentTxType,
      amount: parsedAmt,
      category_id: currentTxType === "transfer" ? null : Number($("txCategory").value),
      account_id: Number($("txAccount").value),
      to_account_id: currentTxType === "transfer" ? Number($("txToAccount").value) : null,
      date: $("txDate").value,
      note: $("txNote").value.trim(),
      debt_amount: debtAmt,
      debt_person: debtAmt > 0 ? $("txDebtPerson").value.trim() : "",
      debt_settled: debtAmt > 0 ? $("txDebtSettled").checked : false,
    };
    try {
      if (id) {
        await api(`/api/transactions/${id}`, { method: "PUT", body: JSON.stringify(payload) });
        toast("Операция обновлена", "success");
      } else {
        await api("/api/transactions", { method: "POST", body: JSON.stringify(payload) });
        toast("Операция добавлена", "success");
      }
      closeModal("txModal");
      await refreshAll();
      maybeAutoSync();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  $("btnDeleteTx").addEventListener("click", async () => {
    const id = $("txId").value;
    if (!id) return;
    try {
      await api(`/api/transactions/${id}`, { method: "DELETE" });
      toast("Операция удалена", "success");
      closeModal("txModal");
      await refreshAll();
      maybeAutoSync();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  // Accounts CRUD
  $("btnAddAccount").addEventListener("click", () => openAccountModal());
  $("accountForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("accId").value;
    const payload = {
      name: $("accName").value.trim(),
      type: $("accType").value,
      initial_balance: Number($("accInitial").value || 0),
      icon: $("accIcon").value.trim() || "💳",
      color: $("accColor").value,
    };
    try {
      if (id) {
        await api(`/api/accounts/${id}`, { method: "PUT", body: JSON.stringify(payload) });
        toast("Счёт обновлён", "success");
      } else {
        await api("/api/accounts", { method: "POST", body: JSON.stringify(payload) });
        toast("Счёт создан", "success");
      }
      closeModal("accountModal");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  $("accountsManageList").addEventListener("click", async (e) => {
    const editBtn = e.target.closest("[data-edit-acc]");
    if (editBtn) {
      const acc = state.accounts.find((a) => a.id === Number(editBtn.dataset.editAcc));
      if (acc) openAccountModal(acc);
      return;
    }
    const delBtn = e.target.closest("[data-del-acc]");
    if (delBtn) {
      try {
        await api(`/api/accounts/${delBtn.dataset.delAcc}`, { method: "DELETE" });
        toast("Счёт удалён", "success");
        await refreshAll();
      } catch (err) {
        toast(err.message, "error");
      }
    }
  });

  // Categories CRUD
  $("btnAddCategory").addEventListener("click", () => openCategoryModal());
  $("catType").addEventListener("change", (e) => {
    $("catBudgetGroup").classList.toggle("hidden", e.target.value !== "expense");
  });
  $("categoryForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("catId").value;
    const payload = {
      name: $("catName").value.trim(),
      type: $("catType").value,
      icon: $("catIcon").value.trim() || "📦",
      color: $("catColor").value,
      budget_limit: Number($("catBudget").value || 0),
    };
    try {
      if (id) {
        await api(`/api/categories/${id}`, { method: "PUT", body: JSON.stringify(payload) });
        toast("Категория обновлена", "success");
      } else {
        await api("/api/categories", { method: "POST", body: JSON.stringify(payload) });
        toast("Категория создана", "success");
      }
      closeModal("categoryModal");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  $("categoriesManageList").addEventListener("click", async (e) => {
    const editBtn = e.target.closest("[data-edit-cat]");
    if (editBtn) {
      const cat = state.categories.find((c) => c.id === Number(editBtn.dataset.editCat));
      if (cat) openCategoryModal(cat);
      return;
    }
    const delBtn = e.target.closest("[data-del-cat]");
    if (delBtn) {
      try {
        await api(`/api/categories/${delBtn.dataset.delCat}`, { method: "DELETE" });
        toast("Категория удалена", "success");
        await refreshAll();
      } catch (err) {
        toast(err.message, "error");
      }
    }
  });

  // Export CSV / JSON (Android share or browser download)
  const triggerExport = (filename, content, mime) => {
    if (window.AndroidBridge && typeof window.AndroidBridge.shareText === "function") {
      window.AndroidBridge.shareText(filename, content);
      return;
    }
    const blob = new Blob([content], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  };
  $("btnExportCsv").addEventListener("click", () => {
    triggerExport("fintrack-export.csv", window.LocalFinanceAPI.exportCSV(), "text/csv;charset=utf-8");
  });
  $("btnExportJson").addEventListener("click", () => {
    triggerExport("fintrack-backup.json", window.LocalFinanceAPI.exportJSON(), "application/json;charset=utf-8");
  });

  // Import / Demo / Reset
  $("importJsonInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api("/api/import/json", { method: "POST", body: JSON.stringify(parsed) });
      toast(`Импортировано операций: ${res.imported.transactions}`, "success");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      e.target.value = "";
    }
  });

  $("btnLoadDemo").addEventListener("click", async () => {
    try {
      const res = await api("/api/demo", { method: "POST" });
      toast(`Добавлено демо-операций: ${res.inserted}`, "success");
      switchTab("dashboard");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  $("btnResetAll").addEventListener("click", async () => {
    if (!confirm("Удалить все операции и вернуть счета/категории к исходным?")) return;
    try {
      await api("/api/reset", { method: "POST" });
      toast("Данные сброшены", "success");
      await refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  // Debts CRUD & toggle
  document.querySelectorAll("#debtsDirection .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.debtDir = btn.dataset.debtDir;
      document.querySelectorAll("#debtsDirection .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderDebts();
    });
  });

  document.querySelectorAll("#debtDirectionSwitch .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => setDebtModalDirection(btn.dataset.debtModalDir));
  });

  document.querySelectorAll("#debtsFilter .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.debtTab = btn.dataset.debtTab;
      document.querySelectorAll("#debtsFilter .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderDebts();
    });
  });

  $("btnNewDebt").addEventListener("click", () => openDebtModal());

  $("debtForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("debtId").value;
    const accVal = $("debtAccount").value;
    const settled = $("debtSettled").checked;
    const parsedDebt = evalAmountExpr($("debtAmount").value);
    if (!Number.isFinite(parsedDebt) || parsedDebt <= 0) {
      toast("Введите корректную сумму долга", "error");
      return;
    }
    const payload = {
      person: $("debtPerson").value.trim(),
      amount: parsedDebt,
      date: $("debtDate").value,
      direction: currentDebtDir,
      account_id: accVal ? Number(accVal) : null,
      note: $("debtNote").value.trim(),
      settled,
      settled_account_id: settled && accVal ? Number(accVal) : null,
    };
    try {
      if (id) {
        await api(`/api/debts/${id}`, { method: "PUT", body: JSON.stringify(payload) });
        toast("Долг обновлён", "success");
      } else {
        await api("/api/debts", { method: "POST", body: JSON.stringify(payload) });
        toast("Долг записан", "success");
      }
      closeModal("debtModal");
      await refreshAll();
      maybeAutoSync();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  $("btnDeleteDebt").addEventListener("click", async () => {
    const id = $("debtId").value;
    if (!id) return;
    try {
      await api(`/api/debts/${id}`, { method: "DELETE" });
      toast("Запись о долге удалена", "success");
      closeModal("debtModal");
      await refreshAll();
      maybeAutoSync();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  async function applySettle(kind, id, settled, accountId = null) {
    if (kind === "tx") {
      await api(`/api/transactions/${id}/settle`, {
        method: "POST",
        body: JSON.stringify({ settled, account_id: accountId }),
      });
    } else {
      await api(`/api/debts/${id}`, {
        method: "PUT",
        body: JSON.stringify({ settled, settled_account_id: accountId }),
      });
    }
    toast(
      settled
        ? accountId
          ? "Долг закрыт, баланс счёта пополнен"
          : "Отмечено как возвращённое"
        : "Возвращено в активные долги",
      "success"
    );
    await refreshAll();
    maybeAutoSync();
  }

  $("btnSettleOnly").addEventListener("click", async () => {
    if (!pendingSettle) return;
    const { kind, id } = pendingSettle;
    pendingSettle = null;
    closeModal("settleModal");
    try {
      await applySettle(kind, id, true, null);
    } catch (err) {
      toast(err.message, "error");
      await refreshAll();
    }
  });

  $("btnSettleCredit").addEventListener("click", async () => {
    if (!pendingSettle) return;
    const { kind, id } = pendingSettle;
    const accId = Number($("settleAccount").value);
    pendingSettle = null;
    closeModal("settleModal");
    try {
      await applySettle(kind, id, true, accId);
    } catch (err) {
      toast(err.message, "error");
      await refreshAll();
    }
  });

  $("debtsList").addEventListener("change", async (e) => {
    const cb = e.target.closest(".debt-checkbox");
    if (!cb) return;
    const kind = cb.dataset.debtKind;
    const id = Number(cb.dataset.debtId);
    const settled = cb.checked;
    if (settled) {
      let person = "";
      let amount = 0;
      let defaultAccId = state.accounts[0]?.id;
      let dir = "owed_to_me";
      if (kind === "tx") {
        const tx = state.transactions.find((t) => t.id === id);
        person = tx?.debt_person || "Должник";
        amount = Number(tx?.debt_amount || 0);
        defaultAccId = tx?.account_id || defaultAccId;
      } else {
        const d = state.debts.find((x) => x.id === id);
        person = d?.person || "Должник";
        amount = Number(d?.amount || 0);
        defaultAccId = d?.account_id || defaultAccId;
        dir = d?.direction || "owed_to_me";
      }
      cb.checked = false;
      openSettleModal(kind, id, person, amount, defaultAccId, dir);
      return;
    }
    try {
      await applySettle(kind, id, false, null);
    } catch (err) {
      cb.checked = true;
      toast(err.message, "error");
    }
  });

  $("debtsList").addEventListener("click", (e) => {
    const info = e.target.closest(".debt-info");
    if (!info) return;
    const kind = info.dataset.openDebtKind;
    const id = Number(info.dataset.openDebtId);
    if (kind === "tx") {
      const tx = state.transactions.find((t) => t.id === id);
      if (tx) openTxModal(tx);
    } else {
      const debt = state.debts.find((d) => d.id === id);
      if (debt) openDebtModal(debt);
    }
  });

  // Cloud Sync (GitHub Gist)
  function maybeAutoSync() {
    if (state.settings.gist_autosync === "true" && state.settings.gist_token) {
      api("/api/sync/push", { method: "POST" }).catch(() => {});
    }
  }

  const setSyncStatus = (msg, isError = false) => {
    const el = $("syncStatus");
    if (!el) return;
    el.textContent = msg;
    el.style.color = isError ? "var(--expense)" : "var(--text-muted)";
  };

  $("btnSyncSave").addEventListener("click", async () => {
    try {
      await api("/api/settings", {
        method: "PUT",
        body: JSON.stringify({
          gist_token: $("settingGistToken").value.trim(),
          gist_id: $("settingGistId").value.trim(),
          gist_autosync: $("settingGistAutosync").checked ? "true" : "false",
        }),
      });
      setSyncStatus("Настройки сохранены.");
      toast("Настройки синхронизации сохранены", "success");
      await refreshAll();
    } catch (err) {
      setSyncStatus(err.message, true);
      toast(err.message, "error");
    }
  });

  $("btnSyncPush").addEventListener("click", async () => {
    try {
      await api("/api/settings", {
        method: "PUT",
        body: JSON.stringify({
          gist_token: $("settingGistToken").value.trim(),
          gist_id: $("settingGistId").value.trim(),
          gist_autosync: $("settingGistAutosync").checked ? "true" : "false",
        }),
      });
      setSyncStatus("Выгрузка в облако...");
      toast("Выгрузка в облако...", "info");
      const res = await api("/api/sync/push", { method: "POST" });
      setSyncStatus(`Выгружено в Gist (${res.gist_id})`);
      toast("Успешно выгружено в GitHub Gist", "success");
      if (res.gist_id) $("settingGistId").value = res.gist_id;
      await refreshAll();
    } catch (err) {
      setSyncStatus(`Ошибка: ${err.message}`, true);
      toast(err.message, "error");
    }
  });

  $("btnSyncPull").addEventListener("click", async () => {
    try {
      await api("/api/settings", {
        method: "PUT",
        body: JSON.stringify({
          gist_token: $("settingGistToken").value.trim(),
          gist_id: $("settingGistId").value.trim(),
          gist_autosync: $("settingGistAutosync").checked ? "true" : "false",
        }),
      });
      setSyncStatus("Загрузка из облака...");
      toast("Загрузка из облака...", "info");
      const res = await api("/api/sync/pull", { method: "POST" });
      setSyncStatus(`Загружено операций: ${res.imported.transactions}`);
      toast(`Загружено операций: ${res.imported.transactions}`, "success");
      await refreshAll();
    } catch (err) {
      setSyncStatus(`Ошибка: ${err.message}`, true);
      toast(err.message, "error");
    }
  });

}

(async function init() {
  [state.dateFrom, state.dateTo] = computePeriodDates("this_month");
  initEvents();
  try {
    await refreshAll();
  } catch (err) {
    toast(`Не удалось загрузить данные: ${err.message}`, "error");
  }
})();
