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

    // Close modal on ESC key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeModal();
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

function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));
}

function toYMD(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function parseTripRange(dates) {
    const matches = [...String(dates || '').matchAll(/(\d{4})\/(\d{1,2})\/(\d{1,2})/g)];
    if (matches.length < 1) return null;
    const make = m => `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
    return {
        start: make(matches[0]),
        end: matches[1] ? make(matches[1]) : make(matches[0])
    };
}

function getDayDate(day, trip) {
    if (day.date) return day.date;
    const range = parseTripRange(trip.dates);
    if (!range) return '';
    const m = String(day.day || '').match(/\((\d{1,2})\/(\d{1,2})\)/);
    if (!m) return '';
    const startYear = Number(range.start.slice(0, 4));
    const startMonth = Number(range.start.slice(5, 7));
    const month = Number(m[1]);
    const year = month < startMonth ? startYear + 1 : startYear;
    return `${year}-${String(month).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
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
    });
    document.getElementById('planning-view').style.display = mode === 'planning' ? 'block' : 'none';
    document.getElementById('ontrip-view').style.display = mode === 'ontrip' ? 'block' : 'none';
    document.getElementById('mode-hint').textContent = mode === 'planning'
        ? '重點：準備進度與每日鳥瞰'
        : '重點：今天的一句話摘要、交通與告警';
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
                <div class="vn-section-head" data-toggle-section>
                    <div class="vn-section-title">📋 行前清單 <span class="vn-count" id="check-count"></span></div>
                    <span class="vn-arrow">▼</span>
                </div>
                <div class="vn-section-body">
                    <div class="vn-progress"><span id="check-progress"></span></div>
                    <div id="checklist-root"></div>
                </div>
            </div>`;
    }

    if (prep.pending && prep.pending.length) {
        html += `
            <div class="vn-section open" data-section>
                <div class="vn-section-head" data-toggle-section>
                    <div class="vn-section-title">⏳ 待預訂 / 待確認 <span class="vn-count" id="pending-count"></span></div>
                    <span class="vn-arrow">▼</span>
                </div>
                <div class="vn-section-body" id="pending-root"></div>
            </div>`;
    }

    const logisticsHtml = renderLogisticsHtml(prep);
    if (logisticsHtml) {
        html += `
            <div class="vn-section" data-section>
                <div class="vn-section-head" data-toggle-section>
                    <div class="vn-section-title">✈️ 交通與住宿</div>
                    <span class="vn-arrow">▼</span>
                </div>
                <div class="vn-section-body">
                    <div class="vn-logi">${logisticsHtml}</div>
                </div>
            </div>`;
    }

    const emergency = (trip.overview && trip.overview.emergency) || [];
    if (emergency.length) {
        html += `
            <div class="vn-section" data-section>
                <div class="vn-section-head" data-toggle-section>
                    <div class="vn-section-title">🆘 緊急資訊</div>
                    <span class="vn-arrow">▼</span>
                </div>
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
                <div class="vn-section-head" data-toggle-section>
                    <div class="vn-section-title">📌 行前須知</div>
                    <span class="vn-arrow">▼</span>
                </div>
                <div class="vn-section-body">
                    ${notesHtml ? `<div class="vn-legacy-notes">${notesHtml}</div>` : ''}
                    ${backups.length ? `<div class="vn-backups">${backups.map(b => `
                        <div class="vn-backup-row"><b>${esc(b.trigger || '')}</b> ➔ ${esc(b.action || '')}</div>`).join('')}</div>` : ''}
                </div>
            </div>`;
    }

    const days = trip.itinerary || [];
    html += `<div class="vn-days-heading">🗓️ 每日總覽 <small>收合只看一句話摘要</small></div>`;
    if (!days.length) {
        html += '<p class="vn-empty">此行程暫無詳細日程安排。</p>';
    } else {
        html += days.map((day, i) => renderDayCard(day, i, { open: i === 0 })).join('');
    }

    root.innerHTML = html;

    if (prep.checklist && prep.checklist.length) {
        renderChecklist(prep.checklist);
    }
    if (prep.pending && prep.pending.length) {
        renderPending(prep.pending);
    }

    root.querySelectorAll('[data-toggle-section]').forEach(head => {
        head.addEventListener('click', () => head.closest('[data-section]').classList.toggle('open'));
    });
    bindDayToggles(root);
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

function renderItemHtml(item, dayIndex, itemIndex) {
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

    return `
        <div class="vn-item" style="--type-color: var(--type-${type})">
            <div class="vn-item-time">${esc(item.time || '—')}</div>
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
    const itemsHtml = items.map((item, i) => renderItemHtml(item, index, i)).join('');
    const transportHtml = (day.transport || []).map(t => `<span class="vn-pill">${esc(t)}</span>`).join('');
    const alertHtml = day.alert ? `<span class="vn-pill alert">⚠️ ${esc(day.alert)}</span>` : '';
    const takeaway = day.takeaway || '';

    return `
        <div class="vn-day${opts.open ? ' open' : ''}${opts.today ? ' today' : ''}" data-day-index="${index}">
            <div class="vn-day-head" data-toggle-day>
                <span class="vn-day-chip">${esc(day.day || ('Day ' + (index + 1)))}</span>
                <div class="vn-day-main">
                    <div class="vn-day-title">${esc(day.title || '')}</div>
                    ${takeaway ? `<div class="vn-takeaway">${esc(takeaway)}</div>` : ''}
                    ${(transportHtml || alertHtml) ? `<div class="vn-day-meta">${transportHtml}${alertHtml}</div>` : ''}
                </div>
                <span class="vn-arrow">▼</span>
            </div>
            <div class="vn-day-body">
                ${day.notes ? `<div class="vn-day-note">${day.notes}</div>` : ''}
                <div class="vn-timeline">${itemsHtml || '<p class="vn-empty" style="padding:1rem;">今天沒有安排行程，自由探索！</p>'}</div>
            </div>
        </div>`;
}

function bindDayToggles(container) {
    container.querySelectorAll('[data-toggle-day]').forEach(head => {
        head.addEventListener('click', () => head.parentElement.classList.toggle('open'));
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
    const dayDate = getDayDate(day, trip);
    const isToday = dayDate === toYMD(new Date());

    const stripHtml = `
        <div class="vn-today-banner">📍 ${isToday ? '今天是' : '顯示'} ${esc(day.day || '')}｜${esc(day.takeaway || day.title || '')}</div>
        ${day.alert ? `<div class="vn-today-banner alert">⚠️ ${esc(day.alert)}</div>` : ''}`;

    const railHtml = days.map((d, i) => {
        const label = String(d.day || ('Day ' + (i + 1))).replace(/\s*\(.*\)\s*$/, '');
        return `<button class="${i === currentDayIndex ? 'active' : ''}" data-rail-day="${i}">${esc(label)}</button>`;
    }).join('');

    root.innerHTML = `
        <div class="vn-today-strip">${stripHtml}</div>
        <div class="vn-rail">${railHtml}</div>
        <div id="ontrip-day">${renderDayCard(day, currentDayIndex, { open: true, today: isToday })}</div>`;

    root.querySelectorAll('[data-rail-day]').forEach(btn => {
        btn.addEventListener('click', () => {
            currentDayIndex = Number(btn.dataset.railDay);
            renderOnTrip();
        });
    });
    bindDayToggles(root);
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
}

function closeModal() {
    const modal = document.getElementById('detail-modal');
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
