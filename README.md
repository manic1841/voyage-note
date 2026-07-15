# Voyage Note - 我們的專屬加密旅遊手冊

這是一個**靜態旅遊手冊網站**。為了保護旅遊隱私，網站採用瀏覽器原生 **Web Crypto API (AES-GCM)** 進行前端即時解密。未經授權的外部人員在 GitHub 上只能看到加密後的亂碼檔案，無法窺探行程隱私。

---

## 目錄結構

```
voyage-note/
├── index.html              # 入口門戶（密碼驗證與行程卡片看板）
├── viewer.html             # 行程詳情瀏覽頁（摺疊日程表）
├── .gitignore              # 防止將未加密的原始資料上傳至 GitHub
├── css/
│   └── style.css           # 現代化響應式樣式表（支援手機瀏覽、深色主題）
├── js/
│   ├── crypto.js           # 瀏覽器 Web Crypto API 解密核心
│   ├── app.js              # 入口頁面邏輯（快取驗證、渲染卡片）
│   └── viewer.js           # 詳情頁面邏輯（載入與解密特定行程）
├── trips/
│   ├── raw/                # 【極重要】存放未加密的原始 JSON 資料（Git 已忽略）
│   │   ├── index.json      # 原始行程列表
│   │   └── *.json          # 各別行程的原始日程資料
│   ├── index.json.enc      # 加密後的行程列表（可安全提交至 GitHub）
│   └── *.json.enc          # 加密後的行程資料（可安全提交至 GitHub）
└── tools/
    ├── decrypt.js          # 本地解密 CLI 工具（Node.js 執行，無外部依賴）
    └── encrypt.js          # 本地加密 CLI 工具（Node.js 執行，無外部依賴）
```

---

## 如何新增/更新旅遊手冊

當有新的旅遊計畫（例如 `hokkaido-2026`）要加入網站時，請遵循以下 4 個步驟：

### 步驟 1：建立新行程的原始 JSON 檔
在 `trips/raw/` 目錄下建立一個對應的 JSON 檔案（例如 `trips/raw/hokkaido-2026.json`），其結構如下：

```json
{
  "title": "2026 北海道夏日紫藍漫遊之旅",
  "dates": "2026/08/01 - 2026/08/08",
  "notes": "這裡寫行前須知或 checklist...",
  "itinerary": [
    {
      "day": "Day 1 (8/1)",
      "title": "行程標題",
      "items": [
        {
          "time": "13:00",
          "activity": "活動名稱或 HTML 格式描述文字",
          "details": {
            "title": "景點/活動詳細介紹標題",
            "images": [
              "https://images.unsplash.com/photo-1527061011665-3652c757a4d4?auto=format&fit=crop&w=800&q=80"
            ],
            "content": "詳細遊記、歷史背景、自駕避坑筆記或詳細介紹內文..."
          }
        }
      ]
    }
  ]
}
```
*提示：*
* 1. `activity` 與最外層的 `notes` 欄位皆支援直接寫入 HTML 標籤（如 `<br>`, `<strong>`, `<small>` 等）來美化排版。
* 2. `items` 中的項目可包含選填的 `details` 物件（注意是複數 `details`），其 `title` 與 `content` 欄位皆支援寫入 HTML 標籤（如 `<br>`, `<strong>` 等）來進行排版與設計（會於網頁中以「閱讀詳細介紹」按鈕及彈出視窗呈現）。

### 步驟 2：更新原始行程列表
編輯 `trips/raw/index.json`，將新行程的卡片資訊追加到陣列中：

```json
  {
    "id": "hokkaido-2026",
    "title": "2026 北海道夏日紫藍漫遊之旅",
    "dates": "2026/08/01 - 2026/08/08",
    "description": "卡片簡介文字...",
    "cover": "卡片封面圖片網址 (Unsplash 或其他外連圖片)"
  }
```
*注意：`id` 必須與步驟 1 建立的檔名完全一致。*

### 步驟 3：在本地執行加密工具
開啟終端機（Terminal）切換至專案目錄，執行以下 Node.js 指令進行加密：

```bash
# 語法：node tools/encrypt.js <你的密碼>
node tools/encrypt.js voyage
```
加密工具會讀取 `trips/raw/` 內的所有 JSON 檔，將它們轉換為加密的 `.json.enc` 檔案並輸出至 `trips/` 目錄中。

### 步驟 4：提交並 Push 到 GitHub
使用 Git 提交變更。由於 `.gitignore` 已經設定好，你的未加密原始檔（`trips/raw/`）會保留在你的電腦，而只有安全加密後的 `.enc` 檔案會被上傳：

```bash
git add .
git commit -m "feat: add hokkaido 2026 travel manual"
git push
```
GitHub Pages 部署完成後，家人即可使用你設定的密碼登入瀏覽新行程。

---

## 本地開發與調試

若要在本機預覽網站，請在專案目錄下啟動一個靜態網頁伺服器：

```bash
# 使用 npx 啟動輕量伺服器
npx -y http-server -p 8080
```
啟動後在瀏覽器打開 `http://localhost:8080` 即可測試。



---

## 如何還原/解密行程資料

如果你需要在另一台電腦上編輯已加密的行程，或者想要還原明文資料：

1. 確保已安裝 Node.js。
2. 執行以下 Node.js 指令進行解密：
   ```bash
   # 語法：node tools/decrypt.js <你的密碼>
   node tools/decrypt.js voyage
   ```
3. 解密後的明文 JSON 檔案會輸出至 `trips/raw/` 目錄中。

---

## ⚠️ 安全警告
1. **絕對不要**刪除 `.gitignore` 中的 `trips/raw/` 規則，否則你的明文行程將被公開。
2. **密碼不可丟失**：如果遺失了用來加密的密碼，上傳至 GitHub 的 `.enc` 加密檔將無法透過任何方式解密還原。請務必妥善保管密碼。
