document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    const passwordInput = document.getElementById('password');
    const loginError = document.getElementById('login-error');
    
    // Check if session password already exists
    const savedPassword = sessionStorage.getItem('voyage_password');
    if (savedPassword) {
        attemptLogin(savedPassword);
    }

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const password = passwordInput.value.trim();
        if (!password) return;
        
        loginError.style.display = 'none';
        await attemptLogin(password);
    });
});

async function attemptLogin(password) {
    showView('loading');
    
    try {
        // Fetch the encrypted index file with cache buster
        const response = await fetch('trips/index.json.enc?t=' + Date.now());
        if (!response.ok) {
            throw new Error('Could not fetch trip list.');
        }
        
        const encryptedData = await response.text();
        
        // Decrypt the data using our crypto library
        const decryptedJson = await decryptData(encryptedData.trim(), password);
        const trips = JSON.parse(decryptedJson);
        
        // Login success: Save password to session storage
        sessionStorage.setItem('voyage_password', password);
        
        // Render trip list
        renderTrips(trips);
        showView('dashboard');
    } catch (err) {
        console.error(err);
        sessionStorage.removeItem('voyage_password');
        showView('login');
        const errorEl = document.getElementById('login-error');
        errorEl.textContent = err.message.includes('decrypted') 
            ? '密碼錯誤，請重新輸入。' 
            : '無法讀取旅遊列表，請確認檔案是否存在。';
        errorEl.style.display = 'block';
    }
}

function renderTrips(trips) {
    const listContainer = document.getElementById('trip-list');
    listContainer.innerHTML = '';
    
    if (trips.length === 0) {
        listContainer.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 2rem;">目前沒有任何已發布的旅程。</div>`;
        return;
    }
    
    trips.forEach(trip => {
        const card = document.createElement('a');
        card.href = `viewer.html?trip=${encodeURIComponent(trip.id)}`;
        card.className = 'card trip-card';
        
        card.innerHTML = `
            <img class="trip-cover" src="${trip.cover || 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=600&q=80'}" alt="${trip.title}" onerror="this.src='https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=600&q=80'">
            <div class="trip-info">
                <div class="trip-dates">${trip.dates}</div>
                <h3 class="trip-title">${trip.title}</h3>
                <p class="trip-desc">${trip.description || ''}</p>
                <div style="margin-top: auto; display: flex; align-items: center; justify-content: flex-end; color: var(--accent-start); font-size: 0.9rem; font-weight: 600; gap: 0.25rem;">
                    進入手冊 <span>→</span>
                </div>
            </div>
        `;
        listContainer.appendChild(card);
    });
}

function showView(viewName) {
    document.getElementById('loading-view').style.display = viewName === 'loading' ? 'block' : 'none';
    document.getElementById('login-view').style.display = viewName === 'login' ? 'block' : 'none';
    document.getElementById('dashboard-view').style.display = viewName === 'dashboard' ? 'block' : 'none';
}

function logout() {
    sessionStorage.removeItem('voyage_password');
    document.getElementById('password').value = '';
    showView('login');
}
