/**
 * CLI Tool to decrypt travel data JSON files encrypted by encrypt.js.
 * Reads .json.enc files from trips/ and outputs raw .json files to trips/raw/.
 * 
 * Usage:
 *   node tools/decrypt.js <password>
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Get password from args or environment
const password = process.argv[2] || process.env.VOYAGE_PASSWORD;

if (!password) {
    console.error('Error: Password is required.');
    console.error('Usage: node tools/decrypt.js <password>');
    console.error('Or set VOYAGE_PASSWORD environment variable.');
    process.exit(1);
}

const ENC_DIR = path.join(__dirname, '..', 'trips');
const RAW_DIR = path.join(__dirname, '..', 'trips', 'raw');

// Ensure output directory exists
if (!fs.existsSync(RAW_DIR)) {
    fs.mkdirSync(RAW_DIR, { recursive: true });
}

// AES-GCM Decrypter (compatible with encrypt.js output)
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
console.log('Starting decryption process...');
try {
    const files = fs.readdirSync(ENC_DIR).filter(f => f.endsWith('.json.enc'));
    
    if (files.length === 0) {
        console.log(`No encrypted files (.json.enc) found in ${ENC_DIR}.`);
        process.exit(0);
    }

    files.forEach(file => {
        const encPath = path.join(ENC_DIR, file);
        const outFileName = file.slice(0, -4); // Remove .enc extension
        const rawPath = path.join(RAW_DIR, outFileName);
        
        const content = fs.readFileSync(encPath, 'utf8').trim();
        
        try {
            const decryptedText = decrypt(content, password);
            
            // Basic validation check (try to parse as JSON)
            JSON.parse(decryptedText);
            
            fs.writeFileSync(rawPath, decryptedText, 'utf8');
            console.log(`Successfully decrypted: ${file} -> raw/${outFileName}`);
        } catch (fileErr) {
            console.error(`Error decrypting file ${file}:`, fileErr.message);
            console.error('This may be due to an incorrect password or a corrupted file.');
            process.exit(1);
        }
    });
    
    console.log('\nDecryption complete! Decrypted files are saved in trips/raw/');
} catch (err) {
    console.error('Error during decryption:', err.message);
    process.exit(1);
}
