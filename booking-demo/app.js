'use strict';
const branches = [
  { id:'north', name:'Северный филиал', address:'Новосибирск, ул. Богдана Хмельницкого, 25', phone:'+7 000 000-01-01', posts:['Пост 1','Пост 2'] },
  { id:'south', name:'Южный филиал', address:'Новосибирск, ул. Кирова, 27', phone:'+7 000 000-02-02', posts:['Пост 1','Пост 2'] }
];
const masters = [
  { id:'ivan', name:'Иван Морозов', branch:'north' }, { id:'oleg', name:'Олег Соколов', branch:'north' },
  { id:'anna', name:'Анна Волкова', branch:'south' }, { id:'max', name:'Максим Орлов', branch:'south' }
];
const services = [
  { id:'service', name:'Плановое ТО', minutes:90, price:4500 },
  { id:'oil', name:'Замена масла', minutes:45, price:2200 },
  { id:'diagnostics', name:'Диагностика', minutes:60, price:1800 },
  { id:'tires', name:'Шиномонтаж', minutes:60, price:3000 }
];
const statuses = {
  booked:'Записан', accepted:'Автомобиль принят', repair:'В работе', ready:'Готов к выдаче',
  completed:'Выдан', cancelled:'Отменён', blocked:'Время закрыто'
};
const roleNames = { client:'Клиент', staff:'Сотрудник', owner:'Владелец' };
const sections = {
  client:{ booking:'Онлайн-запись', garage:'Гараж и история', repairs:'Мои визиты', price:'Расчёт и оплата', loyalty:'Бонусы и уведомления', contacts:'Контакты' },
  staff:{ calendar:'Календарь', jobs:'Заказ-наряды', stock:'Склад' },
  owner:{ calendar:'Календарь', campaigns:'Рассылки', integrations:'Интеграции' }
};
const storageKey = 'auto-service-prototype-v2';
const demoPhone = '+7 000 000-00-00';
const dateLabel = new Intl.DateTimeFormat('ru-RU',{ day:'numeric', month:'long', weekday:'short' });
const money = value => new Intl.NumberFormat('ru-RU').format(value) + ' ₽';
const time = n => String(Math.floor(n / 60)).padStart(2,'0') + ':' + String(n % 60).padStart(2,'0');
const minutes = value => value.split(':').map(Number).reduce((h,m) => h * 60 + m);
const get = id => document.getElementById(id);
const find = (rows,id) => rows.find(row => row.id === id);
const uid = () => globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random();
const esc = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const labelDate = value => dateLabel.format(new Date(value + 'T12:00:00'));
function days() {
  const result = [];
  for (let offset = 0; offset < 14; offset++) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    if (date.getDay() === 0 || date.getDay() === 6) continue;
    result.push([date.getFullYear(),date.getMonth()+1,date.getDate()].map(n => String(n).padStart(2,'0')).join('-'));
  }
  return result;
}
const dates = days();
const initial = {
  cars:[{ id:'demo', name:'Лада Веста', vin:'' }], visits:[], shifts:{}, messages:[], integrations:[],
  stock:[{ id:'filter', name:'Масляный фильтр', count:8 },{ id:'air', name:'Воздушный фильтр', count:5 },{ id:'oil', name:'Моторное масло, л', count:20 }],
  reminders:{ maintenance:true, tires:true }
};
function load() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); }
  catch { return structuredClone(initial); }
  if (!saved) return structuredClone(initial);

  const legacyVisits = saved.visits.filter(visit => Object.hasOwn(visit,'phone'));
  if (legacyVisits.length) {
    legacyVisits.forEach(visit => { delete visit.phone; });
    try { localStorage.setItem(storageKey,JSON.stringify(saved)); }
    catch { /* The current view still excludes legacy phone numbers. */ }
  }
  return saved;
}
let state = load();
let role = 'client';
let section = 'booking';
let filter = { branch:'north', day:dates[0] };
let draft = { ...filter, service:'service', master:'ivan', car:'demo', start:null, name:'' };
let estimate = 'service';
let focusVisit = '';
function feedback(message, error = false) {
  const box = get('feedback');
  box.hidden = !message;
  box.textContent = message;
  box.className = error ? 'error' : '';
}
function mutate(change, message) {
  const next = load();
  try {
    change(next);
    localStorage.setItem(storageKey,JSON.stringify(next));
    state = next;
    render();
    feedback(message);
    return true;
  } catch (error) {
    feedback(error instanceof DOMException ? 'Браузер не смог сохранить данные. Попробуйте фото меньшего размера.' : error.message,true);
    return false;
  }
}
function notify(data, topic, text) {
  data.messages.unshift({ id:uid(), topic, text, date:new Date().toLocaleString('ru-RU') });
}
function selectRow(data,id) {
  const row = find(data.visits,id);
  if (!row) throw Error('Запись больше недоступна.');
  return row;
}
function button(text, action, value = '', attrs = '') {
  return '<button type="button" data-action="' + action + '" data-value="' + esc(value) + '" ' + attrs + '>' + esc(text) + '</button>';
}
function options(rows,value) {
  return rows.map(row => '<option value="' + esc(row.id) + '"' + (row.id === value ? ' selected' : '') + '>' + esc(row.name) + '</option>').join('');
}
function select(name,label,rows,value) {
  return '<label>' + label + '<select name="' + name + '">' + options(rows,value) + '</select></label>';
}
const dateOptions = () => dates.map(id => ({ id, name:labelDate(id) }));
const masterOptions = branch => masters.filter(master => master.branch === branch);
const serviceOptions = () => services.map(item => ({ ...item, name:item.name + ' · ' + item.minutes + ' мин' }));
const postOptions = branch => find(branches,branch).posts.map((name,i) => ({ id:String(i), name }));
const input = (name,label,attrs = '') => '<label>' + label + '<input name="' + name + '" ' + attrs + '></label>';
const panel = (title,body,kind = '') => '<section class="card ' + kind + '"><h2>' + title + '</h2>' + body + '</section>';
const form = (id,body,submit,row = '') => '<form data-form="' + id + '" data-row="' + esc(row) + '">' + body +
  '<div class="actions"><button class="primary">' + submit + '</button></div></form>';
const visitName = row => find(services,row.service)?.name || 'Блокировка времени';
const visitTime = row => labelDate(row.day) + ' · ' + time(row.start) + '–' + time(row.start + row.minutes);
const visitPlace = row => find(branches,row.branch).name + ' · ' + (find(masters,row.master)?.name || '') + ' · ' + find(branches,row.branch).posts[Number(row.post)];
const completedVisits = () => state.visits.filter(row => row.status === 'completed');
const visitsForClient = () => state.visits.filter(row => row.status !== 'blocked').slice().reverse();
const paidAmount = row => row.payments.reduce((sum,payment) => sum + payment.amount,0);
const bonus = () => completedVisits().reduce((sum,row) => sum + Math.floor(workflow.total(row) * .05),0);
function schedule(data,master,day) {
  return data.shifts[master + '/' + day] || { start:540, end:1080 };
}
function slot(data,candidate) {
  const shift = schedule(data,candidate.master,candidate.day);
  if (candidate.start < shift.start || candidate.start + candidate.minutes > shift.end) return null;
  return postOptions(candidate.branch).map(post => ({ ...candidate, post:post.id })).find(row => workflow.available(data.visits,row)) || null;
}
function booking() {
  const service = find(services,draft.service);
  let slots = '';
  const now = new Date();
  const shift = schedule(state,draft.master,draft.day);
  for (let start = shift.start; start + service.minutes <= shift.end; start += 30) {
    const date = new Date(draft.day + 'T' + time(start));
    if (date <= now || !slot(state,{ ...draft, start, minutes:service.minutes })) continue;
    slots += button(time(start),'slot',start,'aria-pressed="' + (draft.start === start) + '"');
  }
  const detail = find(masters,draft.master).name + ' · ' + find(branches,draft.branch).name;
  return '<div class="grid">' + panel('Выберите визит',
    form('booking','<div class="fields">' + select('branch','Филиал',branches,draft.branch) +
      select('service','Услуга',serviceOptions(),draft.service) + select('master','Мастер',masterOptions(draft.branch),draft.master) +
      select('day','День визита',dateOptions(),draft.day) + '</div><fieldset><legend>Свободное время</legend><div class="slots">' +
      (slots || '</div><p class="muted">Свободных окон нет. Выберите другой день или мастера.</p><div>') + '</div></fieldset>' +
      select('car','Автомобиль',state.cars,draft.car) + '<div class="fields">' +
      input('name','Имя','required maxlength="60" value="' + esc(draft.name) + '"') +
      '<div><strong>Тестовый телефон</strong><p class="muted">' + demoPhone + '</p></div></div>',
      'Подтвердить запись')) + panel('Ваш визит',
      '<strong>' + service.name + ' · ' + service.minutes + ' мин</strong><p>' + detail + '</p><p>' + labelDate(draft.day) +
      (draft.start === null ? ' · выберите время' : ' · ' + time(draft.start)) + '</p><p class="price">' + money(service.price) + '</p>', 'dark') + '</div>';
}
function garage() {
  return '<div class="grid">' + panel('Автомобили и история',state.cars.map(car => {
    const history = completedVisits().filter(row => row.car === car.id);
    return '<article class="row"><h3>' + esc(car.name) + '</h3>' +
      (car.vin ? '<small>VIN ' + esc(car.vin) + '</small>' : '') + (history.map(row =>
        '<p>' + visitTime(row) + ' · ' + visitName(row) + ' · ' + money(workflow.total(row)) + '</p><p class="muted">Запчасти: ' +
        esc(row.parts.map(part => part.name + ' × ' + part.amount).join(', ') || 'нет списаний') + '</p>' +
        '<div>' + button('Заказ-наряд ' + row.number,'open-visit',row.id) + '</div>').join('') || '<p class="muted">Завершённых ремонтов пока нет.</p>') + '</article>';
  }).join('')) + panel('Добавить автомобиль',form('car',input('name','Марка и модель','maxlength="80"') +
    input('vin','VIN','maxlength="17" placeholder="17 символов"') + '<small>Заполните марку и модель, VIN или оба поля.</small>','Добавить в гараж')) + '</div>';
}
function contacts() {
  return '<div class="stack">' + branches.map(branch => panel(branch.name,'<p>' + branch.address + '</p><p>Пн–пт · 09:00–18:00</p><p>' +
    branch.phone + ' · условный номер</p><div><a class="link" target="_blank" rel="noopener" href="https://yandex.ru/maps/?text=' +
    encodeURIComponent(branch.address) + '">Открыть маршрут</a></div>')).join('') + '</div>';
}
function chat(row) {
  return '<div class="row"><h3>Чат с ' + (role === 'staff' ? 'клиентом' : 'мастером') + '</h3>' +
    (row.chat.map(msg => '<p><strong>' + esc(roleNames[msg.role]) + '</strong> · ' + esc(msg.text) + '</p>').join('') || '<p class="muted">Сообщений пока нет.</p>') +
    form('chat','<label>Сообщение<textarea name="text" required maxlength="300"></textarea></label>','Отправить',row.id) + '</div>';
}
function extras(row) {
  return row.extras.map(extra => '<div class="row"><h3>' + esc(extra.name) + ' · ' + money(extra.price) + '</h3>' +
    (extra.photo ? '<img class="photo" alt="Фото дефекта" src="' + esc(extra.photo) + '">' : '') +
    '<p class="muted">' + ({ pending:'Ожидает согласования',approved:'Согласовано',declined:'Отклонено' })[extra.decision] + '</p>' +
    (role === 'client' && extra.decision === 'pending' ? '<div class="actions">' + button('Согласовать','approve',extra.id) +
    button('Отклонить','decline',extra.id) + '</div>' : '') + '</div>').join('');
}
function payments(row) {
  const due = workflow.total(row) - paidAmount(row);
  const canPay = due > 0 && row.status !== 'cancelled';
  return '<div class="row"><h3>Расчёт и оплата</h3><p>Итого ' + money(workflow.total(row)) + ' · оплачено ' + money(paidAmount(row)) + '</p>' +
    (canPay ? '<div class="actions">' + (paidAmount(row) === 0 && due > 1000 ? button('Внести 1 000 ₽','deposit',row.id) : '') +
    button('Оплатить ' + money(due),'pay',row.id) + '</div>' : '') +
    row.payments.map(p => '<details><summary>Демо-чек ' + money(p.amount) + '</summary><p>' + esc(p.date) + ' · ' + visitName(row) +
      ' · заказ ' + row.number + ' · ' + esc(p.kind) + '</p><p>Пробный чек, без списания денег.</p></details>').join('') + '</div>';
}
function job(row) {
  const next = workflow.advance(row);
  const closed = !workflow.active(row);
  const parts = '<p>Запчасти: ' + esc(row.parts.map(part => part.name + ' × ' + part.amount).join(', ') || 'нет списаний') + '</p>';
  const employee = '<div class="row"><h3>Действия по заказу</h3><div class="actions">' +
    (next ? button(({ accepted:'Принять авто',repair:'Начать работы',ready:'Отметить готовность',completed:'Выдать авто' })[next], 'advance',row.id) : '') +
    (row.status === 'booked' ? button('Отменить запись','cancel',row.id) : '') + '</div>' +
    (row.status === 'repair' && !next ? '<p class="muted">Дождитесь ответа клиента по допработам.</p>' : '') +
    (row.status === 'repair' ? form('extra',input('name','Дополнительная работа','required maxlength="100"') +
      input('price','Стоимость, ₽','required type="number" min="1" max="1000000"') +
      input('photo','Фото дефекта','type="file" accept="image/jpeg,image/png,image/webp"'),'Отправить на согласование',row.id) +
      form('part',select('part','Запчасть',state.stock.map(p => ({ ...p,name:p.name + ' · остаток ' + p.count })),state.stock[0].id) +
      input('amount','Количество','required type="number" min="1" max="100" value="1"'),'Списать со склада',row.id) : '') +
    '</div>';
  return panel('Заказ-наряд ' + row.number,'<div class="between"><strong>' + visitName(row) + '</strong><span class="status">' + statuses[row.status] +
    '</span></div><p>' + visitTime(row) + '</p><p class="muted">' + visitPlace(row) + ' · ' + esc(find(state.cars,row.car)?.name) + '</p>' +
    (role === 'staff' ? '<p>' + esc(row.name) + ' · ' + demoPhone + '</p>' : '') + parts +
    (role === 'staff' && !closed ? employee : '') + extras(row) +
    (closed ? '' : chat(row)) + (role === 'client' ? payments(row) : '<p>Оплачено ' + money(paidAmount(row)) + '</p>'));
}
function jobs() {
  const rows = visitsForClient();
  const selected = find(rows,focusVisit) || rows[0];
  return '<div class="grid">' + panel(role === 'client' ? 'Визиты' : 'Все заказ-наряды',
    rows.map(row => '<div class="row"><div>' + button(visitName(row) + ' · ' + row.number,'open-visit',row.id,
      'aria-pressed="' + (row.id === selected?.id) + '"') + '</div><p>' + visitTime(row) + '</p><p class="muted">' + statuses[row.status] + '</p></div>').join('') ||
    '<p class="muted">Записей пока нет. Создайте первую в разделе клиента.</p>') + (selected ? job(selected) : '') + '</div>';
}
function calculator() {
  const item = find(services,estimate);
  const rows = visitsForClient().filter(row => row.status !== 'cancelled');
  return '<div class="grid">' + panel('Калькулятор работ','<form id="calculator">' + select('estimate','Услуга',serviceOptions(),estimate) +
    '</form><p class="price">' + money(item.price) + '</p><p class="muted">Базовая стоимость. Допработы согласуются отдельно.</p>') +
    panel('Оплата визитов',rows.map(row => '<div class="row"><h3>' + visitName(row) + ' · ' + row.number + '</h3>' +
    payments(row) + '</div>').join('') || '<p class="muted">После записи здесь появится пробная оплата.</p>') + '</div>';
}
function loyalty() {
  return '<div class="grid"><div class="stack">' + panel('Бонусы','<p class="price">' + bonus() +
    ' баллов</p><p>5% от работ после выдачи автомобиля.</p><p>Демо-скидка 10% на сезонный шиномонтаж по акции.</p>','dark') +
    panel('Напоминания','<p>' + (state.reminders.maintenance ? 'Включено' : 'Выключено') + ' · Плановое ТО</p><div>' +
    button(state.reminders.maintenance ? 'Выключить ТО' : 'Включить ТО','reminder','maintenance') + '</div><p>' +
    (state.reminders.tires ? 'Включено' : 'Выключено') + ' · Смена шин</p><div>' +
    button(state.reminders.tires ? 'Выключить шины' : 'Включить шины','reminder','tires') + '</div>') + '</div>' +
    panel('Уведомления',state.messages.map(msg => '<div class="row"><h3>' + esc(msg.topic) + '</h3><p>' +
      esc(msg.text) + '</p><small>' + esc(msg.date) + '</small></div>').join('') || '<p class="muted">Уведомлений пока нет.</p>') + '</div>';
}
function calendar() {
  const rows = state.visits.filter(row => row.day === filter.day && row.branch === filter.branch && row.status !== 'cancelled')
    .sort((a,b) => a.start - b.start);
  const people = masterOptions(filter.branch);
  const utilization = postOptions(filter.branch).map(post => {
    const busy = rows.filter(row => row.post === post.id).reduce((sum,row) => sum + row.minutes,0);
    return '<p>' + post.name + ' · ' + busy + ' мин занято</p>';
  }).join('');
  return '<div class="grid"><div class="stack">' + panel('Расписание','<form id="calendar-filter"><div class="fields">' +
    select('branch','Филиал',branches,filter.branch) + select('day','День',dateOptions(),filter.day) + '</div></form>' +
    (rows.map(row => '<article class="row"><h3>' + time(row.start) + ' · ' + visitName(row) + '</h3><p>' +
      visitPlace(row) + ' · ' + statuses[row.status] + '</p><div>' + (row.status === 'blocked' ?
        button('Открыть время','unblock',row.id) : role === 'staff' ? button('Открыть заказ','open-visit',row.id) : '') + '</div></article>').join('') ||
      '<p class="muted">На этот день записей нет.</p>')) + '</div><div class="stack">' + panel('Загрузка постов',utilization) +
    panel('Смены мастеров',people.map(person => {
      const shift = schedule(state,person.id,filter.day);
      return '<div class="row"><strong>' + person.name + '</strong>' + form('shift','<div class="fields">' +
        input('start','Начало','type="time" required value="' + time(shift.start) + '"') +
        input('end','Окончание','type="time" required value="' + time(shift.end) + '"') + '</div>','Сохранить смену',person.id) + '</div>';
    }).join('')) + panel('Закрыть время',form('block',select('master','Мастер',people,people[0].id) +
    select('post','Пост',postOptions(filter.branch),'0') + '<div class="fields">' +
    input('start','Начало','type="time" required value="12:00"') + input('end','Окончание','type="time" required value="13:00"') +
    '</div>','Закрыть окно')) + '</div></div>';
}
function stock() {
  return panel('Остатки запчастей',state.stock.map(part => '<div class="row"><strong>' + part.name + '</strong><p>В наличии ' +
    part.count + '</p></div>').join('') + '<p class="muted">Списание доступно в заказ-наряде после начала работ.</p>');
}
const campaignTypes = ['Акция','Напоминание о визите','Плановое ТО','Сезонная смена шин','Сервисная кампания'];
function campaigns() {
  return '<div class="grid">' + panel('Пробная рассылка',form('campaign',select('topic','Тип уведомления',
    campaignTypes.map(name => ({id:name,name})),campaignTypes[0]) + '<label>Сообщение<textarea name="text" required maxlength="300"></textarea></label>' +
    '<p class="muted">Сообщение появится в уведомлениях клиента в этом браузере.</p>','Отправить в демо')) +
    panel('Журнал уведомлений',state.messages.map(msg => '<div class="row"><h3>' + esc(msg.topic) + '</h3><p>' + esc(msg.text) +
    '</p><small>' + esc(msg.date) + '</small></div>').join('') || '<p class="muted">Уведомлений пока нет.</p>') + '</div>';
}
const systems = ['АвтоДилер','stoCRM','Онлайн-касса','Мессенджер'];
function integrations() {
  return '<div class="grid">' + panel('Системы',systems.map(system => '<div class="row between"><strong>' + system +
    '</strong><div>' + button('Пробный обмен','sync',system) + '</div></div>').join('') +
    '<p class="muted">Тест имитирует обмен данными без подключения аккаунтов.</p>') +
    panel('Журнал обмена',state.integrations.map(item => '<div class="row"><strong>' + esc(item.system) +
    '</strong><p>' + esc(item.result) + '</p><small>' + esc(item.date) + '</small></div>').join('') ||
    '<p class="muted">Пока обменов нет.</p>') + '</div>';
}
const views = { booking,garage,repairs:jobs,price:calculator,loyalty,contacts,calendar,jobs,stock,campaigns,integrations };
function render() {
  get('roles').innerHTML = Object.entries(roleNames).map(([id,name]) => button(name,'role',id,'aria-pressed="' + (role === id) + '"')).join('');
  get('sections').innerHTML = Object.entries(sections[role]).map(([id,name]) => button(name,'section',id,'aria-pressed="' + (section === id) + '"')).join('');
  get('role-name').textContent = roleNames[role];
  get('title').textContent = sections[role][section];
  get('view').innerHTML = views[section]();
}


const setPage = (next,message) => {
  section = next;
  render();
  feedback(message);
};
const pay = (id,deposit) => mutate(data => {
  const row = selectRow(data,id);
  const due = workflow.total(row) - paidAmount(row);
  if (row.status === 'cancelled' || due <= 0 || (deposit && paidAmount(row) > 0)) throw Error('Платёж недоступен.');
  row.payments.push({ amount:deposit ? Math.min(due,1000) : due, kind:deposit ? 'Депозит' : 'Оплата',
    date:new Date().toLocaleString('ru-RU') });
},'Пробный платёж записан. Демо-чек доступен в заказе.');
function decide(id,decision) {
  mutate(data => {
    const row = data.visits.find(visit => visit.extras?.some(extra => extra.id === id));
    const extra = row && find(row.extras,id);
    if (!extra || extra.decision !== 'pending' || row.status !== 'repair') throw Error('Согласование уже закрыто.');
    extra.decision = decision;
  },decision === 'approved' ? 'Допработа согласована.' : 'Допработа отклонена.');
}
const actions = {
  role(value) {
    role = value;
    setPage(Object.keys(sections[role])[0]);
  },
  section: setPage,
  slot(value) {
    draft.start = Number(value);
    render();
    get('view').querySelector('[data-action="slot"][aria-pressed="true"]')?.focus();
    feedback('');
  },
  'open-visit'(id) {
    focusVisit = id;
    setPage(role === 'client' ? 'repairs' : 'jobs');
  },
  advance(id) {
    mutate(data => {
      const row = selectRow(data,id);
      const next = workflow.advance(row);
      if (!next) throw Error('Сначала дождитесь согласования работ.');
      row.status = next;
      notify(data,'Статус ремонта',visitName(row) + ' · ' + statuses[next]);
    },'Статус обновлён. Клиент получил уведомление в демо.');
  },
  cancel(id) {
    mutate(data => {
      const row = selectRow(data,id);
      if (row.status !== 'booked') throw Error('Можно отменить только предстоящий визит.');
      row.status = 'cancelled';
      notify(data,'Визит отменён',visitName(row) + ' · ' + visitTime(row));
    },'Запись отменена, время освобождено.');
  },
  unblock(id) {
    mutate(data => {
      data.visits = data.visits.filter(row => row.id !== id || row.status !== 'blocked');
    },'Окно снова открыто.');
  },
  approve: id => decide(id,'approved'),
  decline: id => decide(id,'declined'),
  pay: id => pay(id,false),
  deposit: id => pay(id,true),
  reminder(key) {
    mutate(data => { data.reminders[key] = !data.reminders[key]; },'Настройки напоминаний сохранены.');
  },
  sync(system) {
    mutate(data => {
      const visits = data.visits.filter(row => row.status !== 'blocked');
      const counts = {
        'АвтоДилер':'Заказ-нарядов: ' + visits.length,
        'stoCRM':'Записей клиентов: ' + visits.length,
        'Онлайн-касса':'Пробных чеков: ' + visits.reduce((sum,row) => sum + row.payments.length,0),
        'Мессенджер':'Уведомлений: ' + data.messages.length
      };
      data.integrations.unshift({ system, result:'Демо-обмен завершён. ' + counts[system], date:new Date().toLocaleString('ru-RU') });
    },'Результат пробного обмена добавлен в журнал.');
  }
};
const required = (data,key) => {
  const value = String(data.get(key) || '').trim();
  if (!value) throw Error('Заполните все обязательные поля.');
  return value;
};
function readPhoto(file) {
  if (!file?.size) return Promise.resolve('');
  if (file.size > 900000 || !['image/jpeg','image/png','image/webp'].includes(file.type)) {
    throw Error('Выберите JPG, PNG или WebP размером до 900 КБ.');
  }
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error('Не удалось открыть фото.'));
    reader.readAsDataURL(file);
  });
}
const forms = {
  booking(data) {
    if (draft.start === null) throw Error('Выберите время.');
    const name = required(data,'name');
    const service = find(services,draft.service);
    const id = uid();
    const saved = mutate(next => {
      const candidate = slot(next,{ branch:draft.branch, day:draft.day, master:draft.master, car:draft.car,
        service:draft.service,start:draft.start,minutes:service.minutes });
      if (!candidate || new Date(draft.day + 'T' + time(draft.start)) <= new Date()) throw Error('Окно недоступно. Выберите другое время.');
      if (!find(next.cars,draft.car)) throw Error('Выберите автомобиль из гаража.');
      const number = 101 + next.visits.filter(row => row.status !== 'blocked').length;
      const row = { ...candidate,id,number,name,price:service.price,status:'booked',extras:[],parts:[],payments:[],chat:[] };
      next.visits.push(row);
      notify(next,'Запись подтверждена',visitName(row) + ' · ' + visitTime(row) + ' · ' + visitPlace(row));
    });
    if (saved) {
      filter = { branch:draft.branch, day:draft.day };
      draft = { ...draft, start:null, name:'' };
      focusVisit = id;
      setPage('repairs','Пробная запись подтверждена. Ваш визит появился в календаре сотрудника.');
    }
  },
  car(data) {
    const name = String(data.get('name')).trim();
    const vin = String(data.get('vin')).trim().toUpperCase();
    if (!name && !vin) throw Error('Укажите марку и модель или VIN.');
    if (vin && !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) throw Error('VIN должен содержать 17 латинских букв и цифр, без I, O и Q.');
    const id = uid();
    if (mutate(next => {
      if (vin && next.cars.some(car => car.vin === vin)) throw Error('Автомобиль с этим VIN уже есть.');
      next.cars.push({ id, name:name || 'Автомобиль по VIN', vin });
    },'Автомобиль добавлен в гараж.')) draft.car = id;
  },
  chat(data,id) {
    const text = required(data,'text');
    mutate(next => {
      const row = selectRow(next,id);
      if (!workflow.active(row)) throw Error('Чат закрыт.');
      row.chat.push({ role,text });
      if (role === 'staff') notify(next,'Сообщение мастера',text);
    },'Сообщение добавлено в чат.');
  },
  async extra(data,id) {
    const name = required(data,'name');
    const price = Number(data.get('price'));
    if (!Number.isInteger(price) || price < 1) throw Error('Введите стоимость целым числом.');
    const photo = await readPhoto(data.get('photo'));
    mutate(next => {
      const row = selectRow(next,id);
      if (row.status !== 'repair') throw Error('Допработы доступны во время ремонта.');
      row.extras.push({ id:uid(), name,price,photo,decision:'pending' });
      notify(next,'Нужно согласование',name + ' · ' + money(price));
    },'Допработа отправлена клиенту на согласование.');
  },
  part(data,id) {
    mutate(next => {
      const row = selectRow(next,id);
      if (row.status !== 'repair') throw Error('Списание доступно во время ремонта.');
      const part = find(next.stock,data.get('part'));
      const amount = Number(data.get('amount'));
      if (!part || !workflow.deduct(part,amount)) throw Error('На складе не хватает запчастей или указано неверное количество.');
      row.parts.push({ name:part.name,amount });
    },'Запчасть списана и добавлена в заказ-наряд.');
  },
  shift(data,master) {
    const start = minutes(required(data,'start'));
    const end = minutes(required(data,'end'));
    if (start >= end) throw Error('Окончание смены должно быть позже начала.');
    mutate(next => {
      if (next.visits.some(row => row.master === master && row.day === filter.day && workflow.active(row) &&
        row.status !== 'blocked' && (row.start < start || row.start + row.minutes > end))) throw Error('Смена пересекается с существующей записью.');
      next.shifts[master + '/' + filter.day] = { start,end };
    },'Смена сохранена. Свободные окна пересчитаны.');
  },
  block(data) {
    const start = minutes(required(data,'start'));
    const end = minutes(required(data,'end'));
    if (start >= end) throw Error('Окончание должно быть позже начала.');
    mutate(next => {
      const block = { ...filter, master:data.get('master'),post:data.get('post'),id:uid(),start,minutes:end-start,status:'blocked' };
      if (!workflow.available(next.visits,block)) throw Error('На это время уже есть запись или блокировка.');
      next.visits.push(block);
    },'Время закрыто для выбранного мастера и поста.');
  },
  campaign(data) {
    const topic = required(data,'topic');
    const text = required(data,'text');
    mutate(next => {
      const preference = { 'Плановое ТО':'maintenance','Сезонная смена шин':'tires' }[topic];
      if (preference && !next.reminders[preference]) throw Error('У клиента выключено это напоминание.');
      notify(next,topic,text);
    },'Пробное уведомление появилось в разделе клиента.');
  }
};
document.addEventListener('click',event => {
  const target = event.target.closest('button[data-action]');
  if (!target) return;
  const { action,value } = target.dataset;
  actions[action]?.(value);
});
document.addEventListener('input',event => {
  const { target } = event;
  if (target.form?.dataset.form === 'booking' && target.name === 'name') draft.name = target.value;
});
document.addEventListener('change',event => {
  const { target } = event;
  if (target.tagName !== 'SELECT') return;
  if (target.form?.dataset.form === 'booking') {
    draft[target.name] = target.value;
    if (target.name === 'branch') draft.master = masterOptions(draft.branch)[0].id;
    if (target.name !== 'car') draft.start = null;
  } else if (target.form?.id === 'calendar-filter') filter[target.name] = target.value;
  else if (target.form?.id === 'calculator') estimate = target.value;
  else return;
  render();
  get('view').querySelector('select[name="' + target.name + '"]')?.focus();
  feedback('');
});
document.addEventListener('submit',async event => {
  event.preventDefault();
  const { target } = event;
  const handler = forms[target.dataset.form];
  if (!handler) return;
  const control = target.querySelector('button[type="submit"],button:not([type])');
  const data = new FormData(target);
  if (control) control.disabled = true;
  try { await handler(data,target.dataset.row); }
  catch (error) { feedback(error.message,true); }
  finally { if (control) control.disabled = false; }
});
window.addEventListener('storage',event => {
  if (event.key !== storageKey && event.key !== null) return;
  state = load();
  if (!find(state.cars,draft.car)) draft.car = state.cars[0].id;
  render();
});
render();
