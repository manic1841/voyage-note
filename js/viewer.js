document.addEventListener('DOMContentLoaded', () => {
    const password = sessionStorage.getItem('voyage_password');
    if (!password) {
        // No session password, redirect back to portal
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

function renderTrip(trip) {
    document.getElementById('loading-view').style.display = 'none';
    document.getElementById('trip-detail-view').style.display = 'block';

    // Title and Dates
    document.getElementById('trip-title').textContent = trip.title;
    document.title = `${trip.title} - Voyage Note`;
    document.getElementById('trip-dates').textContent = trip.dates;

    // Notes Section
    const notesEl = document.getElementById('trip-notes');
    if (trip.notes) {
        notesEl.textContent = trip.notes;
        notesEl.style.display = 'block';
    } else {
        notesEl.style.display = 'none';
    }

    // Itinerary Day-by-Day Accordion
    const itineraryContainer = document.getElementById('trip-itinerary');
    itineraryContainer.innerHTML = '';

    if (!trip.itinerary || trip.itinerary.length === 0) {
        itineraryContainer.innerHTML = '<p style="color: var(--text-muted); text-align: center; padding: 2rem;">此行程暫無詳細日程安排。</p>';
        return;
    }

    trip.itinerary.forEach((day, index) => {
        const dayDiv = document.createElement('div');
        dayDiv.className = 'itinerary-day';
        
        // Open the first day by default
        if (index === 0) {
            dayDiv.classList.add('day-day-active');
        }

        // Generate timeline list
        let timelineHtml = '<div class="timeline">';
        if (day.items && day.items.length > 0) {
            day.items.forEach(item => {
                timelineHtml += `
                    <div class="timeline-item">
                        <div class="item-time">${item.time}</div>
                        <div class="item-activity">${item.activity}</div>
                    </div>
                `;
            });
        } else {
            timelineHtml += '<p style="color: var(--text-muted); font-size: 0.9rem;">今天沒有安排行程，自由探索！</p>';
        }
        timelineHtml += '</div>';

        dayDiv.innerHTML = `
            <div class="day-header" onclick="toggleDay(this)">
                <h3><span>${day.day}</span> ${day.title || ''}</h3>
                <span class="day-arrow">▼</span>
            </div>
            <div class="day-content">
                ${timelineHtml}
            </div>
        `;

        itineraryContainer.appendChild(dayDiv);
    });
}

function toggleDay(headerEl) {
    const dayDiv = headerEl.parentElement;
    const isActive = dayDiv.classList.contains('day-day-active');
    
    // Close other days if desired (accordion style), or just toggle current.
    // We will just toggle the current one so users can keep multiple open if they want.
    if (isActive) {
        dayDiv.classList.remove('day-day-active');
    } else {
        dayDiv.classList.add('day-day-active');
    }
}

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
