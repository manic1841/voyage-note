/**
 * Cryptographic helpers using browser-native Web Crypto API.
 * Uses AES-GCM (256-bit) derived via SHA-256 hash of the password.
 */

// Convert a string to an ArrayBuffer
function stringToBuffer(str) {
    return new TextEncoder().encode(str);
}

// Convert an ArrayBuffer to a string
function bufferToString(buf) {
    return new TextDecoder().decode(buf);
}

// Convert an ArrayBuffer to a Base64 string
function bufferToBase64(buf) {
    const binString = Array.from(new Uint8Array(buf), (byte) => String.fromCharCode(byte)).join("");
    return btoa(binString);
}

// Convert a Base64 string to a Uint8Array
function base64ToBuffer(base64) {
    const binString = atob(base64);
    return Uint8Array.from(binString, (m) => m.charCodeAt(0));
}

// Derive a CryptoKey from a plaintext password
async function getEncryptionKey(password) {
    const pwUtf8 = stringToBuffer(password);
    const hash = await window.crypto.subtle.digest('SHA-256', pwUtf8);
    return window.crypto.subtle.importKey(
        'raw',
        hash,
        { name: 'AES-GCM' },
        false,
        ['encrypt', 'decrypt']
    );
}

/**
 * Encrypts a plaintext string with a password.
 * Returns a Base64-encoded string containing [IV (12 bytes) + Ciphertext].
 */
async function encryptData(text, password) {
    try {
        const key = await getEncryptionKey(password);
        const iv = window.crypto.getRandomValues(new Uint8Array(12));
        const encodedText = stringToBuffer(text);
        const ciphertext = await window.crypto.subtle.encrypt(
            { name: 'AES-GCM', iv: iv },
            key,
            encodedText
        );
        const combined = new Uint8Array(iv.length + ciphertext.byteLength);
        combined.set(iv, 0);
        combined.set(new Uint8Array(ciphertext), iv.length);
        return bufferToBase64(combined);
    } catch (e) {
        console.error('Encryption failed:', e);
        throw new Error('Encryption failed');
    }
}

/**
 * Decrypts a Base64-encoded string containing [IV (12 bytes) + Ciphertext] with a password.
 * Returns the plaintext string.
 */
async function decryptData(base64Data, password) {
    try {
        const key = await getEncryptionKey(password);
        const bytes = base64ToBuffer(base64Data);
        if (bytes.length < 13) {
            throw new Error('Invalid data payload');
        }
        const iv = bytes.slice(0, 12);
        const ciphertext = bytes.slice(12);
        const decrypted = await window.crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: iv },
            key,
            ciphertext
        );
        return bufferToString(decrypted);
    } catch (e) {
        console.error('Decryption failed:', e);
        throw new Error('Decryption failed. Incorrect password?');
    }
}
