import * as pako from 'pako';

/**
 * Aadhaar QR Parser Service
 *
 * Decodes and standardizes Indian Aadhaar QR codes scanned from:
 * 1. Physical Aadhaar cards & PVC cards (both older XML format and modern UIDAI Secure QR)
 * 2. e-Aadhaar PDF printouts
 * 3. mAadhaar digital displays
 *
 * Supports:
 * - UIDAI Secure QR Code (BigInteger decimal string / Base64 / Hex / byte stream -> zlib/deflate decompressed fields)
 * - XML-based QR codes (<PrintLetterBarcodeData ... />)
 * - JSON and key-value plain text formats
 *
 * Enforces UIDAI privacy guidelines by masking Aadhaar numbers (XXXX-XXXX-1234).
 */

export interface AadhaarParsedData {
  raw: string;
  format: 'secure_qr' | 'xml' | 'json' | 'text';
  name: string;
  aadhaarNumber?: string;       // Masked format: "XXXX-XXXX-1234"
  last4Digits?: string;         // "1234"
  gender?: 'male' | 'female' | 'other';
  dob?: string;                 // "YYYY-MM-DD" or "DD/MM/YYYY"
  yob?: string;                 // "1988"
  careOf?: string;              // "S/O Shankar Patil"
  address: string;              // Formatted complete address
  house?: string;
  street?: string;
  locality?: string;
  landmark?: string;
  city?: string;                // Village / Town / City
  district?: string;
  state?: string;
  pincode?: string;
  photoBase64?: string;         // Extracted JPEG photo if present
}

/**
 * Mask a 12-digit Aadhaar number into standard UIDAI format: "XXXX-XXXX-1234"
 */
export function maskAadhaar(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, '');
  if (digits.length >= 4) {
    const last4 = digits.slice(-4);
    return `XXXX-XXXX-${last4}`;
  }
  return rawDigits;
}

/**
 * Convert BigInt decimal string to Uint8Array bytes
 */
function bigIntStringToBytes(bigIntStr: string): Uint8Array | null {
  try {
    const clean = bigIntStr.trim();
    if (!/^\d+$/.test(clean)) return null;

    let hex = BigInt(clean).toString(16);
    if (hex.length % 2 !== 0) hex = '0' + hex;
    const len = hex.length / 2;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
    }
    return bytes;
  } catch {
    return null;
  }
}

/**
 * Convert Hex or Base64 or binary string to Uint8Array bytes
 */
function rawStringToBytes(str: string): Uint8Array | null {
  try {
    const clean = str.trim();
    // 1. Try Hex
    if (/^[0-9a-fA-F]{100,}$/.test(clean) && clean.length % 2 === 0) {
      const len = clean.length / 2;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = parseInt(clean.substring(i * 2, i * 2 + 2), 16);
      }
      return bytes;
    }
    // 2. Try Base64
    if (/^[A-Za-z0-9+/=]{100,}$/.test(clean)) {
      try {
        const binary = atob(clean);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
      } catch {}
    }
    // 3. Try raw binary char codes if string contains non-ASCII characters
    if (str.length > 100) {
      const bytes = new Uint8Array(str.length);
      for (let i = 0; i < str.length; i++) {
        bytes[i] = str.charCodeAt(i) & 0xff;
      }
      return bytes;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Decompress deflate/gzip/raw compressed bytes using pako
 */
function decompressDeflateBytes(bytes: Uint8Array): Uint8Array | null {
  try {
    // 1. Try standard inflate (auto-detects zlib and gzip headers)
    try {
      const decompressed = pako.inflate(bytes);
      if (decompressed && decompressed.length > 0) return decompressed;
    } catch {
      // ignore & try raw
    }

    // 2. Try raw inflate (no zlib/gzip headers)
    try {
      const decompressed = pako.inflateRaw(bytes);
      if (decompressed && decompressed.length > 0) return decompressed;
    } catch {
      // ignore
    }

    // 3. Try with small byte offsets (1 to 4 bytes header prefix)
    for (let offset = 1; offset <= 4; offset++) {
      if (bytes.length > offset) {
        try {
          const decompressed = pako.inflate(bytes.subarray(offset));
          if (decompressed && decompressed.length > 0) return decompressed;
        } catch {}
        try {
          const decompressed = pako.inflateRaw(bytes.subarray(offset));
          if (decompressed && decompressed.length > 0) return decompressed;
        } catch {}
      }
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Extract fields separated by byte 255 (0xFF) from decompressed UIDAI Secure QR
 */
function extractSecureQrFields(decompressed: Uint8Array): { fields: string[]; photoBytes?: Uint8Array } {
  const fields: string[] = [];
  let currentStart = 0;
  let photoStartIdx = -1;
  let maxTextFields = 16;

  for (let i = 0; i < decompressed.length; i++) {
    if (decompressed[i] === 255) {
      const slice = decompressed.subarray(currentStart, i);
      try {
        const text = new TextDecoder('utf-8', { fatal: false }).decode(slice);
        fields.push(text.trim());
      } catch {
        fields.push('');
      }
      currentStart = i + 1;

      // V2/V3/V4 Secure QR codes include a version header at index 0 (e.g. "V2", "V3", "V4"),
      // which shifts the 16 data fields by +1 (total 17 fields before the JPEG photo).
      if (fields.length === 1 && /^V\d+$/i.test(fields[0])) {
        maxTextFields = 17;
      }

      if (fields.length >= maxTextFields) {
        photoStartIdx = currentStart;
        break;
      }
    }
  }

  let photoBytes: Uint8Array | undefined;
  if (photoStartIdx > 0 && photoStartIdx < decompressed.length) {
    const rawPhoto = decompressed.subarray(photoStartIdx);
    // Check for JPEG magic number (0xFF, 0xD8) or JPEG2000 (0xFF, 0x4F)
    for (let j = 0; j < Math.min(rawPhoto.length - 1, 32); j++) {
      if (rawPhoto[j] === 0xff && rawPhoto[j + 1] === 0xd8) {
        photoBytes = rawPhoto.subarray(j);
        break;
      }
    }
  }

  return { fields, photoBytes };
}

/**
 * Check if a string looks like a human name (has letters, not purely digits or version tag)
 */
function looksLikeHumanName(val: string): boolean {
  const s = val.trim();
  if (!s || s.length < 2) return false;
  if (/^\d+$/.test(s)) return false; // pure numbers (e.g. reference ID)
  if (/^V\d+$/i.test(s)) return false; // version tag like V2, V3
  if (/^[MFT]$/i.test(s)) return false; // single-letter gender
  return /[a-zA-Z\u0900-\u097F]/.test(s); // contains Latin or Devanagari letters
}

/**
 * Parse modern UIDAI Secure QR Code (BigInt decimal, Base64, Hex, or byte stream)
 */
async function parseSecureAadhaarQr(rawInput: string): Promise<AadhaarParsedData | null> {
  try {
    const clean = rawInput.trim();

    let bytes: Uint8Array | null = null;

    // 1. Try BigInt decimal string (typical UIDAI numeric mode QR)
    if (/^\d{200,}$/.test(clean)) {
      bytes = bigIntStringToBytes(clean);
    }

    // 2. Fallback to raw/hex/base64 byte conversion if not pure numeric
    if (!bytes && clean.length > 100) {
      bytes = rawStringToBytes(clean);
    }

    if (!bytes || bytes.length === 0) return null;

    const decompressed = decompressDeflateBytes(bytes);
    if (!decompressed || decompressed.length === 0) return null;

    const { fields, photoBytes } = extractSecureQrFields(decompressed);
    if (fields.length < 5) return null;

    // Detect field offset:
    // V1/V0: [0]=bitIndicator, [1]=refId, [2]=name, [3]=dob, [4]=gender ...
    // V2/V3/V4: [0]="V2"/"V3", [1]=bitIndicator, [2]=refId, [3]=name, [4]=dob, [5]=gender ...
    let offset = 0;
    if (/^V\d+$/i.test(fields[0])) {
      offset = 1;
    } else if (!looksLikeHumanName(fields[2]) && looksLikeHumanName(fields[3])) {
      offset = 1;
    }

    // Fallback scan: if fields[2 + offset] still isn't a name, find first name-like field after refId
    let nameIdx = 2 + offset;
    if (!looksLikeHumanName(fields[nameIdx] || '')) {
      for (let idx = 1; idx < Math.min(fields.length, 6); idx++) {
        if (looksLikeHumanName(fields[idx])) {
          nameIdx = idx;
          offset = idx - 2;
          break;
        }
      }
    }

    const refId = fields[Math.max(0, nameIdx - 1)] || '';
    const last4 = /^\d{4,}/.test(refId) ? refId.slice(0, 4) : undefined;
    const name = fields[nameIdx] || '';
    const dob = fields[nameIdx + 1] || '';
    const genderCode = (fields[nameIdx + 2] || '').toUpperCase();
    const careOf = fields[nameIdx + 3] || '';
    const district = fields[nameIdx + 4] || '';
    const landmark = fields[nameIdx + 5] || '';
    const house = fields[nameIdx + 6] || '';
    const location = fields[nameIdx + 7] || '';
    const pincode = fields[nameIdx + 8] || '';
    const postOffice = fields[nameIdx + 9] || '';
    const state = fields[nameIdx + 10] || '';
    const street = fields[nameIdx + 11] || '';
    const subDistrict = fields[nameIdx + 12] || '';
    const vtc = fields[nameIdx + 13] || '';

    if (!name || !looksLikeHumanName(name)) return null;

    let gender: 'male' | 'female' | 'other' | undefined;
    if (genderCode.startsWith('M')) gender = 'male';
    else if (genderCode.startsWith('F')) gender = 'female';
    else if (genderCode) gender = 'other';

    const addressParts = [
      careOf,
      house,
      street,
      landmark,
      location,
      vtc,
      subDistrict,
      district,
      postOffice ? `PO: ${postOffice}` : '',
      state,
      pincode ? `PIN: ${pincode}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    let photoBase64: string | undefined;
    if (photoBytes && photoBytes.length > 50) {
      try {
        let binary = '';
        for (let i = 0; i < photoBytes.length; i++) {
          binary += String.fromCharCode(photoBytes[i]);
        }
        photoBase64 = `data:image/jpeg;base64,${btoa(binary)}`;
      } catch {
        // photo base64 optional
      }
    }

    return {
      raw: rawInput,
      format: 'secure_qr',
      name,
      aadhaarNumber: last4 ? `XXXX-XXXX-${last4}` : undefined,
      last4Digits: last4,
      gender,
      dob: dob || undefined,
      yob: dob ? dob.split(/[-/]/).pop() : undefined,
      careOf: careOf || undefined,
      address: addressParts || `${vtc || district || state}`,
      house: house || undefined,
      street: street || undefined,
      locality: location || undefined,
      landmark: landmark || undefined,
      city: vtc || district || undefined,
      district: district || undefined,
      state: state || undefined,
      pincode: pincode || undefined,
      photoBase64,
    };
  } catch (err) {
    console.warn('Secure QR parse error:', err);
    return null;
  }
}

/**
 * Parse XML attribute from `<PrintLetterBarcodeData ... />`
 */
function extractXmlAttr(xml: string, attrName: string): string {
  const regex = new RegExp(`${attrName}=["']([^"']*)["']`, 'i');
  const match = xml.match(regex);
  return match ? match[1].trim() : '';
}

/**
 * Parse older / mAadhaar standard XML format:
 * `<PrintLetterBarcodeData uid="123456789012" name="Ramesh Patil" gender="M" ... />`
 */
function parseXmlAadhaar(rawText: string): AadhaarParsedData | null {
  if (!rawText.includes('<PrintLetterBarcodeData') && !rawText.includes('PrintLetterBarcodeData')) {
    return null;
  }

  const name = extractXmlAttr(rawText, 'name');
  if (!name) return null;

  const rawUid = extractXmlAttr(rawText, 'uid');
  const genderCode = extractXmlAttr(rawText, 'gender').toUpperCase();
  const yob = extractXmlAttr(rawText, 'yob');
  const dob = extractXmlAttr(rawText, 'dob');
  const co = extractXmlAttr(rawText, 'co');
  const house = extractXmlAttr(rawText, 'house');
  const street = extractXmlAttr(rawText, 'street');
  const lm = extractXmlAttr(rawText, 'lm');
  const loc = extractXmlAttr(rawText, 'loc');
  const vtc = extractXmlAttr(rawText, 'vtc');
  const dist = extractXmlAttr(rawText, 'dist');
  const state = extractXmlAttr(rawText, 'state');
  const pc = extractXmlAttr(rawText, 'pc');

  let gender: 'male' | 'female' | 'other' | undefined;
  if (genderCode === 'M' || genderCode === 'MALE') gender = 'male';
  else if (genderCode === 'F' || genderCode === 'FEMALE') gender = 'female';
  else if (genderCode) gender = 'other';

  const addressParts = [co, house, street, lm, loc, vtc, dist, state, pc ? `PIN: ${pc}` : '']
    .filter(Boolean)
    .join(', ');

  const last4 = rawUid.replace(/\D/g, '').slice(-4);

  return {
    raw: rawText,
    format: 'xml',
    name,
    aadhaarNumber: rawUid ? maskAadhaar(rawUid) : undefined,
    last4Digits: last4 || undefined,
    gender,
    dob: dob || undefined,
    yob: yob || (dob ? dob.split(/[-/]/).pop() : undefined),
    careOf: co || undefined,
    address: addressParts || `${vtc || dist || state}`,
    house: house || undefined,
    street: street || undefined,
    locality: loc || undefined,
    landmark: lm || undefined,
    city: vtc || dist || undefined,
    district: dist || undefined,
    state: state || undefined,
    pincode: pc || undefined,
  };
}

/**
 * Parse JSON format fallback (from digital apps or API exports)
 */
function parseJsonAadhaar(rawText: string): AadhaarParsedData | null {
  try {
    const trimmed = rawText.trim();
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;

    const data = JSON.parse(trimmed);
    const name = data.name || data.Name || data.fullName || data.full_name;
    if (!name) return null;

    const rawUid = String(data.uid || data.aadhaar || data.aadhaarNumber || data.id_number || '');
    const genderRaw = String(data.gender || data.sex || '').toUpperCase();
    let gender: 'male' | 'female' | 'other' | undefined;
    if (genderRaw.startsWith('M')) gender = 'male';
    else if (genderRaw.startsWith('F')) gender = 'female';
    else if (genderRaw) gender = 'other';

    return {
      raw: rawText,
      format: 'json',
      name: String(name),
      aadhaarNumber: rawUid ? maskAadhaar(rawUid) : undefined,
      last4Digits: rawUid.replace(/\D/g, '').slice(-4) || undefined,
      gender,
      dob: data.dob || data.dateOfBirth,
      yob: data.yob || data.yearOfBirth,
      address: data.address || data.fullAddress || [data.city, data.state, data.pincode].filter(Boolean).join(', '),
      city: data.city || data.vtc || data.district,
      state: data.state,
      pincode: data.pincode || data.pc || data.pin,
    };
  } catch {
    return null;
  }
}

/**
 * Parse plain-text fallback (e.g. key-value pairs from 2D scanner)
 */
function parseTextAadhaar(rawText: string): AadhaarParsedData | null {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return null;

  const data: Record<string, string> = {};
  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0) {
      const key = line.slice(0, colonIdx).trim().toLowerCase();
      const val = line.slice(colonIdx + 1).trim();
      data[key] = val;
    }
  }

  const name = data['name'] || data['guest name'] || data['full name'];
  if (!name && lines.length < 2) return null;

  const resolvedName = name || lines[0];
  if (!looksLikeHumanName(resolvedName)) return null;
  const uid = data['aadhaar'] || data['uid'] || data['id'];
  const dob = data['dob'] || data['birth'];
  const address = data['address'] || lines.slice(1).join(', ');

  return {
    raw: rawText,
    format: 'text',
    name: resolvedName,
    aadhaarNumber: uid ? maskAadhaar(uid) : undefined,
    last4Digits: uid ? uid.replace(/\D/g, '').slice(-4) : undefined,
    dob,
    address: address || '',
    city: data['city'],
    state: data['state'],
    pincode: data['pin'] || data['pincode'],
  };
}

/**
 * Master parser: tries all Aadhaar QR formats (XML, Secure QR, JSON, Text) safely
 */
export async function parseAadhaarQrData(rawInput: string): Promise<AadhaarParsedData | null> {
  try {
    if (!rawInput || typeof rawInput !== 'string') return null;

    const trimmed = rawInput.trim();

    // 1. Try standard XML Aadhaar QR format (fastest & common for printouts/mAadhaar)
    const xmlResult = parseXmlAadhaar(trimmed);
    if (xmlResult) return xmlResult;

    // 2. Try JSON format
    const jsonResult = parseJsonAadhaar(trimmed);
    if (jsonResult) return jsonResult;

    // 3. Try UIDAI Modern Secure QR Code (BigInt Decimal string with pako decompress)
    const secureResult = await parseSecureAadhaarQr(trimmed);
    if (secureResult) return secureResult;

    // 4. Try plain text format
    const textResult = parseTextAadhaar(trimmed);
    if (textResult) return textResult;

    return null;
  } catch (err) {
    console.warn('parseAadhaarQrData error safely caught:', err);
    return null;
  }
}
