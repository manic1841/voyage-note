document.addEventListener('DOMContentLoaded', () => {
    const password = sessionStorage.getItem('voyage_password');
    if (!password) {
        window.location.href = 'index.html';
        return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const tripId = urlParams.get('trip');

    if (!tripId) {
        showError('未指定旅遊手冊 ID。');
        return;
    }

    loadTripDetail(tripId, password);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeModal();
        if (e.key === 'Tab') {
            const modal = document.getElementById('detail-modal');
            if (modal.style.display === 'none') return;
            const focusable = [...modal.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
                .filter(element => element.getClientRects().length);
            if (!focusable.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    });
});

async function loadTripDetail(tripId, password) {
    try {
        const response = await fetch(`trips/${encodeURIComponent(tripId)}.json.enc?t=${Date.now()}`);
        if (!response.ok) {
            if (response.status === 404) {
                throw new Error('找不到指定的旅遊手冊，可能尚未發布或檔名不正確。');
            }
            throw new Error('無法載入旅遊手冊資料。');
        }

        const encryptedData = await response.text();
        const decryptedJson = await decryptData(encryptedData.trim(), password);
        const trip = JSON.parse(decryptedJson);

        renderTrip(trip);
    } catch (err) {
        console.error(err);
        showError(err.message);
    }
}

/* ====================================================
   Trip State & Helpers
   ==================================================== */

const TYPE_LABEL = {
    transport: '交通',
    food: '美食',
    sight: '景點',
    stay: '住宿',
    alert: '提醒',
    activity: '活動',
    free: '自由'
};

let currentTrip = null;
let currentTripId = '';
let currentMode = 'planning';
let currentDayIndex = 0;
let modalTrigger = null;

function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));
}

const TIME_STATUS_LABEL = {
    upcoming: '未開始',
    current: '進行中',
    started: '已開始',
    ended: '已結束',
    unknown: '狀態未判定'
};

const DAY_STATUS_LABEL = {
    past: '已過',
    today: '今天',
    future: '未來',
    unknown: '日期未定'
};

function getDayChoiceLabel(day, index, status) {
    return `第 ${index + 1} 天${day.day ? '：' + day.day : ''}（${DAY_STATUS_LABEL[status]}）`;
}

function findTodayIndex(trip) {
    const today = toYMD(new Date());
    const days = trip.itinerary || [];
    let fallback = 0;
    for (let i = 0; i < days.length; i++) {
        const d = getDayDate(days[i], trip);
        if (!d) continue;
        if (d === today) return i;
        if (d <= today) fallback = i;
    }
    return fallback;
}

function isOngoingTrip(trip) {
    const range = parseTripRange(trip.dates);
    if (!range) return false;
    const today = toYMD(new Date());
    return today >= range.start && today <= range.end;
}

function inferType(item, text) {
    if (item.type) return item.type;
    // Strip variation selectors (U+FE0F) so emoji checks don't false-match
    const t = String(text || '').replace(/\uFE0F/g, '');
    if (/🏨|入住|住宿|飯店|旅館|AirBnB|Motel|Check-?in/u.test(t)) return 'stay';
    if (/[🍣🍴🍗🥧☕🍔🥐🍽🍜🍛🍱🍤🍙🥩🍷]|晚餐|午餐|早餐|美食|餐廳|食堂|居酒屋|壽司|咖哩/u.test(t)) return 'food';
    if (/[✈🚗🚙🚌🚕🚠🛫🛬🚶🚆🚄]|機場|搭乘|前往|出發|租車|還車|移動|車程|巴士|電車|退房/u.test(t)) return 'transport';
    if (/[⛪🌳🌅🛍🔭🥾🏛🌉🐧🚡🪂🏔🌌🌊🌿]|景點|散步|纜車|美術館|商店街/u.test(t)) return 'sight';
    return 'activity';
}

function splitActivity(activity) {
    const parts = String(activity ?? '').split(/<br\s*\/?>|\n/i);
    return { title: parts.shift() || '', rest: parts.join('<br>') };
}

/* ====================================================
   Main Render
   ==================================================== */

function renderTrip(trip) {
    currentTrip = trip;
    currentTripId = new URLSearchParams(window.location.search).get('trip') || trip.title;

    document.getElementById('loading-view').style.display = 'none';
    document.getElementById('trip-detail-view').style.display = 'block';

    document.getElementById('trip-title').textContent = trip.title;
    document.title = `${trip.title} - Voyage Note`;
    document.getElementById('trip-dates').textContent = trip.dates;

    const summaryEl = document.getElementById('trip-summary');
    const summary = trip.summary || (trip.overview && trip.overview.summary) || '';
    summaryEl.textContent = summary;
    summaryEl.style.display = summary ? 'block' : 'none';

    currentDayIndex = findTodayIndex(trip);
    currentMode = isOngoingTrip(trip) ? 'ontrip' : 'planning';

    renderPlanning();
    renderOnTrip();
    setMode(currentMode);
}

function setMode(mode) {
    currentMode = mode;
    document.querySelectorAll('#mode-switch button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
        btn.setAttribute('aria-pressed', String(btn.dataset.mode === mode));
    });
    document.getElementById('planning-view').style.display = mode === 'planning' ? 'block' : 'none';
    document.getElementById('ontrip-view').style.display = mode === 'ontrip' ? 'block' : 'none';
    document.getElementById('mode-hint').textContent = mode === 'planning'
        ? '查看行前準備與每日總覽'
        : '依裝置當地時間顯示行程狀態';
    if (mode === 'ontrip') renderOnTrip();
}

/* ====================================================
   Planning View
   ==================================================== */

function renderPlanning() {
    const trip = currentTrip;
    const root = document.getElementById('planning-view');
    const prep = trip.prep || {};
    let html = '';

    if (prep.checklist && prep.checklist.length) {
        html += `
            <div class="vn-section open" data-section>
                <button type="button" class="vn-section-head" data-toggle-section aria-expanded="true">
                    <span class="vn-section-title">📋 行前清單 <span class="vn-count" id="check-count"></span></span>
                    <span class="vn-arrow" aria-hidden="true">▼</span>
                </button>
                <div class="vn-section-body">
                    <div class="vn-progress"><span id="check-progress"></span></div>
                    <div id="checklist-root"></div>
                </div>
            </div>`;
    }

    if (prep.pending && prep.pending.length) {
        html += `
            <div class="vn-section open" data-section>
                <button type="button" class="vn-section-head" data-toggle-section aria-expanded="true">
                    <span class="vn-section-title">⏳ 待預訂 / 待確認 <span class="vn-count" id="pending-count"></span></span>
                    <span class="vn-arrow" aria-hidden="true">▼</span>
                </button>
                <div class="vn-section-body" id="pending-root"></div>
            </div>`;
    }

    const logisticsHtml = renderLogisticsHtml(prep);
    if (logisticsHtml) {
        html += `
            <div class="vn-section" data-section>
                <button type="button" class="vn-section-head" data-toggle-section aria-expanded="false">
                    <span class="vn-section-title">✈️ 交通與住宿</span>
                    <span class="vn-arrow" aria-hidden="true">▼</span>
                </button>
                <div class="vn-section-body">
                    <div class="vn-logi">${logisticsHtml}</div>
                </div>
            </div>`;
    }

    const emergency = (trip.overview && trip.overview.emergency) || [];
    if (emergency.length) {
        html += `
            <div class="vn-section" data-section>
                <button type="button" class="vn-section-head" data-toggle-section aria-expanded="false">
                    <span class="vn-section-title">🆘 緊急資訊</span>
                    <span class="vn-arrow" aria-hidden="true">▼</span>
                </button>
                <div class="vn-section-body">
                    <div class="vn-logi">
                        ${emergency.map(e => `
                            <div class="vn-logi-card">
                                <h4>${esc(e.label || '')}</h4>
                                <div class="vn-kv">${esc(e.value || '')}</div>
                            </div>`).join('')}
                    </div>
                </div>
            </div>`;
    }

    const notesHtml = (trip.reference && trip.reference.notes) || trip.notes || '';
    const backups = (trip.reference && trip.reference.backups) || [];
    if (notesHtml || backups.length) {
        html += `
            <div class="vn-section" data-section>
                <button type="button" class="vn-section-head" data-toggle-section aria-expanded="false">
                    <span class="vn-section-title">📌 行前須知</span>
                    <span class="vn-arrow" aria-hidden="true">▼</span>
                </button>
                <div class="vn-section-body">
                    ${notesHtml ? `<div class="vn-legacy-notes">${notesHtml}</div>` : ''}
                    ${backups.length ? `<div class="vn-backups">${backups.map(b => `
                        <div class="vn-backup-row"><b>${esc(b.trigger || '')}</b> ➔ ${esc(b.action || '')}</div>`).join('')}</div>` : ''}
                </div>
            </div>`;
    }

    const days = trip.itinerary || [];
    html += `<div class="vn-days-heading"><h3>🗓️ 每日總覽</h3>${days.length ? '<div class="vn-day-controls"><button type="button" data-days-open="true">全部展開</button><button type="button" data-days-open="false">全部收合</button></div>' : ''}</div>`;
    if (!days.length) {
        html += '<p class="vn-empty">此行程暫無詳細日程安排。</p>';
    } else {
        html += days.map((day, i) => renderDayCard(day, i)).join('');
    }

    root.innerHTML = html;

    if (prep.checklist && prep.checklist.length) {
        renderChecklist(prep.checklist);
    }
    if (prep.pending && prep.pending.length) {
        renderPending(prep.pending);
    }

    root.querySelectorAll('[data-toggle-section]').forEach(head => {
        head.addEventListener('click', () => {
            const open = head.closest('[data-section]').classList.toggle('open');
            head.setAttribute('aria-expanded', String(open));
        });
    });
    bindDayToggles(root);
    root.querySelectorAll('[data-days-open]').forEach(button => {
        button.addEventListener('click', () => {
            const open = button.dataset.daysOpen === 'true';
            root.querySelectorAll('.vn-day').forEach(day => {
                day.classList.toggle('open', open);
                day.querySelector('[data-toggle-day]').setAttribute('aria-expanded', String(open));
            });
        });
    });
}

function getCheckState() {
    try {
        return JSON.parse(localStorage.getItem('voyage_check_' + currentTripId)) || {};
    } catch (err) {
        return {};
    }
}

function saveCheckState(state) {
    try {
        localStorage.setItem('voyage_check_' + currentTripId, JSON.stringify(state));
    } catch (err) {
        // ignore storage failures
    }
}

function renderChecklist(list) {
    const root = document.getElementById('checklist-root');
    if (!root) return;
    const saved = getCheckState();

    const isDone = (item, index) => {
        const key = item.id || ('item-' + index);
        return Object.prototype.hasOwnProperty.call(saved, key) ? !!saved[key] : !!item.done;
    };

    const categories = [];
    list.forEach(item => {
        const cat = item.category || '其他';
        if (!categories.includes(cat)) categories.push(cat);
    });

    let html = '';
    categories.forEach(cat => {
        html += `<div class="vn-check-cat">${esc(cat)}</div>`;
        list.forEach((item, index) => {
            if ((item.category || '其他') !== cat) return;
            const done = isDone(item, index);
            const key = item.id || ('item-' + index);
            html += `
                <label class="vn-check-row${done ? ' done' : ''}" data-check-key="${esc(key)}">
                    <input type="checkbox" ${done ? 'checked' : ''}>
                    <span class="vn-check-text">${esc(item.text || '')}${item.deadline ? `<span class="vn-deadline">${esc(item.deadline)}</span>` : ''}</span>
                </label>`;
        });
    });
    root.innerHTML = html;

    root.querySelectorAll('input[type=checkbox]').forEach(cb => {
        cb.addEventListener('change', e => {
            const row = e.target.closest('.vn-check-row');
            const state = getCheckState();
            state[row.dataset.checkKey] = e.target.checked;
            saveCheckState(state);
            row.classList.toggle('done', e.target.checked);
            updateCheckProgress(list);
        });
    });
    updateCheckProgress(list);
}

function updateCheckProgress(list) {
    const saved = getCheckState();
    const done = list.filter((item, index) => {
        const key = item.id || ('item-' + index);
        return Object.prototype.hasOwnProperty.call(saved, key) ? !!saved[key] : !!item.done;
    }).length;
    const countEl = document.getElementById('check-count');
    const progressEl = document.getElementById('check-progress');
    if (countEl) countEl.textContent = `${done}/${list.length}`;
    if (progressEl) progressEl.style.width = `${list.length ? (done / list.length) * 100 : 0}%`;
}

function renderPending(list) {
    const root = document.getElementById('pending-root');
    if (!root) return;
    const statusText = { unbooked: '未預訂', pending: '待確認', done: '已完成' };
    const order = { unbooked: 0, pending: 1, done: 2 };
    const openCount = list.filter(i => (i.status || 'pending') !== 'done').length;
    const countEl = document.getElementById('pending-count');
    if (countEl) countEl.textContent = `${openCount} 項待處理`;

    root.innerHTML = [...list]
        .sort((a, b) => (order[a.status || 'pending'] ?? 1) - (order[b.status || 'pending'] ?? 1))
        .map(item => {
            const status = item.status || 'pending';
            const meta = [item.relatedDay, item.note].filter(Boolean).join(' · ');
            return `
                <div class="vn-pending-row">
                    <span class="vn-status ${esc(status)}">${statusText[status] || esc(status)}</span>
                    <div class="vn-pending-text">
                        <strong>${esc(item.text || '')}</strong>
                        ${meta ? `<small>${esc(meta)}</small>` : ''}
                    </div>
                </div>`;
        }).join('');
}

function formatPlace(place) {
    if (!place) return '';
    if (typeof place === 'string') return place;
    return [
        place.date,
        place.time,
        place.location,
        place.phone ? `📞 ${place.phone}` : ''
    ].filter(Boolean).join(' ');
}

function renderLogisticsHtml(prep) {
    let html = '';

    (prep.flights || []).forEach(f => {
        let route = f.route || '';
        if (!route && (f.from || f.to)) {
            const fmt = a => a ? `${a.airport || ''}${a.terminal ? ' ' + a.terminal : ''} ${a.time || ''}`.trim() : '';
            route = [fmt(f.from), fmt(f.to)].filter(Boolean).join(' → ');
        }
        html += `
            <div class="vn-logi-card">
                <h4>✈️ ${esc(f.flightNo || '航班')} ${f.date ? `<span style="color:var(--text-muted);font-weight:400">${esc(f.date)}</span>` : ''}</h4>
                ${route ? `<div class="vn-kv"><b>${esc(route)}</b></div>` : ''}
                ${f.note ? `<div class="vn-kv">${esc(f.note)}</div>` : ''}
            </div>`;
    });

    (prep.rentals || []).forEach(r => {
        const pickup = formatPlace(r.pickup);
        const dropoff = formatPlace(r.dropoff);
        const extra = r.extra || [r.car, r.cost, r.notes].filter(Boolean).join('・');
        html += `
            <div class="vn-logi-card">
                <h4>${esc(r.title || ('🚗 ' + (r.company || '租車')))}</h4>
                ${pickup ? `<div class="vn-kv"><b>取車：</b>${esc(pickup)}</div>` : ''}
                ${dropoff ? `<div class="vn-kv"><b>還車：</b>${esc(dropoff)}</div>` : ''}
                ${extra ? `<div class="vn-kv">${esc(extra)}</div>` : ''}
                ${r.warn ? `<div class="vn-warn">⚠️ ${esc(r.warn)}</div>` : ''}
            </div>`;
    });

    (prep.stays || []).forEach(s => {
        let period = s.period || '';
        if (!period) {
            const p = [s.checkin, s.checkout].filter(Boolean).join(' – ');
            if (p) period = p + (s.nights ? `（${s.nights} 晚）` : '');
        }
        const lines = [];
        if (s.address) lines.push(`<div class="vn-kv"><b>地址：</b>${esc(s.address)}</div>`);
        if (s.phone) lines.push(`<div class="vn-kv"><b>電話：</b>${esc(s.phone)}</div>`);
        if (s.mapUrl) lines.push(`<div class="vn-kv"><a href="${esc(s.mapUrl)}" target="_blank" rel="noopener">🗺️ 開啟地圖</a></div>`);
        if (s.parking) lines.push(`<div class="vn-kv">🅿️ ${esc(s.parking)}</div>`);
        if (s.notes) lines.push(`<div class="vn-kv">${esc(s.notes)}</div>`);
        html += `
            <div class="vn-logi-card">
                <h4>${esc(s.title || ('🏨 ' + (s.name || '住宿')))}</h4>
                ${period ? `<div class="vn-kv"><b>${esc(period)}</b></div>` : ''}
                ${lines.join('')}
                ${s.warn ? `<div class="vn-warn">⚠️ ${esc(s.warn)}</div>` : ''}
            </div>`;
    });

    return html;
}

/* ====================================================
   Day Card Rendering
   ==================================================== */

function renderItemHtml(item, dayIndex, itemIndex, onTrip = false, day = null, now = new Date()) {
    const rawActivity = item.activity ? String(item.activity) : '';
    const split = splitActivity(rawActivity);
    const titleHtml = item.title ? esc(item.title) : split.title;
    const summarySource = item.summary
        ? esc(item.summary)
        : (item.activity ? (item.title ? rawActivity : split.rest) : '');
    const type = inferType(item, titleHtml);

    const actions = [];
    if (item.phone) {
        actions.push(`<a class="vn-mini-btn" href="tel:${esc(item.phone)}" onclick="event.stopPropagation()">📞 ${esc(item.phone)}</a>`);
    }
    if (item.mapUrl) {
        actions.push(`<a class="vn-mini-btn" href="${esc(item.mapUrl)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">🗺️ 地圖</a>`);
    }
    if (item.details) {
        const safeId = `details-${dayIndex}-${itemIndex}`;
        window._tripDetailsMap = window._tripDetailsMap || {};
        window._tripDetailsMap[safeId] = item.details;
        actions.push(`<button class="vn-mini-btn" onclick="event.stopPropagation(); openModal('${safeId}')">ℹ️ 詳細介紹</button>`);
    }
    const status = onTrip ? getTimeStatus(day, item, currentTrip, now) : '';

    return `
        <div class="vn-item" ${onTrip ? `data-time-status-item="${itemIndex}" data-time-status="${status}"` : ''} style="--type-color: var(--type-${type})">
            <div class="vn-item-time"><span>${esc(item.time || '—')}</span>${onTrip ? `<span class="vn-time-status">${TIME_STATUS_LABEL[status]}</span>` : ''}</div>
            <div class="vn-item-dot-wrap"><span class="vn-item-dot"></span></div>
            <div class="vn-item-content">
                <div class="vn-item-title">
                    <span class="vn-item-type">${TYPE_LABEL[type] || ''}</span>${titleHtml}
                </div>
                ${summarySource ? `<div class="vn-item-summary">${summarySource}</div>` : ''}
                ${actions.length ? `<div class="vn-item-actions">${actions.join('')}</div>` : ''}
            </div>
        </div>`;
}

function renderDayCard(day, index, opts = {}) {
    const items = day.items || [];
    const now = new Date();
    const itemsHtml = items.map((item, i) => renderItemHtml(item, index, i, opts.onTrip, day, now)).join('');
    const transportHtml = (day.transport || []).map(t => `<span class="vn-pill">${esc(t)}</span>`).join('');
    const alertHtml = day.alert ? `<span class="vn-pill alert">⚠️ ${esc(day.alert)}</span>` : '';
    const takeaway = day.takeaway || '';

    return `
        <div class="vn-day${opts.open ? ' open' : ''}${opts.today ? ' today' : ''}" data-day-index="${index}">
            <button type="button" class="vn-day-head" data-toggle-day aria-expanded="${!!opts.open}">
                <span class="vn-day-chip">${esc(day.day || ('Day ' + (index + 1)))}</span>
                <span class="vn-day-main">
                    <span class="vn-day-title">${esc(day.title || '')}</span>
                    ${takeaway ? `<span class="vn-takeaway">${esc(takeaway)}</span>` : ''}
                    ${(transportHtml || alertHtml) ? `<span class="vn-day-meta">${transportHtml}${alertHtml}</span>` : ''}
                </span>
                <span class="vn-arrow" aria-hidden="true">▼</span>
            </button>
            <div class="vn-day-body">
                ${day.notes ? `<div class="vn-day-note">${day.notes}</div>` : ''}
                <div class="vn-timeline">${itemsHtml || '<p class="vn-empty" style="padding:1rem;">今天沒有安排行程，自由探索！</p>'}</div>
            </div>
        </div>`;
}

function bindDayToggles(container) {
    container.querySelectorAll('[data-toggle-day]').forEach(head => {
        head.addEventListener('click', () => {
            const open = head.parentElement.classList.toggle('open');
            head.setAttribute('aria-expanded', String(open));
        });
    });
}

/* ====================================================
   On-trip View
   ==================================================== */

function renderOnTrip() {
    const trip = currentTrip;
    const root = document.getElementById('ontrip-view');
    const days = trip.itinerary || [];

    if (!days.length) {
        root.innerHTML = '<p class="vn-empty">此行程暫無詳細日程安排。</p>';
        return;
    }

    if (currentDayIndex < 0 || currentDayIndex >= days.length) currentDayIndex = 0;
    const day = days[currentDayIndex];
    const now = new Date();
    const isToday = getDayStatus(day, trip, now) === 'today';

    const stripHtml = `
        <div class="vn-today-banner" data-ontrip-banner>📍 ${isToday ? '今天' : '已選擇'} ${esc(day.day || ('Day ' + (currentDayIndex + 1)))} · 第 ${currentDayIndex + 1} / ${days.length} 天</div>
        ${day.alert ? `<div class="vn-today-banner alert">⚠️ ${esc(day.alert)}</div>` : ''}`;

    const railHtml = days.map((d, i) => {
        const status = getDayStatus(d, trip, now);
        const label = getDayChoiceLabel(d, i, status);
        return `<button type="button" class="${i === currentDayIndex ? 'active' : ''}" data-rail-day="${i}" data-day-status="${status}" title="${esc(label)}" aria-label="${esc(label)}" aria-pressed="${i === currentDayIndex}">${i + 1}</button>`;
    }).join('');

    root.innerHTML = `
        <div class="vn-today-strip">${stripHtml}</div>
        <div class="vn-rail" aria-label="選擇行程日期">${railHtml}</div>
        <div class="vn-day-key" aria-label="日期狀態圖例">
            <span data-day-status="past">已過</span>
            <span data-day-status="today">今天</span>
            <span data-day-status="future">未來</span>
            <span data-day-status="unknown">日期未定</span>
        </div>
        <p class="vn-time-hint">依裝置當地時間顯示，不代表實際完成狀態。</p>
        <div id="ontrip-day">${renderDayCard(day, currentDayIndex, { open: true, today: isToday, onTrip: true })}</div>`;

    const rail = root.querySelector('.vn-rail');
    const selectedDay = rail.querySelector('[data-rail-day].active');
    rail.scrollLeft = selectedDay.offsetLeft - (rail.clientWidth - selectedDay.offsetWidth) / 2;

    root.querySelectorAll('[data-rail-day]').forEach(btn => {
        btn.addEventListener('click', () => {
            currentDayIndex = Number(btn.dataset.railDay);
            renderOnTrip();
            root.querySelector(`[data-rail-day="${currentDayIndex}"]`).focus({ preventScroll: true });
        });
    });
    bindDayToggles(root);
}

function updateOnTripTimeStatuses() {
    if (!currentTrip || currentMode !== 'ontrip') return;
    const day = (currentTrip.itinerary || [])[currentDayIndex];
    if (!day) return;
    const root = document.getElementById('ontrip-view');
    const now = new Date();
    const isToday = getDayStatus(day, currentTrip, now) === 'today';
    const banner = root.querySelector('[data-ontrip-banner]');
    if (!banner) return;
    const bannerText = `📍 ${isToday ? '今天' : '已選擇'} ${day.day || ('Day ' + (currentDayIndex + 1))} · 第 ${currentDayIndex + 1} / ${currentTrip.itinerary.length} 天`;
    if (banner.textContent !== bannerText) banner.textContent = bannerText;
    root.querySelector('#ontrip-day .vn-day').classList.toggle('today', isToday);
    root.querySelectorAll('[data-rail-day]').forEach(button => {
        const index = Number(button.dataset.railDay);
        const choice = currentTrip.itinerary[index];
        const status = getDayStatus(choice, currentTrip, now);
        if (button.dataset.dayStatus !== status) {
            button.dataset.dayStatus = status;
            const label = getDayChoiceLabel(choice, index, status);
            button.setAttribute('aria-label', label);
            button.title = label;
        }
    });
    root.querySelectorAll('[data-time-status-item]').forEach(element => {
        const item = (day.items || [])[Number(element.dataset.timeStatusItem)];
        const status = getTimeStatus(day, item, currentTrip, now);
        if (element.dataset.timeStatus !== status) {
            element.dataset.timeStatus = status;
            element.querySelector('.vn-time-status').textContent = TIME_STATUS_LABEL[status];
        }
    });
}

/* Bind mode switch once */
document.addEventListener('DOMContentLoaded', () => {
    const switchEl = document.getElementById('mode-switch');
    if (!switchEl) return;
    switchEl.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.dataset.mode === currentMode) return;
            setMode(btn.dataset.mode);
        });
    });
    setInterval(() => {
        if (!document.hidden) updateOnTripTimeStatuses();
    }, 1000);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) updateOnTripTimeStatuses();
    });
});

/* ====================================================
   Attraction Details Modal
   ==================================================== */

function openModal(detailsId) {
    const details = (window._tripDetailsMap || {})[detailsId];
    if (!details) return;

    const modal = document.getElementById('detail-modal');
    const galleryContainer = document.getElementById('modal-gallery');
    const titleEl = document.getElementById('modal-title');
    const textEl = document.getElementById('modal-text');
    modalTrigger = document.activeElement;

    // Populate title
    titleEl.innerHTML = details.title || '';

    // Populate text content (supports HTML formatting)
    textEl.innerHTML = details.content || '';

    // Build gallery
    galleryContainer.innerHTML = '';
    const images = details.images || [];
    if (images.length > 0) {
        let dotsHtml = '';
        let slidesHtml = images.map((src, i) => {
            dotsHtml += `<button class="gallery-dot${i === 0 ? ' active' : ''}" onclick="goToSlide(${i})" aria-label="圖片 ${i + 1}"></button>`;
            return `<div class="gallery-slide"><img src="${src}" alt="景點圖片 ${i + 1}" loading="lazy"></div>`;
        }).join('');

        galleryContainer.innerHTML = `
            <div class="gallery-track" id="gallery-track" onscroll="updateGalleryDots(this)">
                ${slidesHtml}
            </div>
            ${images.length > 1 ? `<div class="gallery-dots" id="gallery-dots">${dotsHtml}</div>` : ''}
        `;
    }

    // Show modal
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden'; // prevent background scroll
    modal.querySelector('.modal-close-btn').focus();
}

function closeModal() {
    const modal = document.getElementById('detail-modal');
    if (modal.style.display === 'none') return;
    const card = modal.querySelector('.modal-card');

    // Play exit animation before hiding
    card.style.animation = 'none';
    card.offsetHeight; // force reflow
    const isMobile = window.innerWidth < 640;
    card.style.animation = isMobile
        ? 'slideDownCard 0.25s ease forwards'
        : 'scaleOutCard 0.2s ease forwards';

    // Inject transient exit keyframes once
    if (!document.getElementById('modal-exit-keyframes')) {
        const style = document.createElement('style');
        style.id = 'modal-exit-keyframes';
        style.textContent = `
            @keyframes slideDownCard { from { transform: translateY(0); opacity: 1; } to { transform: translateY(100%); opacity: 0; } }
            @keyframes scaleOutCard  { from { transform: scale(1);   opacity: 1; } to { transform: scale(0.92);  opacity: 0; } }
        `;
        document.head.appendChild(style);
    }

    setTimeout(() => {
        modal.style.display = 'none';
        document.body.style.overflow = '';
        // Reset card animation for next open
        card.style.animation = '';
        if (modalTrigger && modalTrigger.isConnected) modalTrigger.focus();
    }, 250);
}

function handleModalOverlayClick(event) {
    // Close only when clicking the dark backdrop, not the card itself
    if (event.target === event.currentTarget) {
        closeModal();
    }
}

/* Gallery dot sync on scroll */
function updateGalleryDots(track) {
    const slideWidth = track.clientWidth;
    const index = Math.round(track.scrollLeft / slideWidth);
    const dots = document.querySelectorAll('.gallery-dot');
    dots.forEach((dot, i) => dot.classList.toggle('active', i === index));
}

function goToSlide(index) {
    const track = document.getElementById('gallery-track');
    if (!track) return;
    track.scrollTo({ left: track.clientWidth * index, behavior: 'smooth' });
}

/* ====================================================
   Utilities
   ==================================================== */

function showError(message) {
    document.getElementById('loading-view').style.display = 'none';
    document.getElementById('trip-detail-view').style.display = 'none';
    const errorView = document.getElementById('error-view');
    errorView.style.display = 'block';
    document.getElementById('error-message').textContent = message;
}

function logout() {
    sessionStorage.removeItem('voyage_password');
    window.location.href = 'index.html';
}
