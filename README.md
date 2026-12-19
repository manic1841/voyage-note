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
│   └── style.css           # 響應式樣式表（支援手機瀏覽、深色及淺色主題）
├── js/
│   ├── crypto.js           # 瀏覽器 Web Crypto API 解密核心
│   ├── itinerary-time.js   # 行程日期與時間狀態判定
│   ├── theme.js            # 明暗主題與系統外觀設定
│   ├── app.js              # 入口頁面邏輯（快取驗證、渲染卡片）
│   └── viewer.js           # 詳情頁面邏輯（載入與解密特定行程）
├── trips/
│   ├── raw/                # 【極重要】存放未加密的原始 JSON 資料（Git 已忽略）
│   │   ├── index.json      # 原始行程列表
│   │   └── *.json          # 各別行程的原始日程資料
│   ├── index.json.enc      # 加密後的行程列表（可安全提交至 GitHub）
│   └── *.json.enc          # 加密後的行程資料（可安全提交至 GitHub）
├── tests/
│   └── time-status.html    # 行程時間狀態測試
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

### 新版選填欄位（Planning / On-trip 模式）

現有舊格式 JSON 完全相容；以下欄位可漸進加入，加入後頁面會自動啟用新視圖：

```jsonc
{
  "summary": "一句話總覽",
  "overview": {
    "emergency": [{ "label": "旅遊保險", "value": "保單號碼 / 24h 電話" }]
  },
  "prep": {
    "checklist": [
      { "id": "passport", "category": "證件", "text": "護照效期 6 個月以上", "done": false, "deadline": "出發前 1 個月" }
    ],
    "pending": [
      { "text": "預訂租車", "status": "unbooked", "relatedDay": "Day 1", "note": "尚未預訂" }
    ],
    "flights": [
      { "date": "8/1", "flightNo": "TR892", "route": "TPE T1 13:00 → 新千歲 17:55", "note": "接駁資訊" }
    ],
    "rentals": [
      {
        "company": "Budget",
        "pickup": { "date": "8/1", "time": "19:00", "location": "新千歲機場店", "phone": "050-1721-8873" },
        "dropoff": { "date": "8/5", "time": "19:00", "location": "すすきの南10条店", "phone": "011-522-8605" },
        "car": "Toyota Noah 同級",
        "cost": "¥71,000",
        "notes": "還車前加滿油",
        "warn": "現場付款"
      }
    ],
    "stays": [
      {
        "name": "Stay's OTARU",
        "checkin": "2026-08-01", "checkout": "2026-08-04", "nights": 3,
        "address": "小樽市…", "phone": "…", "mapUrl": "https://…",
        "parking": "免費停車位", "notes": "住宿稅 ¥200/人/晚"
      }
    ]
  },
  "itinerary": [
    {
      "day": "Day 2 (8/2)",
      "date": "2026-08-02",
      "title": "當日標題",
      "takeaway": "一句話簡述當天行程與交通",
      "transport": ["🚙 自駕約 1h ⇄ 余市", "🚶 午後市區徒步"],
      "alert": "22:00 前回旅館",
      "notes": "展開後的補充說明",
      "items": [
        {
          "time": "10:15 - 11:30",
          "type": "sight",          // transport | food | sight | stay | activity | free
          "title": "余市威士忌蒸餾所",
          "summary": "建議停留 1.5 小時",
          "phone": "0135-23-3131",
          "mapUrl": "https://maps.app.goo.gl/…",
          "details": { "title": "…", "images": [], "content": "…" }
        }
      ]
    }
  ],
  "reference": {
    "notes": "原有的行前須知（也可繼續留在根層 notes）",
    "backups": [{ "trigger": "排隊超過 1 小時", "action": "改去備案餐廳" }]
  }
}
```

* `items[].title` 與 `summary` 為新格式；若尚未遷移，頁面會自動把原本 `activity` 的第一行當標題、其餘當摘要，並依 emoji / 關鍵字推斷類型。
* 若行程期間包含今天，進入頁面會自動切到「旅程中」模式並定位到今天；否則預設顯示「行前準備」。行前每日總覽預設收合，可個別或全部展開。
* 行前清單的勾選狀態會存在瀏覽器 `localStorage`，不上傳伺服器。
* 旅程中依裝置目前的當地日期與時間，自動以顏色及文字顯示行程狀態，不代表實際完成情況。時間區間顯示「未開始」、「進行中」或「已結束」；只有開始時間的項目會顯示「未開始」或「已開始」，不推測結束時間。
* 日期選擇按鈕標示「已過」、「今天」、「未來」或「日期未定」，依裝置當地日期自動更新；已選擇的日期不會因此自動切換。
* 時間需使用 `13:00` 或 `13:00 - 17:55` 等 24 小時格式。明確跨日可寫成 `20:40 - 12:50 (+1)`；日期缺失、時間不明或未標明跨日的反向區間顯示「狀態未判定」。跨時區行程的時間請依裝置所在時區自行確認。
* 右上角圖示可切換深色與淺色；設定保存在同一瀏覽器的 `localStorage`，預設為深色。
* 行程項目的 `mapUrl` 與 `phone` 有設定時，時間軸會提供地圖和撥號捷徑；舊格式內容中的連結仍保留在行程裡。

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
時間狀態的測試可在瀏覽器開啟 `http://localhost:8080/tests/time-status.html` 執行。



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
