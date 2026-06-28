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
                // Build the details button if a details object exists
                let detailsBtnHtml = '';
                if (item.details) {
                    // Serialize details safely for inline onclick
                    const safeId = `details-${Math.random().toString(36).slice(2)}`;
                    // We'll store details on a global map and reference by id
                    window._tripDetailsMap = window._tripDetailsMap || {};
                    window._tripDetailsMap[safeId] = item.details;
                    detailsBtnHtml = `
                        <button class="details-btn" onclick="openModal('${safeId}')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <circle cx="12" cy="12" r="10"/>
                                <line x1="12" y1="8" x2="12" y2="12"/>
                                <line x1="12" y1="16" x2="12.01" y2="16"/>
                            </svg>
                            閱讀詳細介紹
                        </button>`;
                }

                timelineHtml += `
                    <div class="timeline-item">
                        <div class="item-time">${item.time}</div>
                        <div class="item-activity">${item.activity}</div>
                        ${detailsBtnHtml}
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
    const contentEl = dayDiv.querySelector('.day-content');
    const isActive = dayDiv.classList.contains('day-day-active');
    
    if (isActive) {
        // Start collapsing from the current height
        contentEl.style.maxHeight = contentEl.scrollHeight + 'px';
        contentEl.offsetHeight; // force reflow
        
        dayDiv.classList.remove('day-day-active');
        contentEl.style.maxHeight = '0px';
    } else {
        dayDiv.classList.add('day-day-active');
        contentEl.style.maxHeight = contentEl.scrollHeight + 'px';
        
        // Remove inline max-height after transition to allow dynamic resizing (e.g., orientation change)
        const onTransitionEnd = (e) => {
            if (e.propertyName === 'max-height') {
                if (dayDiv.classList.contains('day-day-active')) {
                    contentEl.style.maxHeight = 'none';
                }
                contentEl.removeEventListener('transitionend', onTransitionEnd);
            }
        };
        contentEl.addEventListener('transitionend', onTransitionEnd);
    }
}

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
