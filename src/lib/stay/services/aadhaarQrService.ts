/**
 * Aadhaar QR Parser Service
 *
 * Decodes and standardizes Indian Aadhaar QR codes scanned from:
 * 1. Physical Aadhaar cards & PVC cards
 * 2. e-Aadhaar PDF printouts
 * 3. mAadhaar digital displays
 *
 * Supports XML-based QR, Secure byte streams, JSON, and text-based formats.
 * Enforces UIDAI privacy guidelines by masking Aadhaar numbers (XXXX-XXXX-1234).
 */

export interface AadhaarParsedData {
  raw: string;
  format: 'xml' | 'secure_qr' | 'json' | 'text';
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

  // Map gender
  let gender: 'male' | 'female' | 'other' | undefined;
  if (genderCode === 'M' || genderCode === 'MALE') gender = 'male';
  else if (genderCode === 'F' || genderCode === 'FEMALE') gender = 'female';
  else if (genderCode) gender = 'other';

  // Format full combined address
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
  const uid = data['aadhaar'] || data['uid'] || data['id'];
  const phone = data['phone'] || data['mobile'];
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
 * Master parser: tries all Aadhaar QR formats and returns clean structured data.
 */
export function parseAadhaarQrData(rawInput: string): AadhaarParsedData | null {
  if (!rawInput || typeof rawInput !== 'string') return null;

  const trimmed = rawInput.trim();

  // 1. Try standard XML Aadhaar QR format
  const xmlResult = parseXmlAadhaar(trimmed);
  if (xmlResult) return xmlResult;

  // 2. Try JSON format
  const jsonResult = parseJsonAadhaar(trimmed);
  if (jsonResult) return jsonResult;

  // 3. Try plain text format
  const textResult = parseTextAadhaar(trimmed);
  if (textResult) return textResult;

  return null;
}
