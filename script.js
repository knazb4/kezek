console.log('script.js подключен');

// ===== Данные: услуги ЦОНа — готовы =====
// буква — первая буква номера талона: Д-001, Р-001, С-001
const SERVICES = {
  docs: { letter: 'Д', name: 'Документы' },
  reg: { letter: 'Р', name: 'Регистрация' },
  help: { letter: 'С', name: 'Справки' },
  priority: { letter: 'Л', name: 'Льготный' },
};

// ===== Талоны: номер по порядку у каждой услуги — готово =====
const counters = { docs: 0, reg: 0, help: 0, priority: 0 };

function makeTicket(service) {
  counters[service] = counters[service] + 1;
  const num = String(counters[service]).padStart(3, '0');
  return { code: `${SERVICES[service].letter}-${num}`, service: service };
}

// ===== Состояние =====
const state = {
  queue: [], // очередь: ждут вызова, первый — в начале массива
  priority: [], // льготная очередь — понадобится в общей практике
  served: [], // стек: вызванные, последний — в конце массива
  actions: [], // стек: что сделали — для «Отменить»
  now: null, // кто вызван сейчас
};

// ===== Элементы =====
const statsEl = document.querySelector('#stats');
const nowEl = document.querySelector('#now');
const nextEl = document.querySelector('#next');
const queueEl = document.querySelector('#queue');
const servedEl = document.querySelector('#served');
const logBody = document.querySelector('#log');
const toast = document.querySelector('#toast');

// ===== Действия кнопок: заполним по шагам =====
const ACTION_NAMES = {
  take: 'Взять талон',
  priority: 'Льготный талон',
  next: 'Вызвать следующего',
  repeat: 'Повторить вызов',
  undo: 'Отменить',
  redo: 'Вернуть',
  auto: 'Автовызов',
  bench: '1000 талонов',
};
const ACTIONS = {};

// ===== Бонус: «Вернуть» — второй стек =====
state.redo = [];

// Новое действие записываем в стек действий
function remember(action) {
  state.actions.push(action);
  state.redo = [];
}
// ===== Вывод: табло, списки, строка замера, сообщение — готово =====
function makeItem(ticket) {
  const li = document.createElement('li');
  li.className = 'ticket';
  if (ticket.service === 'priority') {
    li.classList.add('is-priority');
  }
  li.textContent = ticket.code;
  const small = document.createElement('small');
  small.textContent = SERVICES[ticket.service].name;
  li.append(small);
  return li;
}

function fillList(listEl, tickets, emptyText) {
  listEl.innerHTML = '';
  if (tickets.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = emptyText;
    listEl.append(li);
    return;
  }
  tickets.forEach((ticket) => listEl.append(makeItem(ticket)));
}

function render() {
  const waiting = [...state.priority, ...state.queue];
  statsEl.textContent = `В очереди: ${waiting.length}`;
  nowEl.textContent = state.now === null ? '—' : state.now.code;
  const first = waiting[0];
  nextEl.textContent = first === undefined
    ? 'Следующий: никого'
    : `Следующий: ${first.code}`;
  fillList(queueEl, waiting, 'пусто');
  const lastFive = [...state.served].reverse().slice(0, 5);
  fillList(servedEl, lastFive, 'еще никого');
}

function makeRow(cells) {
  const tr = document.createElement('tr');
  cells.forEach((text) => {
    const td = document.createElement('td');
    td.textContent = text;
    tr.append(td);
  });
  return tr;
}

let toastTimer = 0;

function showToast(text) {
  toast.textContent = text;
  toast.classList.add('is-visible');
  console.log('Сообщение:', text);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 2500);
}

// ===== Кнопки: действие — в data-action, услуга — в data-service =====
document.querySelector('#app').addEventListener('click', (event) => {
  const btn = event.target.closest('[data-action]');
  if (btn === null) {
    return;
  }
  const action = btn.dataset.action;
  const handler = ACTIONS[action];
  if (handler === undefined) {
    showToast(`«${ACTION_NAMES[action]}» пока не написано`);
    return;
  }
  handler(btn.dataset.service, btn);
});

// ===== Очередь: взять талон =====
function takeTicket(service) {
  const ticket = makeTicket(service);

  // Добавляем талон в конец очереди
  state.queue.push(ticket);
  remember({ type: 'take', ticket: ticket });

  // Показываем сообщение в консоли
  console.log(`Взяли ${ticket.code}, в очереди: ${state.queue.length}`);

  // Обновляем страницу
  render();
}

ACTIONS.take = takeTicket;

// ===== Очередь: вызвать следующего =====
function callNext() {
  const from = state.priority.length > 0 ? 'priority' : 'queue';
  const list = state[from];

  if (list.length === 0) {
    showToast('Очередь пуста');
    return;
  }

  const ticket = list.shift();

  state.now = ticket;
  state.served.push(ticket);

  remember({
  type: 'call',
  ticket: ticket,
  from: from
});

  const waiting = state.queue.length + state.priority.length;

  console.log(`Вызван ${ticket.code}, в очереди: ${waiting}`);
  render();
}

ACTIONS.next = callNext;

// ===== Стек: повторить вызов =====
function repeatCall() {
  if (state.served.length === 0) {
    showToast('Еще никого не вызывали');
    return;
  }

  // Берем последний вызванный талон, не удаляя его
  const last = state.served[state.served.length - 1];

  showToast(`Повторно: ${last.code}`);
  console.log(`Повторный вызов ${last.code}`);
}

ACTIONS.repeat = repeatCall;

// ===== Стек: отменить последнее действие =====
function undo() {
  const action = state.actions.pop();

  if (action === undefined) {
    showToast('Нечего отменять');
    return;
  }

  const list = action.from === 'priority'
    ? state.priority
    : state.queue;

  if (action.type === 'take') {
    list.pop();
  } else {
    state.served.pop();
    list.unshift(action.ticket);

    const top = state.served.length - 1;
    state.now = top >= 0 ? state.served[top] : null;
  }

  const what = action.type === 'take' ? 'талон' : 'вызов';

  console.log(`Отменили ${what} ${action.ticket.code}`);
  render();
}

ACTIONS.undo = undo;

// ===== Цена shift: 1000 талонов =====

function makeCodes(count) {
  const codes = [];

  for (let i = 1; i <= count; i++) {
    codes.push(`Т-${i}`);
  }

  return codes;
}

// Способ 1: через shift
function serveByShift(codes) {
  const queue = [...codes];
  let steps = 0;

  while (queue.length > 0) {
    steps = steps + queue.length;
    queue.shift();
  }

  return steps;
}

// Способ 2: через указатель head
function serveByHead(codes) {
  let head = 0;
  let steps = 0;

  while (head < codes.length) {
    head = head + 1;
    steps = steps + 1;
  }

  return steps;
}

// Сравнение двух способов
function runBench() {
  const codes = makeCodes(1000);

  const shiftSteps = serveByShift(codes);
  const headSteps = serveByHead(codes);

  logBody.innerHTML = '';

  logBody.append(
    makeRow(['Способ', 'Количество шагов']),
    makeRow(['shift', shiftSteps]),
    makeRow(['head', headSteps])
  );

  console.log(
    `1000 талонов: shift — ${shiftSteps} шагов, head — ${headSteps}`
  );
}

ACTIONS.bench = runBench;

// ===== Автовызов: таймер ставит вызовы в очередь задач =====

let autoTimer = 0;

function stopAuto(btn, text) {
  clearInterval(autoTimer);
  autoTimer = 0;
  btn.classList.remove('is-on');
  showToast(text);
}

function toggleAuto(service, btn) {
  if (autoTimer !== 0) {
    stopAuto(btn, 'Автовызов выключен');
    return;
  }

  btn.classList.add('is-on');
  showToast('Автовызов: каждые 2 секунды');

  autoTimer = setInterval(() => {
   if (state.queue.length + state.priority.length === 0) {
      stopAuto(btn, 'Очередь пуста — автовызов выключен');
      return;
    }

    callNext();
  }, 2000);
}

ACTIONS.auto = toggleAuto;

// ===== Общая практика: льготная очередь =====
function takePriority() {
  const ticket = makeTicket('priority');

  state.priority.push(ticket);

  remember({
  type: 'take',
  ticket: ticket,
  from: 'priority'
});

  console.log(`Льготный ${ticket.code}, льготных: ${state.priority.length}`);
  render();
}

ACTIONS.priority = takePriority;

// ===== Бонус: «Вернуть» — второй стек =====
function redo() {
  const action = state.redo.pop();

  if (action === undefined) {
    showToast('Нечего возвращать');
    return;
  }

  const list = action.from === 'priority'
    ? state.priority
    : state.queue;

  if (action.type === 'take') {
    list.push(action.ticket);
  } else {
    list.shift();
    state.served.push(action.ticket);
    state.now = action.ticket;
  }

  state.actions.push(action);

  const what = action.type === 'take' ? 'талон' : 'вызов';

  console.log(`Вернули ${what} ${action.ticket.code}`);

  render();
}

ACTIONS.redo = redo;

// ===== Запуск =====
state.redo.push(action);
render();