/**
 * Guest Verification Service
 *
 * Provides:
 * 1. Fast Mobile OTP generation & verification (via WhatsApp & SMS)
 * 2. Aadhaar e-KYC API integration (Surepass / Zoop / Sandbox / Custom API)
 * 3. Guest verification persistence
 */

export interface OtpSession {
  phone: string;
  otp: string;
  expiresAt: number;     // timestamp in ms
  attempts: number;
}

// In-memory active verification sessions
const activeSessions = new Map<string, OtpSession>();

/**
 * Generate a 4-digit OTP for a given mobile number
 */
export function generateVerificationOtp(phone: string): { otp: string; expiresAt: number } {
  const cleanPhone = phone.replace(/\D/g, '');
  // 4-digit random OTP
  const otp = Math.floor(1000 + Math.random() * 9000).toString();
  const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes validity

  activeSessions.set(cleanPhone, {
    phone: cleanPhone,
    otp,
    expiresAt,
    attempts: 0,
  });

  return { otp, expiresAt };
}

/**
 * Verify the user entered OTP against active session
 */
export function verifyEnteredOtp(phone: string, enteredOtp: string): { success: boolean; error?: string } {
  const cleanPhone = phone.replace(/\D/g, '');
  const session = activeSessions.get(cleanPhone);

  if (!session) {
    return { success: false, error: 'No OTP requested for this number. Please click Send OTP.' };
  }

  if (Date.now() > session.expiresAt) {
    activeSessions.delete(cleanPhone);
    return { success: false, error: 'OTP has expired. Please request a new OTP.' };
  }

  session.attempts += 1;
  if (session.attempts > 5) {
    activeSessions.delete(cleanPhone);
    return { success: false, error: 'Too many incorrect attempts. Please request a new OTP.' };
  }

  if (session.otp === enteredOtp.trim()) {
    activeSessions.delete(cleanPhone);
    return { success: true };
  }

  return { success: false, error: 'Incorrect OTP. Please check and try again.' };
}

/**
 * Generate formatted WhatsApp message text containing the OTP
 */
export function buildWhatsAppOtpMessage(guestName: string, otp: string, lodgeName = 'Kamai Stay'): string {
  return [
    `नमस्कार ${guestName || 'पाहुणे'},`,
    ``,
    `*${lodgeName}* मध्ये चेक-इनसाठी तुमचा पडताळणी कोड (Verification OTP):`,
    `🔑 *${otp}*`,
    ``,
    `कृपया हा कोड स्वागत कक्षात (Reception) सांगा. हा कोड १० मिनिटांसाठी वैध आहे.`,
    `धन्यवाद!`,
  ].join('\n');
}

/**
 * Generate direct WhatsApp web / app link (wa.me) to send the OTP
 */
export function buildWhatsAppOtpUrl(phone: string, guestName: string, otp: string, lodgeName = 'Kamai Stay'): string {
  const cleanDigits = phone.replace(/\D/g, '');
  const formattedPhone = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
  const message = buildWhatsAppOtpMessage(guestName, otp, lodgeName);
  return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Aadhaar e-KYC API Integration
 * Supports Surepass, Zoop, and Sandbox.co.in
 */
export interface EkycInitiateResult {
  success: boolean;
  clientId?: string;
  message?: string;
}

export interface EkycVerifyResult {
  success: boolean;
  name?: string;
  gender?: 'male' | 'female' | 'other';
  dob?: string;
  address?: string;
  photoUrl?: string;
  message?: string;
}

/**
 * Send Aadhaar OTP through an authorized e-KYC provider
 */
export async function initiateAadhaarEkycOtp(
  aadhaarNumber: string,
  apiKey: string,
  provider: 'surepass' | 'zoop' | 'sandbox' | 'custom' = 'surepass'
): Promise<EkycInitiateResult> {
  const cleanAadhaar = aadhaarNumber.replace(/\D/g, '');

  if (cleanAadhaar.length !== 12) {
    return { success: false, message: 'Invalid Aadhaar number. Must be 12 digits.' };
  }

  if (!apiKey) {
    return {
      success: false,
      message: 'Aadhaar e-KYC API key not configured in Lodge Settings.',
    };
  }

  try {
    let endpoint = '';
    let headers: Record<string, string> = { 'Content-Type': 'application/json' };
    let body = {};

    if (provider === 'surepass') {
      endpoint = 'https://kyc-api.surepass.io/api/v1/aadhaar-v2/generate-otp';
      headers['Authorization'] = `Bearer ${apiKey}`;
      body = { id_number: cleanAadhaar };
    } else if (provider === 'zoop') {
      endpoint = 'https://api.zoop.one/in/identity/okyc/otp/request';
      headers['api-key'] = apiKey;
      body = { data: { customer_aadhaar_number: cleanAadhaar } };
    } else {
      // Sandbox.co.in
      endpoint = 'https://api.sandbox.co.in/kyc/aadhaar/okyc/otp';
      headers['x-api-key'] = apiKey;
      body = { aadhaar_number: cleanAadhaar };
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    const resData = await response.json();
    if (!response.ok) {
      return { success: false, message: resData.message || 'e-KYC provider error' };
    }

    const clientId = resData.data?.client_id || resData.request_id || resData.id || crypto.randomUUID();
    return { success: true, clientId, message: 'OTP sent to Aadhaar-linked mobile.' };
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Network error connecting to e-KYC provider.',
    };
  }
}
