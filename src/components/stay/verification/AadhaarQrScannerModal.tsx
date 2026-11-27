'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useTranslation } from '@/lib/i18n';
import { parseAadhaarQrData, type AadhaarParsedData } from '@/lib/stay/services/aadhaarQrService';
import { 
  Camera, 
  Upload, 
  Barcode, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Sparkles,
  User,
  MapPin,
  Calendar,
  SwitchCamera,
  Check
} from 'lucide-react';

interface AadhaarQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (data: AadhaarParsedData) => void;
}

interface CameraDevice {
  id: string;
  label: string;
}

export const AadhaarQrScannerModal: React.FC<AadhaarQrScannerModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { language } = useTranslation();
  const isMarathi = language === 'mr';

  const [activeTab, setActiveTab] = useState<'camera' | 'usb' | 'file'>('camera');
  const [parsedData, setParsedData] = useState<AadhaarParsedData | null>(null);
  const [rawScannedText, setRawScannedText] = useState<string | null>(null);
  const [manualNameInput, setManualNameInput] = useState('');
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [usbInputText, setUsbInputText] = useState('');
  const [isProcessingFile, setIsProcessingFile] = useState(false);

  // Available camera devices list
  const [cameraDevices, setCameraDevices] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');

  const html5QrCodeRef = useRef<any>(null);
  const isStartingRef = useRef<boolean>(false);
  const readerElementId = 'aadhaar-qr-reader-region';

  // Handle successful QR detection
  const handleDecodedText = useCallback(async (decodedText: string) => {
    setScannerError(null);
    setRawScannedText(decodedText);

    try {
      const result = await parseAadhaarQrData(decodedText);
      if (result && result.name) {
        setParsedData(result);
        // Play soft audio beep
        try {
          const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
          const osc = audioCtx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(800, audioCtx.currentTime);
          osc.connect(audioCtx.destination);
          osc.start();
          osc.stop(audioCtx.currentTime + 0.15);
        } catch {
          // audio context optional
        }
      } else {
        setScannerError(
          isMarathi 
            ? 'QR कोड वाचला, परंतु वैध आधार डेटा आढळला नाही. कृपया पुन्हा प्रयत्न करा.' 
            : 'QR scanned, but could not parse valid Aadhaar data. Please hold steady or try again.'
        );
      }
    } catch (err: unknown) {
      console.error('Decode error:', err);
      setScannerError(
        isMarathi 
          ? 'डेटा प्रक्रिया करताना त्रुटी आली. कृपया पुन्हा स्कॅन करा.' 
          : 'Error decoding QR data. Please try again.'
      );
    }
  }, [isMarathi]);

  // Stop camera scanner safely
  const stopCamera = useCallback(async () => {
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
        await html5QrCodeRef.current.clear();
      } catch {
        // ignore
      }
      html5QrCodeRef.current = null;
    }
    setIsCameraActive(false);
  }, []);

  // Start Camera scanner with robust device enumeration and fallbacks
  const startCamera = useCallback(async (preferredCameraId?: string) => {
    if (isStartingRef.current) return;
    isStartingRef.current = true;

    try {
      setScannerError(null);
      await stopCamera();

      // Dynamically import Html5Qrcode to avoid SSR issues
      const { Html5Qrcode } = await import('html5-qrcode');

      // 1. Enumerate available video input devices
      let devices: CameraDevice[] = [];
      try {
        const found = await Html5Qrcode.getCameras();
        if (found && found.length > 0) {
          devices = found.map((d: any) => ({
            id: d.id,
            label: d.label || `Camera ${d.id.slice(0, 5)}`,
          }));
          setCameraDevices(devices);
        }
      } catch (camErr) {
        console.warn('Could not list cameras:', camErr);
      }

      // 2. Select target camera
      let targetCameraConfig: any = null;

      if (preferredCameraId) {
        targetCameraConfig = preferredCameraId;
      } else if (selectedCameraId) {
        targetCameraConfig = selectedCameraId;
      } else if (devices.length > 0) {
        // Look for rear/environment camera first, otherwise first available
        const backCam = devices.find(d => 
          d.label.toLowerCase().includes('back') || 
          d.label.toLowerCase().includes('rear') || 
          d.label.toLowerCase().includes('environment')
        );
        targetCameraConfig = backCam ? backCam.id : devices[0].id;
        setSelectedCameraId(targetCameraConfig);
      } else {
        // Fallback to front camera or ideal environment (not exact!)
        targetCameraConfig = { facingMode: 'user' };
      }

      const qrCode = new Html5Qrcode(readerElementId, {
        experimentalFeatures: {
          useBarCodeDetectorIfSupported: true,
        },
        verbose: false,
      });
      html5QrCodeRef.current = qrCode;

      const qrBoxFunction = (viewfinderWidth: number, viewfinderHeight: number) => {
        const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
        const edge = Math.max(200, Math.floor(minEdge * 0.85));
        return { width: edge, height: edge };
      };

      const scanConfig = {
        fps: 15,
        qrbox: qrBoxFunction,
        aspectRatio: 1.0,
      };

      try {
        await qrCode.start(
          targetCameraConfig,
          scanConfig,
          (decodedText: string) => {
            handleDecodedText(decodedText);
          },
          () => {
            // scanning frame
          }
        );
        setIsCameraActive(true);
      } catch (startErr: unknown) {
        console.warn('First camera start failed, retrying with user facing fallback...', startErr);
        // Fallback: try user-facing or simple true
        try {
          await qrCode.start(
            { facingMode: 'user' },
            scanConfig,
            (decodedText: string) => {
              handleDecodedText(decodedText);
            },
            () => {}
          );
          setIsCameraActive(true);
        } catch (fallbackErr: unknown) {
          console.warn('User facing start failed, retrying with any camera...', fallbackErr);
          await qrCode.start(
            { video: true } as any,
            scanConfig,
            (decodedText: string) => {
              handleDecodedText(decodedText);
            },
            () => {}
          );
          setIsCameraActive(true);
        }
      }
    } catch (err: unknown) {
      console.error('Camera start final error:', err);
      setIsCameraActive(false);
      setScannerError(
        isMarathi
          ? 'कॅमेरा सुरू करता आला नाही. कृपया ब्राउझरमध्ये कॅमेरा परवानगी (Allow Camera) द्या किंवा स्कॅनर गन वापरा.'
          : 'Could not access camera. Please allow camera permissions in your browser or use USB scanner gun.'
      );
    } finally {
      isStartingRef.current = false;
    }
  }, [handleDecodedText, isMarathi, selectedCameraId, stopCamera]);

  // Handle camera device switch
  const handleCameraChange = async (cameraId: string) => {
    setSelectedCameraId(cameraId);
    await startCamera(cameraId);
  };

  // Control camera on tab switch and modal open/close
  useEffect(() => {
    if (isOpen && activeTab === 'camera' && !parsedData) {
      const timer = setTimeout(() => {
        startCamera();
      }, 300);
      return () => clearTimeout(timer);
    } else {
      stopCamera();
    }
  }, [isOpen, activeTab, parsedData, startCamera, stopCamera]);

  // Clean up camera on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Handle USB Barcode gun input
  const handleUsbSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usbInputText.trim()) return;
    await handleDecodedText(usbInputText);
  };

  // Handle file upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingFile(true);
    setScannerError(null);
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const tempScanner = new Html5Qrcode('aadhaar-temp-file-scanner');
      const decodedText = await tempScanner.scanFile(file, true);
      await handleDecodedText(decodedText);
      await tempScanner.clear();
    } catch (err: unknown) {
      setScannerError(
        isMarathi
          ? 'या फोटोमधून QR कोड वाचता आला नाही. कृपया स्पष्ट व सरळ फोटो निवडा.'
          : 'Could not detect QR code in this image. Please select a clearer, well-lit photo.'
      );
    } finally {
      setIsProcessingFile(false);
    }
  };

  // Confirm extracted data
  const handleApplyData = () => {
    if (parsedData) {
      stopCamera();
      onSuccess(parsedData);
      onClose();
    }
  };

  // Manual fallback if QR was scanned but couldn't auto-resolve name
  const handleApplyManualName = () => {
    if (!manualNameInput.trim()) return;
    const fallbackData: AadhaarParsedData = {
      raw: rawScannedText || manualNameInput,
      format: 'text',
      name: manualNameInput.trim(),
      aadhaarNumber: 'XXXX-XXXX-XXXX',
      address: '',
    };
    stopCamera();
    onSuccess(fallbackData);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        stopCamera();
        onClose();
      }}
      title={
        <div className="flex items-center gap-2">
          <Camera className="w-5 h-5 text-emerald-600" />
          <span className="font-black text-slate-900">
            {isMarathi ? 'आधार QR कोड स्कॅनर (Aadhaar Scanner)' : 'Aadhaar QR Code Scanner'}
          </span>
        </div>
      }
      description={
        isMarathi
          ? 'आधार कार्डवरील QR कोड स्कॅन करून नाव, पत्ता आणि तपशील झटपट मिळवा'
          : 'Scan guest Aadhaar QR code to automatically fetch name, address and identity details'
      }
      size="lg"
    >
      <div className="space-y-4">
        {/* Navigation Tabs */}
        {!parsedData && (
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('camera')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'camera'
                  ? 'bg-white text-emerald-700 shadow-xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-4 h-4" />
              <span>{isMarathi ? 'वेबकॅम / कॅमेरा' : 'Webcam / Camera'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('usb')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'usb'
                  ? 'bg-white text-emerald-700 shadow-xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Barcode className="w-4 h-4" />
              <span>{isMarathi ? 'स्कॅनर गन (USB Gun)' : 'USB Scanner Gun'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('file')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'file'
                  ? 'bg-white text-emerald-700 shadow-xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>{isMarathi ? 'फोटो अपलोड' : 'Upload Image'}</span>
            </button>
          </div>
        )}

        {/* Tab 1: Webcam Scanner */}
        {!parsedData && activeTab === 'camera' && (
          <div className="flex flex-col items-center">
            {/* Camera Selector Dropdown if multiple cameras exist */}
            {cameraDevices.length > 1 && (
              <div className="w-full max-w-sm mb-2 flex items-center gap-2">
                <SwitchCamera className="w-4 h-4 text-emerald-600 shrink-0" />
                <select
                  value={selectedCameraId}
                  onChange={(e) => handleCameraChange(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-medium text-slate-800 focus:outline-none"
                >
                  {cameraDevices.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="relative w-full max-w-sm aspect-square bg-slate-950 rounded-2xl overflow-hidden border-2 border-emerald-500 shadow-inner flex items-center justify-center">
              <div id={readerElementId} className="w-full h-full" />
              {!isCameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/80 text-white p-4 text-center">
                  <RefreshCw className="w-8 h-8 animate-spin text-emerald-400 mb-2" />
                  <p className="text-xs font-medium">
                    {isMarathi ? 'कॅमेरा सुरू होत आहे...' : 'Starting camera feed...'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {isMarathi ? 'कृपया ब्राउझरमध्ये कॅमेरा परवानगी मंजूर करा' : 'Please allow camera access if prompted'}
                  </p>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-500 mt-2 text-center font-medium">
              {isMarathi
                ? 'आधार कार्डवरील QR कोड कॅमेऱ्यासमोर सरळ धरा. स्कॅन होताच हिरवा दिवा लागेल.'
                : 'Hold Aadhaar QR code steady and well-lit in front of the camera.'}
            </p>
          </div>
        )}

        {/* Tab 2: USB Scanner Gun */}
        {!parsedData && activeTab === 'usb' && (
          <form onSubmit={handleUsbSubmit} className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Barcode className="w-4 h-4 text-emerald-600" />
              <span>{isMarathi ? 'हँडहेल्ड स्कॅनर गन इनपुट' : 'Point USB Scanner gun & scan Aadhaar'}</span>
            </div>
            <Input
              autoFocus
              value={usbInputText}
              onChange={(e) => setUsbInputText(e.target.value)}
              placeholder={isMarathi ? 'स्कॅनर गनने येथे स्कॅन करा किंवा कोड पेस्ट करा...' : 'Scan with USB gun or paste scanned text here...'}
              className="font-mono text-xs"
            />
            <Button type="submit" variant="primary" size="sm" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold min-h-[38px]">
              {isMarathi ? 'डेटा तपासा (Decode)' : 'Decode Scanned Data'}
            </Button>
          </form>
        )}

        {/* Tab 3: Upload Image */}
        {!parsedData && activeTab === 'file' && (
          <div className="p-6 border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl flex flex-col items-center justify-center text-center bg-slate-50">
            <Upload className="w-8 h-8 text-slate-400 mb-2" />
            <label className="cursor-pointer">
              <span className="text-xs font-bold text-emerald-700 hover:underline">
                {isMarathi ? 'येथे आधार कार्डचा फोटो निवडा' : 'Click to select Aadhaar photo / screenshot'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                disabled={isProcessingFile}
                className="hidden"
              />
            </label>
            <p className="text-[11px] text-slate-400 mt-1">PNG, JPG, JPEG (Max 10MB)</p>
            {isProcessingFile && (
              <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-600 font-bold">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{isMarathi ? 'QR शोधत आहे...' : 'Detecting QR in image...'}</span>
              </div>
            )}
            <div id="aadhaar-temp-file-scanner" className="hidden" />
          </div>
        )}

        {/* Error Alert */}
        {scannerError && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>{scannerError}</span>
            </div>

            {/* Quick manual fallback if text was captured */}
            {rawScannedText && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  {isMarathi ? 'किंवा पाहुण्याचे नाव स्वतः टाईप करा:' : 'Or enter guest name manually:'}
                </p>
                <div className="flex gap-2">
                  <Input
                    value={manualNameInput}
                    onChange={(e) => setManualNameInput(e.target.value)}
                    placeholder="Guest Full Name"
                    className="text-xs"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleApplyManualName}
                    disabled={!manualNameInput.trim()}
                    className="bg-emerald-600 text-white font-bold shrink-0"
                  >
                    {isMarathi ? 'वापरा' : 'Apply'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Parsed Result Success Card */}
        {parsedData && (
          <div className="p-4 bg-emerald-50/70 border-2 border-emerald-300 rounded-2xl space-y-3 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-2 border-b border-emerald-200">
              <div className="flex items-center gap-1.5 text-emerald-800 font-black text-xs uppercase tracking-wider">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{isMarathi ? 'आधार तपशील यशस्वीरीत्या प्राप्त!' : 'Aadhaar Verified & Extracted!'}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setParsedData(null);
                  setRawScannedText(null);
                  if (activeTab === 'camera') startCamera();
                }}
                className="text-[11px] h-7 px-2 text-slate-600"
              >
                {isMarathi ? 'पुन्हा स्कॅन करा' : 'Scan Again'}
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="flex items-start gap-2">
                <User className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold">{isMarathi ? 'पाहुण्यांचे नाव' : 'Guest Name'}</p>
                  <p className="font-black text-slate-900 text-sm">{parsedData.name}</p>
                </div>
              </div>

              {parsedData.aadhaarNumber && (
                <div className="flex items-start gap-2">
                  <Barcode className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] text-slate-500 font-semibold">{isMarathi ? 'आधार क्रमांक (संरक्षित)' : 'Aadhaar (Masked)'}</p>
                    <p className="font-mono font-black text-slate-900">{parsedData.aadhaarNumber}</p>
                  </div>
                </div>
              )}

              {(parsedData.dob || parsedData.yob || parsedData.gender) && (
                <div className="flex items-start gap-2">
                  <Calendar className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] text-slate-500 font-semibold">{isMarathi ? 'लिंग / जन्म' : 'Gender / Year'}</p>
                    <p className="font-bold text-slate-800 capitalize">
                      {parsedData.gender || '—'} {parsedData.dob ? `(${parsedData.dob})` : parsedData.yob ? `(${parsedData.yob})` : ''}
                    </p>
                  </div>
                </div>
              )}

              {parsedData.address && (
                <div className="flex items-start gap-2 sm:col-span-2">
                  <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] text-slate-500 font-semibold">{isMarathi ? 'पत्ता' : 'Full Address'}</p>
                    <p className="font-medium text-slate-800 leading-snug">{parsedData.address}</p>
                  </div>
                </div>
              )}

              {parsedData.photoBase64 && (
                <div className="sm:col-span-2 flex items-center gap-3 p-2 bg-white rounded-xl border border-emerald-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={parsedData.photoBase64} alt="Aadhaar Photo" className="w-12 h-14 object-cover rounded-lg border border-slate-200" />
                  <div>
                    <p className="text-[11px] font-bold text-emerald-900">{isMarathi ? 'आधार अधिकृत फोटो प्राप्त झाला' : 'Official Aadhaar Photo Extracted'}</p>
                    <p className="text-[10px] text-slate-500">{isMarathi ? 'पाहुण्याच्या प्रोफाईलमध्ये आपोआप जोडला जाईल' : 'Will be attached to guest profile'}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-emerald-200">
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
              >
                {isMarathi ? 'रद्द करा' : 'Cancel'}
              </Button>

              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={handleApplyData}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-black min-h-[40px] px-5 flex items-center gap-1.5 shadow-sm"
              >
                <Sparkles className="w-4 h-4" />
                <span>{isMarathi ? 'ही माहिती फॉर्ममध्ये भरा' : 'Use This Information'}</span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
