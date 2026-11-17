const authScreen = document.getElementById('authScreen');
const dashboardScreen = document.getElementById('dashboardScreen');
const loginForm = document.getElementById('loginForm');
const signupForm = document.getElementById('signupForm');
const toast = document.getElementById('toast');
const toastMessage = document.getElementById('toastMessage');
const formEyebrow = document.getElementById('formEyebrow');
const formTitle = document.getElementById('formTitle');
const formSubtitle = document.getElementById('formSubtitle');
let toastTimer;
let activityPage = 0;
let notificationIndex = 0;
let currentEmail = '';
let loggedExpenses = [];
let loggedIncomes = [];
let savedBills = [];
let savedCycle = null;
let selectedBillId = null;
const dashboardNotifications = [
  'Unable to load dashboard data. Please check your connection and try again.',
  'Welcome! Start by logging your first expense or income.'
];

const defaultAccounts = { 'johndoe@email.com': '12345678' };
const demoEmail = 'johndoe@email.com';
const clearLegacyExpenseData = () => {
  const migrationKey = 'pocketMoneyCleanDashboardV1';
  if (localStorage.getItem(migrationKey) === 'true') return;
  Object.keys(localStorage)
    .filter((key) => key.startsWith('pocketMoneyExpenses:'))
    .forEach((key) => localStorage.removeItem(key));
  localStorage.setItem(migrationKey, 'true');
};
const getAccounts = () => ({ ...defaultAccounts, ...JSON.parse(localStorage.getItem('pocketMoneyAccounts') || '{}') });
const moneyFormat = (amount) => `₱${amount.toFixed(2)}`;
const getExpenseKey = () => `pocketMoneyExpenses:${currentEmail}`;
const getLoggedExpenses = () => JSON.parse(localStorage.getItem(getExpenseKey()) || '[]');
const getIncomeKey = () => `pocketMoneyIncomes:${currentEmail}`;
const getLoggedIncomes = () => JSON.parse(localStorage.getItem(getIncomeKey()) || '[]');
const getBillKey = () => `pocketMoneyBills:${currentEmail}`;
const getSavedBills = () => JSON.parse(localStorage.getItem(getBillKey()) || '[]');
const getCycleKey = () => `pocketMoneyAllowanceCycle:${currentEmail}`;
const getSavedCycle = () => JSON.parse(localStorage.getItem(getCycleKey()) || 'null');
const getTagValues = (form) => ['bills', 'food', 'transportation', 'entertainment', 'school', 'emergency'].map((name) => Number(form.elements[name].value));
const getTotalExpense = (values) => values.reduce((total, value) => total + value, 0);
const toCents = (amount) => Math.round(amount * 100);
const formatInputDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const addMonthsToDate = (value, months) => {
  const [year, month, day] = value.split('-').map(Number);
  const targetMonth = new Date(year, month - 1 + months, 1);
  const lastDay = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate();
  return formatInputDate(new Date(targetMonth.getFullYear(), targetMonth.getMonth(), Math.min(day, lastDay)));
};
const getCycleEndDate = (startDate, cycleType) => {
  if (!startDate) return '';
  if (cycleType === 'weekly') {
    const date = new Date(`${startDate}T00:00:00`);
    date.setDate(date.getDate() + 7);
    return formatInputDate(date);
  }
  return addMonthsToDate(startDate, 1);
};
const getCycleDurationDays = (startDate, endDate) => {
  const toUtcDay = (value) => {
    const [year, month, day] = value.split('-').map(Number);
    return Date.UTC(year, month - 1, day) / 86400000;
  };
  return toUtcDay(endDate) - toUtcDay(startDate);
};
const getCycleLimitTotal = (cycle) => {
  const duration = getCycleDurationDays(cycle.startDate, cycle.endDate);
  if (cycle.limitType === 'daily') return toCents(cycle.limitAmount * duration) / 100;
  if (cycle.limitType === 'weekly') return toCents(cycle.limitAmount * duration / 7) / 100;
  const [year, month] = cycle.startDate.split('-').map(Number);
  const daysInStartMonth = new Date(year, month, 0).getDate();
  return toCents(cycle.limitAmount * duration / daysInStartMonth) / 100;
};
const splitEqually = (total, count) => {
  const cents = toCents(total);
  const share = Math.floor(cents / count);
  return Array.from({ length: count }, (_, index) => (share + (index < cents % count ? 1 : 0)) / 100);
};
const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const formatDate = (date) => new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const showToast = (message) => {
  toastMessage.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
};
const setMode = (mode) => {
  const signup = mode === 'signup';
  loginForm.classList.toggle('hidden', signup);
  signupForm.classList.toggle('hidden', !signup);
  formEyebrow.textContent = signup ? 'START FRESH' : 'WELCOME BACK';
  formTitle.innerHTML = signup ? 'Make money<br><em>feel simpler.</em>' : 'Your money,<br><em>in focus.</em>';
  formSubtitle.textContent = signup ? 'Create your free account in a few seconds.' : 'Sign in to pick up where you left off.';
};
const showDashboard = (email) => {
  currentEmail = email;
  clearLegacyExpenseData();
  loggedExpenses = getLoggedExpenses();
  loggedIncomes = getLoggedIncomes();
  savedBills = getSavedBills();
  savedCycle = getSavedCycle();
  const name = email.split('@')[0].split(/[._-]/)[0];
  const displayName = name.charAt(0).toUpperCase() + name.slice(1);
  document.getElementById('userName').textContent = displayName;
  document.getElementById('userAvatar').textContent = email.slice(0, 2).toUpperCase();
  authScreen.classList.add('hidden');
  dashboardScreen.classList.remove('hidden');
  activityPage = 0;
  renderActivityPage();
  renderAllowanceCycle();
  updateExpenseSummary();
  notificationIndex = 1;
  showToast('Welcome! Start by logging your first expense or income.');
};

const renderActivityPage = () => {
  const activityList = document.getElementById('activityList');
  const expenseActivity = loggedExpenses.flatMap((expense) => Object.entries(expense.tags).filter(([, amount]) => amount > 0).map(([tag, amount]) => ({
    title: tag.charAt(0).toUpperCase() + tag.slice(1),
    date: `${expense.period} log`,
    amount: `-${moneyFormat(amount)}`,
    style: 'coral'
  })));
  const incomeActivity = loggedIncomes.map((income) => ({
    title: income.label || income.source,
    date: `${income.source} · ${formatDate(income.date)}`,
    amount: `+${moneyFormat(income.amount)}`,
    style: 'mint income'
  }));
  const activities = [...incomeActivity, ...expenseActivity];
  const pageCount = Math.max(1, Math.ceil(activities.length / 3));
  activityPage = Math.min(activityPage, pageCount - 1);
  activityList.replaceChildren();
  if (activities.length) {
    activities.slice(activityPage * 3, activityPage * 3 + 3).forEach((activity) => {
      const row = document.createElement('div');
      row.className = 'activity-row';
      const icon = document.createElement('span');
      icon.className = `activity-icon ${activity.style.split(' ')[0]}`;
      icon.textContent = activity.style.includes('income') ? '↗' : '+';
      const details = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = activity.title;
      const date = document.createElement('small');
      date.textContent = activity.date;
      details.append(title, date);
      const amount = document.createElement('b');
      amount.className = activity.style.includes('income') ? 'income' : '';
      amount.textContent = activity.amount;
      row.append(icon, details, amount);
      activityList.append(row);
    });
  } else {
    const emptyMessage = document.createElement('p');
    emptyMessage.className = 'empty-activity';
    emptyMessage.textContent = 'No activity yet. Log an expense or income to get started.';
    activityList.append(emptyMessage);
  }
  document.getElementById('previousPage').disabled = activityPage === 0;
  document.getElementById('nextPage').disabled = activityPage === pageCount - 1;
  document.getElementById('pageIndicator').textContent = `Page ${activityPage + 1} of ${pageCount}`;
};

const updateExpenseSummary = () => {
  const total = loggedExpenses.reduce((sum, expense) => sum + expense.total, 0);
  const allowance = loggedExpenses.reduce((sum, expense) => sum + expense.money, 0);
  const incomeTotal = loggedIncomes.reduce((sum, income) => sum + income.amount, 0);
  const pendingBillTotal = savedBills.reduce((sum, bill) => sum + bill.roommates.filter((roommate) => roommate.status === 'Pending').reduce((roommateSum, roommate) => roommateSum + roommate.share, 0), 0);
  const cycleSpent = savedCycle
    ? loggedExpenses.filter((expense) => expense.date && expense.date >= savedCycle.startDate && expense.date < savedCycle.endDate).reduce((sum, expense) => sum + expense.total, 0)
    : total;
  document.getElementById('totalExpenses').textContent = moneyFormat(total);
  document.getElementById('totalIncome').textContent = moneyFormat(incomeTotal);
  document.getElementById('remainingAllowance').textContent = moneyFormat(Math.max(0, (savedCycle ? savedCycle.allowance : allowance) - cycleSpent));
  document.getElementById('pendingBills').textContent = moneyFormat(pendingBillTotal);
};

const cycleModal = document.getElementById('cycleModal');
const cycleForm = document.getElementById('cycleForm');
const updateCyclePreview = () => {
  const allowance = Number(cycleForm.elements.allowance.value);
  const limitAmount = Number(cycleForm.elements.limitAmount.value);
  const startDate = cycleForm.elements.startDate.value;
  const endDate = getCycleEndDate(startDate, cycleForm.elements.cycleType.value);
  const endDateInput = document.getElementById('cycleEndDate');
  endDateInput.value = endDate;
  const cycle = { startDate, endDate, limitType: cycleForm.elements.limitType.value, limitAmount };
  const cycleLimit = startDate && endDate && Number.isFinite(limitAmount) ? getCycleLimitTotal(cycle) : 0;
  const remaining = Number.isFinite(allowance) ? allowance - cycleLimit : 0;
  document.getElementById('cyclePreviewLimit').textContent = moneyFormat(cycleLimit);
  document.getElementById('cyclePreviewRemaining').textContent = moneyFormat(Math.max(0, remaining));
  const validation = document.getElementById('cycleValidation');
  validation.textContent = '';
  if (allowance > 0 && limitAmount > allowance) {
    validation.textContent = 'The spending limit amount cannot be greater than the allowance.';
  } else if (allowance > 0 && cycleLimit > allowance) {
    validation.textContent = 'The spending limit for this cycle cannot be greater than the allowance.';
  }
};
const renderAllowanceCycle = () => {
  const summary = document.getElementById('cycleSummary');
  const dates = document.getElementById('cycleDates');
  const button = document.getElementById('configureCycle');
  if (!savedCycle) {
    summary.textContent = 'Set an allowance cycle to see your spending budget.';
    dates.textContent = '';
    document.getElementById('cycleAllowance').textContent = moneyFormat(0);
    document.getElementById('cycleSpendingLimit').textContent = moneyFormat(0);
    document.getElementById('cyclePlannedRemaining').textContent = moneyFormat(0);
    button.textContent = 'Set up cycle';
    return;
  }
  const cycleLimit = getCycleLimitTotal(savedCycle);
  summary.textContent = `${savedCycle.cycleType === 'weekly' ? 'Weekly' : 'Monthly'} allowance · ${savedCycle.limitType} spending limit`;
  dates.textContent = `${formatDate(savedCycle.startDate)} – ${formatDate(savedCycle.endDate)} · End date is the next cycle boundary`;
  document.getElementById('cycleAllowance').textContent = moneyFormat(savedCycle.allowance);
  document.getElementById('cycleSpendingLimit').textContent = moneyFormat(cycleLimit);
  document.getElementById('cyclePlannedRemaining').textContent = moneyFormat(Math.max(0, savedCycle.allowance - cycleLimit));
  button.textContent = 'Edit cycle';
};

const expenseModal = document.getElementById('expenseModal');
const expenseForm = document.getElementById('expenseForm');
const expenseTotal = document.getElementById('expenseTotal');
const incomeModal = document.getElementById('incomeModal');
const incomeForm = document.getElementById('incomeForm');
const billModal = document.getElementById('billModal');
const billForm = document.getElementById('billForm');
const billDetailModal = document.getElementById('billDetailModal');
const renderIncomeList = () => {
  const incomeList = document.getElementById('incomeList');
  incomeList.replaceChildren();
  if (!loggedIncomes.length) {
    const emptyMessage = document.createElement('p');
    emptyMessage.className = 'empty-income';
    emptyMessage.textContent = 'No income recorded yet.';
    incomeList.append(emptyMessage);
    return;
  }
  loggedIncomes.forEach((income) => {
    const item = document.createElement('li');
    const details = document.createElement('div');
    const label = document.createElement('strong');
    label.textContent = income.label || income.source;
    const metadata = document.createElement('small');
    metadata.textContent = `${income.source} · ${formatDate(income.date)}`;
    const amount = document.createElement('b');
    amount.textContent = moneyFormat(income.amount);
    details.append(label, metadata);
    item.append(details, amount);
    incomeList.append(item);
  });
};
const renderBillShareRows = (preserved = null) => {
  const rows = document.getElementById('billShareRows');
  const count = Number(document.getElementById('billRoommateCount').value);
  const shares = preserved || [...rows.querySelectorAll('.bill-share-row')].map((row) => ({
    name: row.querySelector('[name="roommateName"]').value,
    share: row.querySelector('[name="roommateShare"]').value,
    status: row.querySelector('[name="roommateStatus"]').value
  }));
  const total = Number(billForm.elements.total.value) || 0;
  const equal = document.getElementById('billSplitMode').value === 'equal';
  const equalShares = count > 0 ? splitEqually(total, count) : [];
  rows.replaceChildren();
  for (let index = 0; index < count; index += 1) {
    const row = document.createElement('div');
    row.className = 'bill-share-row';
    const nameLabel = document.createElement('label');
    nameLabel.textContent = `Roommate ${index + 1}`;
    const name = document.createElement('input');
    name.type = 'text';
    name.name = 'roommateName';
    name.maxLength = 60;
    name.placeholder = 'Roommate name';
    name.required = true;
    name.value = shares[index]?.name || '';
    nameLabel.append(name);
    const shareLabel = document.createElement('label');
    shareLabel.textContent = 'Share';
    const share = document.createElement('input');
    share.type = 'number';
    share.name = 'roommateShare';
    share.min = '0.01';
    share.step = '0.01';
    share.required = true;
    share.value = equal ? (equalShares[index] || 0).toFixed(2) : (shares[index]?.share || '');
    share.readOnly = equal;
    shareLabel.append(share);
    const statusLabel = document.createElement('label');
    statusLabel.textContent = 'Status';
    const status = document.createElement('select');
    status.name = 'roommateStatus';
    for (const value of ['Pending', 'Paid']) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value;
      status.append(option);
    }
    status.value = shares[index]?.status || 'Pending';
    statusLabel.append(status);
    row.append(nameLabel, shareLabel, statusLabel);
    rows.append(row);
  }
};
const renderBillRecords = () => {
  const list = document.getElementById('billRecords');
  list.replaceChildren();
  if (!savedBills.length) {
    const emptyMessage = document.createElement('p');
    emptyMessage.className = 'empty-income';
    emptyMessage.textContent = 'No bills saved yet.';
    list.append(emptyMessage);
    return;
  }
  savedBills.forEach((bill) => {
    const pending = bill.roommates.filter((roommate) => roommate.status === 'Pending');
    const paidCount = bill.roommates.length - pending.length;
    const pendingTotal = pending.reduce((sum, roommate) => sum + roommate.share, 0);
    const record = document.createElement('button');
    record.type = 'button';
    record.className = 'bill-record';
    record.addEventListener('click', () => openBillDetails(bill.id));
    const main = document.createElement('span');
    main.className = 'bill-record-main';
    const title = document.createElement('strong');
    title.textContent = bill.description;
    const due = document.createElement('small');
    due.textContent = `Due ${formatDate(bill.dueDate)}${bill.repeat && bill.repeat !== 'none' ? ` · Repeats ${bill.repeat}` : ''}`;
    main.append(title, due);
    const balance = document.createElement('span');
    balance.className = 'bill-record-balance';
    const amount = document.createElement('strong');
    amount.textContent = moneyFormat(pendingTotal);
    const counts = document.createElement('small');
    counts.textContent = `${paidCount} paid · ${pending.length} pending`;
    balance.append(amount, counts);
    record.append(main, balance);
    list.append(record);
  });
};
const saveBills = () => {
  localStorage.setItem(getBillKey(), JSON.stringify(savedBills));
  renderBillRecords();
  updateExpenseSummary();
};
const openBillDetails = (billId) => {
  selectedBillId = billId;
  renderBillDetails();
  billDetailModal.classList.remove('hidden');
};
const renderBillDetails = () => {
  const bill = savedBills.find((item) => item.id === selectedBillId);
  if (!bill) {
    billDetailModal.classList.add('hidden');
    return;
  }
  document.getElementById('billDetailTitle').textContent = bill.description;
  document.getElementById('billDetailSummary').textContent = `Total ${moneyFormat(bill.total)} · Due ${formatDate(bill.dueDate)}${bill.repeat && bill.repeat !== 'none' ? ` · Repeats ${bill.repeat}` : ''}`;
  const rows = document.getElementById('billDetailRoommates');
  rows.replaceChildren();
  bill.roommates.forEach((roommate) => {
    const row = document.createElement('div');
    row.className = 'bill-detail-row';
    const name = document.createElement('strong');
    name.textContent = roommate.name;
    const share = document.createElement('span');
    share.textContent = moneyFormat(roommate.share);
    const status = document.createElement('select');
    status.setAttribute('aria-label', `Payment status for ${roommate.name}`);
    for (const value of ['Pending', 'Paid']) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value;
      status.append(option);
    }
    status.value = roommate.status;
    status.addEventListener('change', () => {
      roommate.status = status.value;
      saveBills();
      renderBillDetails();
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'quiet-button remove-roommate';
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => {
      if (bill.roommates.length === 1) return showToast('A bill must keep at least one roommate.');
      bill.roommates = bill.roommates.filter((item) => item.id !== roommate.id);
      if (bill.splitMode === 'equal') {
        const shares = splitEqually(bill.total, bill.roommates.length);
        bill.roommates.forEach((item, index) => { item.share = shares[index]; });
      }
      saveBills();
      renderBillDetails();
    });
    row.append(name, share, status, remove);
    rows.append(row);
  });
  const equalMode = bill.splitMode === 'equal';
  document.getElementById('addBillRoommateShare').readOnly = equalMode;
  document.getElementById('addBillRoommateShare').required = !equalMode;
  const newShares = splitEqually(bill.total, bill.roommates.length + 1);
  document.getElementById('addBillRoommateShare').value = equalMode
    ? (newShares[newShares.length - 1] || 0).toFixed(2)
    : '';
};
const updateExpenseTotal = () => {
  expenseTotal.textContent = moneyFormat(getTotalExpense(getTagValues(expenseForm)));
};
const closeExpenseModal = () => {
  expenseModal.classList.add('hidden');
  expenseForm.reset();
  updateExpenseTotal();
};
const closeIncomeModal = () => {
  incomeModal.classList.add('hidden');
  incomeForm.reset();
};
const closeBillModal = () => {
  billModal.classList.add('hidden');
  billForm.reset();
  document.getElementById('billRepeatField').classList.add('hidden');
  document.getElementById('billRoommateCount').value = '1';
  renderBillShareRows([]);
};
const openCycleModal = () => {
  cycleForm.reset();
  cycleForm.elements.allowance.value = savedCycle ? savedCycle.allowance : '';
  cycleForm.elements.cycleType.value = savedCycle ? savedCycle.cycleType : 'weekly';
  cycleForm.elements.startDate.value = savedCycle ? savedCycle.startDate : formatInputDate(new Date());
  cycleForm.elements.limitType.value = savedCycle ? savedCycle.limitType : 'daily';
  cycleForm.elements.limitAmount.value = savedCycle ? savedCycle.limitAmount : '';
  updateCyclePreview();
  cycleModal.classList.remove('hidden');
  document.getElementById('cycleAllowanceInput').focus();
};
const closeCycleModal = () => {
  cycleModal.classList.add('hidden');
  cycleForm.reset();
};

loginForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const email = loginForm.email.value.trim().toLowerCase();
  const password = loginForm.password.value;
  if (!email || !password) return showToast('Email and password are required.');
  if (!getAccounts()[email] || getAccounts()[email] !== password) return showToast('Invalid email or password.');
  showDashboard(email);
});

signupForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const email = signupForm.email.value.trim().toLowerCase();
  const password = signupForm.password.value;
  const confirmPassword = signupForm.confirmPassword.value;
  if (!email || !password || !confirmPassword) return showToast('Email and password are required.');
  if (!signupForm.email.validity.valid) return showToast('Please enter a valid email.');
  if (password !== confirmPassword) return showToast('Passwords do not match.');
  if (password.length < 8) return showToast('Password must be at least 8 characters.');
  const accounts = getAccounts();
  accounts[email] = password;
  localStorage.setItem('pocketMoneyAccounts', JSON.stringify(accounts));
  if (email !== demoEmail) {
    localStorage.setItem(`pocketMoneyExpenses:${email}`, '[]');
    localStorage.setItem(`pocketMoneyIncomes:${email}`, '[]');
    localStorage.setItem(`pocketMoneyBills:${email}`, '[]');
  }
  signupForm.reset();
  setMode('login');
  showToast('Account created. You can now log in.');
});

document.getElementById('showSignup').addEventListener('click', () => setMode('signup'));
document.getElementById('showLogin').addEventListener('click', () => setMode('login'));
document.getElementById('quickExpense').addEventListener('click', () => {
  expenseModal.classList.remove('hidden');
  document.getElementById('totalMoney').focus();
});
document.getElementById('configureCycle').addEventListener('click', openCycleModal);
document.getElementById('closeCycle').addEventListener('click', closeCycleModal);
document.getElementById('cancelCycle').addEventListener('click', closeCycleModal);
cycleForm.addEventListener('input', updateCyclePreview);
cycleForm.addEventListener('change', updateCyclePreview);
cycleForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const allowance = Number(cycleForm.elements.allowance.value);
  const limitAmount = Number(cycleForm.elements.limitAmount.value);
  const cycleType = cycleForm.elements.cycleType.value;
  const startDate = cycleForm.elements.startDate.value;
  const endDate = getCycleEndDate(startDate, cycleType);
  if (!Number.isFinite(allowance) || allowance <= 0) return showToast('Enter an allowance greater than zero.');
  if (!Number.isFinite(limitAmount) || limitAmount <= 0) return showToast('Enter a spending limit greater than zero.');
  if (!startDate || !endDate) return showToast('Select the date you received the allowance.');
  if (toCents(limitAmount) > toCents(allowance)) return showToast('The spending limit amount cannot be greater than the allowance.');
  const cycle = {
    allowance,
    cycleType,
    startDate,
    endDate,
    limitType: cycleForm.elements.limitType.value,
    limitAmount
  };
  if (toCents(getCycleLimitTotal(cycle)) > toCents(allowance)) {
    return showToast('The spending limit for this cycle cannot be greater than the allowance.');
  }
  savedCycle = cycle;
  localStorage.setItem(getCycleKey(), JSON.stringify(savedCycle));
  renderAllowanceCycle();
  updateExpenseSummary();
  closeCycleModal();
  showToast('Allowance cycle saved successfully.');
});
document.getElementById('closeExpense').addEventListener('click', closeExpenseModal);
document.getElementById('cancelExpense').addEventListener('click', closeExpenseModal);
expenseForm.addEventListener('input', updateExpenseTotal);
expenseForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const money = Number(expenseForm.elements.money.value);
  const values = getTagValues(expenseForm);
  const total = getTotalExpense(values);
  if (money < 0) return showToast('Expense amount cannot be negative.');
  if (values.some((value) => value < 0)) return showToast('Tag values cannot be negative.');
  if (!values.every(Number.isFinite)) return showToast('Enter a valid amount for each expense tag.');
  if (!Number.isFinite(money) || money === 0) return showToast('Total money is required.');
  if (total > money) return showToast('Warning: You have exceeded your daily limit!');
  const date = formatInputDate(new Date());
  if (savedCycle && date >= savedCycle.startDate && date < savedCycle.endDate) {
    const spent = loggedExpenses.filter((expense) => expense.date && expense.date >= savedCycle.startDate && expense.date < savedCycle.endDate).reduce((sum, expense) => sum + expense.total, 0);
    if (toCents(spent + total) > toCents(savedCycle.allowance)) return showToast('This expense would exceed your allowance for the current cycle.');
  }
  const names = ['bills', 'food', 'transportation', 'entertainment', 'school', 'emergency'];
  const tags = Object.fromEntries(names.map((name, index) => [name, values[index]]));
  loggedExpenses.unshift({ period: expenseForm.elements.period.value, money, total, tags, date });
  localStorage.setItem(getExpenseKey(), JSON.stringify(loggedExpenses));
  activityPage = 0;
  renderActivityPage();
  updateExpenseSummary();
  closeExpenseModal();
  showToast('Expense logged successfully.');
});
document.getElementById('quickIncome').addEventListener('click', () => {
  renderIncomeList();
  document.getElementById('incomeModalTotal').textContent = moneyFormat(loggedIncomes.reduce((sum, income) => sum + income.amount, 0));
  incomeModal.classList.remove('hidden');
  const dateInput = document.getElementById('incomeDate');
  const today = new Date();
  dateInput.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  document.getElementById('incomeSource').focus();
});
document.getElementById('closeIncome').addEventListener('click', closeIncomeModal);
document.getElementById('cancelIncome').addEventListener('click', closeIncomeModal);
incomeForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const amount = Number(incomeForm.elements.amount.value);
  if (!incomeForm.elements.source.value) return showToast('Choose an income source.');
  if (!Number.isFinite(amount) || amount <= 0) return showToast('Enter an income amount greater than zero.');
  if (!incomeForm.elements.date.value) return showToast('Select the date you received this income.');
  const income = {
    source: incomeForm.elements.source.value,
    amount,
    date: incomeForm.elements.date.value,
    label: incomeForm.elements.label.value.trim()
  };
  loggedIncomes.unshift(income);
  localStorage.setItem(getIncomeKey(), JSON.stringify(loggedIncomes));
  activityPage = 0;
  renderIncomeList();
  renderActivityPage();
  updateExpenseSummary();
  document.getElementById('incomeModalTotal').textContent = moneyFormat(loggedIncomes.reduce((sum, item) => sum + item.amount, 0));
  closeIncomeModal();
  showToast('Income saved successfully.');
});
document.getElementById('quickBillSplitter').addEventListener('click', () => {
  billForm.reset();
  document.getElementById('billRoommateCount').value = '1';
  document.getElementById('billRepeatField').classList.add('hidden');
  renderBillShareRows([]);
  renderBillRecords();
  billModal.classList.remove('hidden');
  document.getElementById('billDescription').focus();
});
document.getElementById('closeBill').addEventListener('click', closeBillModal);
document.getElementById('cancelBill').addEventListener('click', closeBillModal);
document.getElementById('billDueDate').addEventListener('change', (event) => {
  document.getElementById('billRepeatField').classList.toggle('hidden', !event.target.value);
});
document.getElementById('billRoommateCount').addEventListener('input', (event) => {
  const count = Number(event.target.value);
  if (!Number.isInteger(count) || count < 1 || count > 50) return;
  renderBillShareRows();
});
document.getElementById('billSplitMode').addEventListener('change', () => renderBillShareRows());
billForm.elements.total.addEventListener('input', () => renderBillShareRows());
billForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const description = billForm.elements.description.value.trim();
  const total = Number(billForm.elements.total.value);
  const dueDate = billForm.elements.dueDate.value;
  const roommateCount = Number(billForm.elements.roommateCount.value);
  const splitMode = billForm.elements.splitMode.value;
  if (!description) return showToast('Enter a bill description.');
  if (!Number.isFinite(total) || total <= 0) return showToast('Enter a bill amount greater than zero.');
  if (!dueDate) return showToast('Select a bill due date.');
  if (!Number.isInteger(roommateCount) || roommateCount < 1 || roommateCount > 50) return showToast('Enter a roommate count between 1 and 50.');
  const rows = [...document.querySelectorAll('#billShareRows .bill-share-row')];
  if (rows.length !== roommateCount) return showToast('Check the roommate count and try again.');
  const roommates = rows.map((row) => ({
    id: makeId(),
    name: row.querySelector('[name="roommateName"]').value.trim(),
    share: Number(row.querySelector('[name="roommateShare"]').value),
    status: row.querySelector('[name="roommateStatus"]').value
  }));
  if (roommates.some((roommate) => !roommate.name)) return showToast('Enter a name for each roommate.');
  if (roommates.some((roommate) => !Number.isFinite(roommate.share) || roommate.share <= 0)) return showToast('Each roommate share must be greater than zero.');
  if (splitMode === 'manual' && roommates.reduce((sum, roommate) => sum + toCents(roommate.share), 0) !== toCents(total)) {
    return showToast('Manual roommate shares must add up to the total bill amount.');
  }
  if (splitMode === 'equal' && toCents(total) < roommateCount) {
    return showToast('The total bill must provide at least ₱0.01 for each roommate.');
  }
  const bill = {
    id: makeId(),
    description,
    total,
    dueDate,
    repeat: billForm.elements.repeat.value,
    splitMode,
    roommates
  };
  savedBills.unshift(bill);
  saveBills();
  billForm.reset();
  document.getElementById('billRoommateCount').value = '1';
  document.getElementById('billRepeatField').classList.add('hidden');
  renderBillShareRows([]);
  showToast('Bill saved successfully.');
});
document.getElementById('closeBillDetails').addEventListener('click', () => billDetailModal.classList.add('hidden'));
document.getElementById('addBillRoommate').addEventListener('click', () => {
  const bill = savedBills.find((item) => item.id === selectedBillId);
  if (!bill) return;
  const nameInput = document.getElementById('addBillRoommateName');
  const shareInput = document.getElementById('addBillRoommateShare');
  const name = nameInput.value.trim();
  const share = Number(shareInput.value);
  if (!name) return showToast('Enter the roommate name.');
  if (bill.splitMode === 'manual') {
    const assigned = bill.roommates.reduce((sum, roommate) => sum + toCents(roommate.share), 0);
    if (!Number.isFinite(share) || share <= 0 || assigned + toCents(share) > toCents(bill.total)) {
      return showToast('Enter a share that fits within the remaining bill amount.');
    }
    bill.roommates.push({ id: makeId(), name, share, status: 'Pending' });
  } else {
    if (toCents(bill.total) < bill.roommates.length + 1) {
      return showToast('The total bill must provide at least ₱0.01 for each roommate.');
    }
    bill.roommates.push({ id: makeId(), name, share: 0, status: 'Pending' });
    const shares = splitEqually(bill.total, bill.roommates.length);
    bill.roommates.forEach((roommate, index) => { roommate.share = shares[index]; });
  }
  saveBills();
  renderBillDetails();
  document.getElementById('addBillRoommateForm').reset();
});
document.getElementById('addBillRoommateForm').addEventListener('submit', (event) => {
  event.preventDefault();
  document.getElementById('addBillRoommate').click();
});
document.getElementById('viewReports').addEventListener('click', () => showToast('Reports are being prepared for this cycle.'));
document.getElementById('notificationButton').addEventListener('click', () => {
  notificationIndex = (notificationIndex + 1) % dashboardNotifications.length;
  showToast(dashboardNotifications[notificationIndex]);
});
document.getElementById('previousPage').addEventListener('click', () => { if (activityPage > 0) { activityPage -= 1; renderActivityPage(); } });
document.getElementById('nextPage').addEventListener('click', () => { if (!document.getElementById('nextPage').disabled) { activityPage += 1; renderActivityPage(); } });
document.getElementById('logoutButton').addEventListener('click', () => {
  dashboardScreen.classList.add('hidden');
  authScreen.classList.remove('hidden');
  loginForm.reset();
  setMode('login');
});
document.querySelectorAll('.password-toggle').forEach((button) => {
  button.addEventListener('click', () => {
    const field = document.getElementById(button.dataset.target);
    const isPassword = field.type === 'password';
    field.type = isPassword ? 'text' : 'password';
    button.textContent = isPassword ? 'Hide' : 'Show';
    button.setAttribute('aria-label', `${isPassword ? 'Hide' : 'Show'} password`);
  });
});