/**
 * CLI Tool to encrypt raw travel data JSON files using Node.js crypto module.
 * Outputs .json.enc files compatible with browser Web Crypto API (AES-GCM).
 * 
 * Usage:
 *   node tools/encrypt.js <password>
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Get password from args or environment
const password = process.argv[2] || process.env.VOYAGE_PASSWORD;

if (!password) {
    console.error('Error: Password is required.');
    console.error('Usage: node tools/encrypt.js <password>');
    console.error('Or set VOYAGE_PASSWORD environment variable.');
    process.exit(1);
}

const RAW_DIR = path.join(__dirname, '..', 'trips', 'raw');
const OUT_DIR = path.join(__dirname, '..', 'trips');

// Ensure directories exist
if (!fs.existsSync(RAW_DIR)) {
    fs.mkdirSync(RAW_DIR, { recursive: true });
}

// AES-GCM Encrypter (compatible with Web Crypto API)
function encrypt(plaintext, pwd) {
    const key = crypto.createHash('sha256').update(pwd).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    
    const encrypted = Buffer.concat([
        cipher.update(plaintext, 'utf8'),
        cipher.final()
    ]);
    const authTag = cipher.getAuthTag();
    
    // Combine IV (12B) + Encrypted Payload + Auth Tag (16B)
    const combined = Buffer.concat([iv, encrypted, authTag]);
    return combined.toString('base64');
}

// AES-GCM Decrypter (for validation check)
function decrypt(ciphertextBase64, pwd) {
    const key = crypto.createHash('sha256').update(pwd).digest();
    const buf = Buffer.from(ciphertextBase64, 'base64');
    
    if (buf.length < 28) {
        throw new Error('Invalid ciphertext payload');
    }
    
    const iv = buf.subarray(0, 12);
    const encrypted = buf.subarray(12, buf.length - 16);
    const authTag = buf.subarray(buf.length - 16);
    
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    
    const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final()
    ]);
    return decrypted.toString('utf8');
}

// Process files
console.log('Starting encryption process...');
try {
    const files = fs.readdirSync(RAW_DIR).filter(f => f.endsWith('.json'));
    
    if (files.length === 0) {
        console.log(`No JSON files found in ${RAW_DIR}. Creating template files...`);
        
        // Write raw index template
        const indexTemplate = [
            {
                id: "japan-2026",
                title: "2026 東京春櫻漫步之旅",
                dates: "2026/04/01 - 2026/04/07",
                description: "與家人的櫻花季東京自由行，包含千鳥之淵、新宿御苑賞櫻與新宿美食探索。",
                cover: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=600&q=80"
            }
        ];
        
        // Write raw trip template
        const tripTemplate = {
            title: "2026 東京春櫻漫步之旅",
            dates: "2026/04/01 - 2026/04/07",
            notes: "注意事項：\n1. 日本櫻花季人潮擁擠，建議提早半小時出門。\n2. 隨身攜帶垃圾袋，日本街頭垃圾桶較少。\n3. Suica/Pasmo 卡儲值足夠金額。",
            itinerary: [
                {
                    day: "Day 1 (4/1)",
                    title: "抵達與夜櫻",
                    items: [
                        { time: "12:45", activity: "抵達東京成田機場 (NRT)" },
                        { time: "14:30", activity: "搭乘 Skyliner 前往上野，入住飯店" },
                        { time: "18:00", activity: "【上野恩賜公園】漫步欣賞夜櫻，晚餐吃拉麵" }
                    ]
                },
                {
                    day: "Day 2 (4/2)",
                    title: "櫻花百選經典路線",
                    items: [
                        { time: "09:00", activity: "【新宿御苑】野餐賞櫻（建議先去超商買點心）" },
                        { time: "14:00", activity: "【明治神宮】與【表參道】散步" },
                        { time: "18:30", activity: "【千鳥之淵】划船賞夜櫻（櫻花季重點行程！）" }
                    ]
                }
            ]
        };

        fs.writeFileSync(path.join(RAW_DIR, 'index.json'), JSON.stringify(indexTemplate, null, 2), 'utf8');
        fs.writeFileSync(path.join(RAW_DIR, 'japan-2026.json'), JSON.stringify(tripTemplate, null, 2), 'utf8');
        console.log('Templates created successfully in trips/raw/');
        
        // Re-read files
        files.push('index.json', 'japan-2026.json');
    }

    files.forEach(file => {
        const rawPath = path.join(RAW_DIR, file);
        const outPath = path.join(OUT_DIR, file + '.enc');
        
        const content = fs.readFileSync(rawPath, 'utf8');
        
        // Encrypt
        const encryptedBase64 = encrypt(content, password);
        
        // Self-validation check
        const decrypted = decrypt(encryptedBase64, password);
        if (decrypted !== content) {
            throw new Error(`Self-validation failed for ${file}: decrypted content does not match raw`);
        }
        
        fs.writeFileSync(outPath, encryptedBase64, 'utf8');
        console.log(`Successfully encrypted: ${file} -> ${file}.enc`);
    });
    
    console.log('\nEncryption complete! All encrypted files are saved in /trips/');
} catch (err) {
    console.error('Error during encryption:', err.message);
    process.exit(1);
}
