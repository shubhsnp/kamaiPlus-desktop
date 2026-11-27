'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useTranslation } from '@/lib/i18n';
import { 
  generateVerificationOtp, 
  verifyEnteredOtp, 
  buildWhatsAppOtpUrl,
  initiateAadhaarEkycOtp 
} from '@/lib/stay/services/verificationService';
import { 
  ShieldCheck, 
  MessageSquare, 
  KeyRound, 
  Camera, 
  CheckCircle2, 
  AlertCircle, 
  ExternalLink, 
  Check, 
  RefreshCw,
  Phone,
  FileCheck,
  UserCheck
} from 'lucide-react';

export interface VerificationResult {
  isVerified: boolean;
  method: 'mobile_otp' | 'aadhaar_otp' | 'id_photo' | 'manual';
  timestamp: string;
  idPhotoUrl?: string;
}

interface CustomerVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  guestName: string;
  guestPhone: string;
  lodgeName?: string;
  aadhaarNumber?: string;
  ekycApiKey?: string;
  ekycProvider?: 'surepass' | 'zoop' | 'sandbox' | 'custom' | 'none';
  onVerified: (result: VerificationResult) => void;
}

export const CustomerVerificationModal: React.FC<CustomerVerificationModalProps> = ({
  isOpen,
  onClose,
  guestName,
  guestPhone,
  lodgeName = 'Kamai Stay',
  aadhaarNumber,
  ekycApiKey,
  ekycProvider = 'none',
  onVerified,
}) => {
  const { language } = useTranslation();
  const isMarathi = language === 'mr';

  const [activeTab, setActiveTab] = useState<'mobile' | 'aadhaar_ekyc' | 'photo'>('mobile');
  
  // Mobile OTP state
  const [phone, setPhone] = useState(guestPhone || '');
  const [currentOtp, setCurrentOtp] = useState<string | null>(null);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpSuccess, setOtpSuccess] = useState(false);

  // Aadhaar e-KYC state
  const [aadhaarInput, setAadhaarInput] = useState(aadhaarNumber?.replace(/\D/g, '') || '');
  const [ekycClientId, setEkycClientId] = useState<string | null>(null);
  const [ekycOtp, setEkycOtp] = useState('');
  const [isEkycLoading, setIsEkycLoading] = useState(false);
  const [ekycError, setEkycError] = useState<string | null>(null);

  // ID Photo Snapshot state
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isCameraRunning, setIsCameraRunning] = useState(false);

  useEffect(() => {
    if (guestPhone) setPhone(guestPhone);
  }, [guestPhone]);

  // Generate & Send Mobile OTP
  const handleSendMobileOtp = () => {
    setOtpError(null);
    if (!phone || phone.replace(/\D/g, '').length < 10) {
      setOtpError(isMarathi ? 'कृपया वैध १०-अंकी मोबाईल क्रमांक प्रविष्ट करा.' : 'Please enter a valid 10-digit mobile number.');
      return;
    }

    const { otp } = generateVerificationOtp(phone);
    setCurrentOtp(otp);
    setOtpSent(true);
  };

  // Verify entered Mobile OTP
  const handleVerifyOtp = () => {
    setOtpError(null);
    const result = verifyEnteredOtp(phone, enteredOtp);
    if (result.success) {
      setOtpSuccess(true);
      setTimeout(() => {
        onVerified({
          isVerified: true,
          method: 'mobile_otp',
          timestamp: new Date().toISOString(),
        });
        onClose();
      }, 700);
    } else {
      setOtpError(result.error || (isMarathi ? 'अवैध OTP कोड. कृपया तपासा.' : 'Invalid OTP. Please check.'));
    }
  };

  // Start webcam for ID card photo
  const startIdCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        setIsCameraRunning(true);
      }
    } catch {
      setIsCameraRunning(false);
    }
  };

  const stopIdCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsCameraRunning(false);
  };

  const takePhotoSnapshot = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setCapturedPhoto(dataUrl);
      stopIdCamera();
    }
  };

  // Fast manual bypass
  const handleManualBypass = () => {
    onVerified({
      isVerified: true,
      method: 'manual',
      timestamp: new Date().toISOString(),
      idPhotoUrl: capturedPhoto || undefined,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        stopIdCamera();
        onClose();
      }}
      title={
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          <span className="font-black text-slate-900">
            {isMarathi ? 'ग्राहक पडताळणी व सत्यापन (Guest Verification)' : 'Customer Identity Verification'}
          </span>
        </div>
      }
      description={
        isMarathi
          ? 'पाहुण्यांची सत्यता तपासण्यासाठी OTP पडताळणी किंवा आयडी कार्ड फोटो जतन करा'
          : 'Verify guest authenticity via WhatsApp/SMS OTP or capture photo ID proof'
      }
      size="md"
    >
      <div className="space-y-4">
        {/* Verification Options Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => {
              stopIdCamera();
              setActiveTab('mobile');
            }}
            className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'mobile'
                ? 'bg-white text-emerald-700 shadow-xs font-black'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'मोबाईल / WhatsApp OTP' : 'Mobile / WhatsApp OTP'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopIdCamera();
              setActiveTab('aadhaar_ekyc');
            }}
            className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'aadhaar_ekyc'
                ? 'bg-white text-emerald-700 shadow-xs font-black'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'आधार e-KYC' : 'Aadhaar e-KYC'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('photo');
              startIdCamera();
            }}
            className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'photo'
                ? 'bg-white text-emerald-700 shadow-xs font-black'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'आयडी फोटो (Photo ID)' : 'ID Photo'}</span>
          </button>
        </div>

        {/* Tab 1: Mobile WhatsApp / SMS OTP */}
        {activeTab === 'mobile' && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3.5">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                {isMarathi ? 'पाहुण्यांचा मोबाईल क्रमांक' : 'Guest Mobile Number'}
              </label>
              <div className="flex gap-2">
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                  maxLength={10}
                  className="font-mono text-sm"
                  disabled={otpSent}
                />
                {!otpSent ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleSendMobileOtp}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0 min-h-[38px] px-3.5"
                  >
                    {isMarathi ? 'OTP पाठवा' : 'Send OTP'}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setOtpSent(false);
                      setEnteredOtp('');
                    }}
                    className="shrink-0 text-xs"
                  >
                    {isMarathi ? 'बदला' : 'Change'}
                  </Button>
                )}
              </div>
            </div>

            {/* OTP Sent Actions */}
            {otpSent && currentOtp && (
              <div className="space-y-3 pt-2 border-t border-slate-200 animate-in fade-in">
                {/* WhatsApp Dispatch Button */}
                <div className="flex items-center justify-between p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <div>
                    <p className="text-[11px] font-bold text-emerald-900">
                      {isMarathi ? 'WhatsApp वर OTP कोड पाठवा:' : 'Send OTP directly on WhatsApp:'}
                    </p>
                    <p className="text-xs text-emerald-700 font-mono mt-0.5">
                      पडताळणी कोड: <span className="font-black text-sm bg-white px-1.5 py-0.5 rounded border border-emerald-300">{currentOtp}</span>
                    </p>
                  </div>

                  <a
                    href={buildWhatsAppOtpUrl(phone, guestName, currentOtp, lodgeName)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </div>

                {/* Enter Received OTP */}
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    {isMarathi ? 'पाहुण्यांनी सांगितलेला ४-अंकी OTP टाका:' : 'Enter 4-digit code provided by guest:'}
                  </label>
                  <div className="flex gap-2">
                    <Input
                      autoFocus
                      value={enteredOtp}
                      onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder="1234"
                      maxLength={4}
                      className="font-mono text-center text-lg font-black tracking-widest"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      onClick={handleVerifyOtp}
                      disabled={enteredOtp.length < 4}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-black shrink-0 px-4 min-h-[42px]"
                    >
                      {otpSuccess ? <Check className="w-4 h-4" /> : isMarathi ? 'सत्यापित करा' : 'Verify'}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {otpError && (
              <div className="flex items-center gap-1.5 text-xs text-rose-600 font-bold p-2 bg-rose-50 border border-rose-200 rounded-lg">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{otpError}</span>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Aadhaar e-KYC (UIDAI) */}
        {activeTab === 'aadhaar_ekyc' && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-violet-600" />
              <span className="text-xs font-bold text-slate-800">
                {isMarathi ? 'अधिकृत आधार e-KYC (UIDAI OTP)' : 'Authorized Aadhaar e-KYC'}
              </span>
            </div>

            {ekycApiKey ? (
              <div className="space-y-3">
                <Input
                  label={isMarathi ? '१२-अंकी आधार क्रमांक' : '12-Digit Aadhaar Number'}
                  value={aadhaarInput}
                  onChange={(e) => setAadhaarInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="XXXX XXXX XXXX"
                  maxLength={12}
                  className="font-mono"
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  className="w-full bg-violet-600 hover:bg-violet-700 text-white font-bold"
                  onClick={async () => {
                    setIsEkycLoading(true);
                    setEkycError(null);
                    const res = await initiateAadhaarEkycOtp(aadhaarInput, ekycApiKey, ekycProvider as any);
                    setIsEkycLoading(false);
                    if (res.success && res.clientId) {
                      setEkycClientId(res.clientId);
                    } else {
                      setEkycError(res.message || 'e-KYC failed');
                    }
                  }}
                  disabled={isEkycLoading || aadhaarInput.length !== 12}
                >
                  {isEkycLoading ? <RefreshCw className="w-4 h-4 animate-spin mr-1" /> : null}
                  <span>{isMarathi ? 'आधार OTP पाठवा' : 'Request UIDAI Aadhaar OTP'}</span>
                </Button>
              </div>
            ) : (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-2">
                <p className="font-bold">
                  {isMarathi
                    ? 'आधार e-KYC API की सध्या सेट केलेली नाही.'
                    : 'Aadhaar e-KYC API key is not configured.'}
                </p>
                <p className="text-[11px] text-amber-700">
                  {isMarathi
                    ? 'मोबाईल OTP (WhatsApp) द्वारे त्वरित मोफत सत्यापन चालू आहे. थेट UIDAI e-KYC साठी सेटिंग्जमध्ये Surepass / Zoop API की जोडा.'
                    : 'WhatsApp / Mobile OTP is active by default. To enable direct UIDAI e-KYC, add your provider API key in Lodge Settings.'}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Photo ID Capture */}
        {activeTab === 'photo' && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            {!capturedPhoto ? (
              <div className="flex flex-col items-center">
                <div className="w-full aspect-video bg-black rounded-xl overflow-hidden relative border border-slate-300">
                  <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
                </div>
                <div className="flex items-center gap-2 mt-3">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={takePhotoSnapshot}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold min-h-[38px] px-4 flex items-center gap-1.5"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{isMarathi ? 'फोटो काढा' : 'Capture Photo'}</span>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="w-full aspect-video rounded-xl overflow-hidden border-2 border-emerald-500">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={capturedPhoto} alt="Captured ID" className="w-full h-full object-cover" />
                </div>
                <div className="flex items-center justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCapturedPhoto(null);
                      startIdCamera();
                    }}
                  >
                    {isMarathi ? 'पुन्हा फोटो घ्या' : 'Retake'}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      onVerified({
                        isVerified: true,
                        method: 'id_photo',
                        timestamp: new Date().toISOString(),
                        idPhotoUrl: capturedPhoto,
                      });
                      onClose();
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                  >
                    {isMarathi ? 'हा फोटो वापरा व सत्यापित करा' : 'Accept Photo & Verify'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Rush Hour Bypass / Manual Verify Button */}
        <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleManualBypass}
            className="text-xs text-slate-500 hover:text-slate-900 font-semibold cursor-pointer"
          >
            {isMarathi ? 'घाई असल्यास: नंतर सत्यापित करा (Skip)' : 'Rush hour: Skip for now'}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              stopIdCamera();
              onClose();
            }}
          >
            {isMarathi ? 'बंद करा' : 'Close'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
