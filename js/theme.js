const themeStorageKey = 'voyage_theme';
const systemTheme = window.matchMedia('(prefers-color-scheme: light)');
let themePreference = 'dark';
let themeStorageError = false;

try {
    const savedTheme = localStorage.getItem(themeStorageKey);
    if (['dark', 'light', 'system'].includes(savedTheme)) themePreference = savedTheme;
} catch (error) {
    console.error('無法讀取主題設定', error);
    themeStorageError = true;
}

function applyTheme() {
    document.documentElement.dataset.theme = themePreference === 'system'
        ? (systemTheme.matches ? 'light' : 'dark')
        : themePreference;
    document.documentElement.style.colorScheme = document.documentElement.dataset.theme;
}

applyTheme();
systemTheme.addEventListener('change', () => {
    if (themePreference === 'system') applyTheme();
});

document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('theme-toggle');
    const message = document.getElementById('theme-message');
    if (!button) return;
    const updateButton = () => {
        const isDark = document.documentElement.dataset.theme === 'dark';
        const label = isDark ? '切換至淺色模式' : '切換至深色模式';
        button.setAttribute('aria-label', label);
        button.title = label;
        button.innerHTML = isDark
            ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"></path></svg>'
            : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"></path></svg>';
    };
    updateButton();
    systemTheme.addEventListener('change', updateButton);
    if (themeStorageError) message.textContent = '無法讀取主題設定，本次使用預設主題。';
    button.addEventListener('click', () => {
        themePreference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme();
        updateButton();
        try {
            localStorage.setItem(themeStorageKey, themePreference);
            message.textContent = '';
        } catch (error) {
            console.error('無法儲存主題設定', error);
            message.textContent = '無法儲存主題設定，重新開啟頁面後可能還原。';
        }
    });
});
