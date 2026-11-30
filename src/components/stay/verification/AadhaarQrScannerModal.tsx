'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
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
  Aperture,
  Check,
  HelpCircle,
  FileText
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

/**
 * Scan raw RGBA image data with jsQR, including contrast/binarization enhancement passes
 */
function scanImageDataWithJsQR(imageData: ImageData): string | null {
  const { width, height, data } = imageData;

  // Pass 1: Standard scan with inversion attempts (handles dark-on-light & light-on-dark)
  const result1 = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
  if (result1 && result1.data) {
    return result1.data;
  }

  // Pass 2: High contrast binarization pass (vital for dense Aadhaar QR codes under uneven lodge lighting)
  const enhancedData = new Uint8ClampedArray(data.length);
  // Compute average luminance
  let totalLum = 0;
  for (let i = 0; i < data.length; i += 4) {
    totalLum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  const avgLum = totalLum / (width * height);
  const threshold = Math.min(Math.max(avgLum, 90), 160);

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const val = lum < threshold ? 0 : 255;
    enhancedData[i] = val;
    enhancedData[i + 1] = val;
    enhancedData[i + 2] = val;
    enhancedData[i + 3] = 255;
  }

  const result2 = jsQR(enhancedData, width, height, { inversionAttempts: 'attemptBoth' });
  if (result2 && result2.data) {
    return result2.data;
  }

  return null;
}

export const AadhaarQrScannerModal: React.FC<AadhaarQrScannerModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { language } = useTranslation();
  const isMarathi = language === 'mr';

  const [activeTab, setActiveTab] = useState<'camera' | 'usb' | 'file' | 'manual'>('camera');
  const [parsedData, setParsedData] = useState<AadhaarParsedData | null>(null);
  const [rawScannedText, setRawScannedText] = useState<string | null>(null);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isCapturingSnapshot, setIsCapturingSnapshot] = useState(false);
  const [usbInputText, setUsbInputText] = useState('');
  const [isProcessingFile, setIsProcessingFile] = useState(false);

  // Manual fallback inputs
  const [manualName, setManualName] = useState('');
  const [manualAadhaar, setManualAadhaar] = useState('');
  const [manualAddress, setManualAddress] = useState('');

  // Multi-camera devices
  const [cameraDevices, setCameraDevices] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');

  const html5QrCodeRef = useRef<any>(null);
  const isStartingRef = useRef<boolean>(false);
  const readerElementId = 'aadhaar-qr-reader-region';

  // Play a soft confirmation tone
  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.12);
    } catch {
      // audio optional
    }
  };

  // Process decoded QR text safely
  const handleDecodedText = useCallback(async (decodedText: string) => {
    if (!decodedText || decodedText.trim().length === 0) return;
    setScannerError(null);
    setRawScannedText(decodedText);

    try {
      const result = await parseAadhaarQrData(decodedText);
      if (result && result.name) {
        setParsedData(result);
        playBeep();
      } else {
        setScannerError(
          isMarathi 
            ? 'QR कोड वाचला, परंतु वैध आधार डेटा आढळला नाही. कृपया कार्ड स्पष्ट प्रकाशात सरळ धरा किंवा फोटो काढा.' 
            : 'QR code detected, but could not parse valid Aadhaar data. Please hold steady in good light or use "Take Snapshot".'
        );
      }
    } catch (err: unknown) {
      console.error('Aadhaar QR decode error:', err);
      setScannerError(
        isMarathi 
          ? 'डेटा डीकोड करताना त्रुटी आली. कृपया पुन्हा स्कॅन करा.' 
          : 'Error decoding Aadhaar data. Please try again.'
      );
    }
  }, [isMarathi]);

  // Stop camera cleanly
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

  // Start Camera with HD resolution and fallback chain
  const startCamera = useCallback(async (preferredCameraId?: string) => {
    if (isStartingRef.current) return;
    isStartingRef.current = true;

    try {
      setScannerError(null);
      await stopCamera();

      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');

      // 1. Enumerate cameras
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

      // 2. Select target device
      let targetCameraConfig: any = null;
      if (preferredCameraId) {
        targetCameraConfig = preferredCameraId;
      } else if (selectedCameraId) {
        targetCameraConfig = selectedCameraId;
      } else if (devices.length > 0) {
        // Prefer rear camera if available, else first device
        const backCam = devices.find(d => 
          d.label.toLowerCase().includes('back') || 
          d.label.toLowerCase().includes('rear') || 
          d.label.toLowerCase().includes('environment')
        );
        targetCameraConfig = backCam ? backCam.id : devices[0].id;
        setSelectedCameraId(targetCameraConfig);
      } else {
        targetCameraConfig = { facingMode: 'user' };
      }

      const qrCode = new Html5Qrcode(readerElementId, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        useBarCodeDetectorIfSupported: false, // Avoid Chromium BarcodeDetector bugs on large Aadhaar codes
        verbose: false,
      });
      html5QrCodeRef.current = qrCode;

      // Request High-Definition 1080p / 720p stream for dense Aadhaar QR modules
      const scanConfig: any = {
        fps: 15,
        videoConstraints: {
          width: { ideal: 1920, min: 1280 },
          height: { ideal: 1080, min: 720 },
        },
      };

      try {
        await qrCode.start(
          targetCameraConfig,
          scanConfig,
          (decodedText: string) => {
            handleDecodedText(decodedText);
          },
          () => {}
        );
        setIsCameraActive(true);
      } catch (primaryErr) {
        console.warn('Primary camera start failed, retrying with fallback...', primaryErr);
        try {
          // Fallback: user facing without strict resolution
          await qrCode.start(
            { facingMode: 'user' },
            { fps: 15 },
            (decodedText: string) => {
              handleDecodedText(decodedText);
            },
            () => {}
          );
          setIsCameraActive(true);
        } catch (secondaryErr) {
          console.warn('User facing failed, retrying with simple video: true...', secondaryErr);
          await qrCode.start(
            { video: true } as any,
            { fps: 15 },
            (decodedText: string) => {
              handleDecodedText(decodedText);
            },
            () => {}
          );
          setIsCameraActive(true);
        }
      }
    } catch (err: unknown) {
      console.error('Camera start error:', err);
      setIsCameraActive(false);
      setScannerError(
        isMarathi
          ? 'कॅमेरा सुरू करता आला नाही. कृपया ब्राऊझरला कॅमेरा परवानगी द्या किंवा स्कॅनर गन वापरा.'
          : 'Could not access camera. Please allow camera permissions or use USB scanner gun.'
      );
    } finally {
      isStartingRef.current = false;
    }
  }, [handleDecodedText, isMarathi, selectedCameraId, stopCamera]);

  // Handle camera switch
  const handleCameraChange = async (cameraId: string) => {
    setSelectedCameraId(cameraId);
    await startCamera(cameraId);
  };

  // High-Resolution Snapshot Capture (Decodes with jsQR & contrast boost)
  const handleCaptureSnapshot = async () => {
    setIsCapturingSnapshot(true);
    setScannerError(null);

    try {
      const container = document.getElementById(readerElementId);
      const video = container?.querySelector('video') as HTMLVideoElement | null;
      if (!video || !video.videoWidth) {
        setScannerError(
          isMarathi
            ? 'कॅमेरा अजून सुरू झालेला नाही. कृपया थोडा वेळ थांबा.'
            : 'Camera feed not ready yet. Please wait a moment.'
        );
        setIsCapturingSnapshot(false);
        return;
      }

      // Draw full resolution frame to offscreen canvas
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setIsCapturingSnapshot(false);
        return;
      }

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);

      // Run jsQR with binarization passes
      const decoded = scanImageDataWithJsQR(imgData);
      if (decoded) {
        await handleDecodedText(decoded);
      } else {
        // Fallback: try Html5Qrcode file scan on blob
        try {
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
          if (blob) {
            const file = new File([blob], 'snapshot.jpg', { type: 'image/jpeg' });
            const { Html5Qrcode } = await import('html5-qrcode');
            const tempScanner = new Html5Qrcode('aadhaar-temp-snapshot-scanner');
            const result = await tempScanner.scanFile(file, false);
            await tempScanner.clear();
            if (result) {
              await handleDecodedText(result);
              setIsCapturingSnapshot(false);
              return;
            }
          }
        } catch {
          // file scanner fallback ignore
        }

        setScannerError(
          isMarathi
            ? 'फोटोमध्ये QR कोड सापडला नाही. कृपया आधार कार्ड थोडे जवळ धरा आणि प्रकाशात स्पष्ट दिसेल असे ठेवा.'
            : 'No QR code detected in snapshot. Please hold the Aadhaar card closer and ensure good lighting.'
        );
      }
    } catch (err) {
      console.error('Snapshot capture error:', err);
      setScannerError(
        isMarathi ? 'फोटो काढताना त्रुटी आली. कृपया पुन्हा प्रयत्न करा.' : 'Error capturing snapshot. Please try again.'
      );
    } finally {
      setIsCapturingSnapshot(false);
    }
  };

  // Image File Upload Decoder (jsQR + Html5Qrcode dual engine)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingFile(true);
    setScannerError(null);

    try {
      // 1. Try with HTML Image + Canvas + jsQR
      const imgUrl = URL.createObjectURL(file);
      const img = new Image();
      img.src = imgUrl;

      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');

      let jsQrDecoded: string | null = null;
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        jsQrDecoded = scanImageDataWithJsQR(imgData);
      }
      URL.revokeObjectURL(imgUrl);

      if (jsQrDecoded) {
        await handleDecodedText(jsQrDecoded);
        setIsProcessingFile(false);
        return;
      }

      // 2. Fallback to Html5Qrcode scanFile
      const { Html5Qrcode } = await import('html5-qrcode');
      const tempScanner = new Html5Qrcode('aadhaar-temp-file-scanner');
      const decodedText = await tempScanner.scanFile(file, false);
      await tempScanner.clear();

      if (decodedText) {
        await handleDecodedText(decodedText);
      } else {
        throw new Error('No QR detected');
      }
    } catch {
      setScannerError(
        isMarathi
          ? 'या फोटोमधून QR कोड वाचता आला नाही. कृपया स्पष्ट, न कापलेला फोटो निवडा.'
          : 'Could not detect QR code in this image. Please select a clearer, uncropped photo.'
      );
    } finally {
      setIsProcessingFile(false);
    }
  };

  // USB Scanner Gun input
  const handleUsbSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usbInputText.trim()) return;
    await handleDecodedText(usbInputText);
  };

  // Auto-detect fast keystroke bursts from USB scanner guns
  const handleUsbInputChange = (val: string) => {
    setUsbInputText(val);
    // If a scanner gun dumps a full 200+ character BigInt payload or XML in one go:
    if (val.trim().length >= 100) {
      handleDecodedText(val.trim());
    }
  };

  // Manual fallback submission
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;

    const fallbackData: AadhaarParsedData = {
      raw: manualAadhaar || manualName,
      format: 'text',
      name: manualName.trim(),
      aadhaarNumber: manualAadhaar ? (manualAadhaar.length >= 4 ? `XXXX-XXXX-${manualAadhaar.slice(-4)}` : manualAadhaar) : undefined,
      last4Digits: manualAadhaar ? manualAadhaar.slice(-4) : undefined,
      address: manualAddress.trim(),
    };

    stopCamera();
    onSuccess(fallbackData);
    onClose();
  };

  // Manage camera lifecycle
  useEffect(() => {
    if (isOpen && activeTab === 'camera' && !parsedData) {
      const timer = setTimeout(() => {
        startCamera();
      }, 250);
      return () => clearTimeout(timer);
    } else {
      stopCamera();
    }
  }, [isOpen, activeTab, parsedData, startCamera, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Apply parsed data to booking form
  const handleApplyData = () => {
    if (parsedData) {
      stopCamera();
      onSuccess(parsedData);
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        stopCamera();
        onClose();
      }}
      title={
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Camera className="w-4 h-4" />
          </div>
          <div>
            <span className="font-black text-slate-900 block text-base sm:text-lg">
              {isMarathi ? 'आधार QR कोड स्कॅनर (Aadhaar Scanner)' : 'Aadhaar QR Code Scanner'}
            </span>
            <span className="text-xs font-semibold text-slate-500 block">
              {isMarathi ? '१ सेकंदात नाव, पत्ता व ओळखपत्र ऑटो-फिल करा' : 'Auto-fill guest name & identity in 1 second'}
            </span>
          </div>
        </div>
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
              className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'camera'
                  ? 'bg-white text-emerald-800 shadow-2xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-4 h-4 text-emerald-600" />
              <span>{isMarathi ? 'कॅमेरा (Webcam)' : 'Webcam'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('usb')}
              className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'usb'
                  ? 'bg-white text-emerald-800 shadow-2xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Barcode className="w-4 h-4 text-emerald-600" />
              <span>{isMarathi ? 'स्कॅनर गन (USB Gun)' : 'USB Scanner'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('file')}
              className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'file'
                  ? 'bg-white text-emerald-800 shadow-2xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-4 h-4 text-emerald-600" />
              <span>{isMarathi ? 'फोटो अपलोड' : 'Upload Photo'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('manual')}
              className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'manual'
                  ? 'bg-white text-emerald-800 shadow-2xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-4 h-4 text-slate-600" />
              <span>{isMarathi ? 'मॅन्युअल' : 'Manual'}</span>
            </button>
          </div>
        )}

        {/* Tab 1: Live Webcam Scanner */}
        {!parsedData && activeTab === 'camera' && (
          <div className="flex flex-col items-center space-y-3">
            {/* Multi-camera selector if user has external USB webcam */}
            {cameraDevices.length > 1 && (
              <div className="w-full max-w-md flex items-center gap-2">
                <SwitchCamera className="w-4 h-4 text-emerald-600 shrink-0" />
                <select
                  value={selectedCameraId}
                  onChange={(e) => handleCameraChange(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-bold text-slate-800 focus:outline-none"
                >
                  {cameraDevices.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Video Viewport Container */}
            <div className="relative w-full max-w-md aspect-video sm:aspect-[4/3] bg-slate-950 rounded-2xl overflow-hidden border-2 border-emerald-500 shadow-md flex items-center justify-center">
              <div id={readerElementId} className="w-full h-full" />

              {/* Guide Target Overlay */}
              {isCameraActive && (
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-6">
                  <div className="w-48 h-48 sm:w-56 sm:h-56 border-2 border-dashed border-emerald-400/80 rounded-2xl flex items-center justify-center animate-pulse">
                    <span className="text-[11px] font-bold text-emerald-300 bg-slate-950/70 px-2 py-0.5 rounded">
                      {isMarathi ? 'येथे QR कोड धरा' : 'Align QR Here'}
                    </span>
                  </div>
                </div>
              )}

              {/* Loading State Overlay */}
              {!isCameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 text-white p-4 text-center">
                  <RefreshCw className="w-8 h-8 animate-spin text-emerald-400 mb-2" />
                  <p className="text-xs font-bold">
                    {isMarathi ? 'कॅमेरा सुरू होत आहे...' : 'Starting camera feed...'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {isMarathi ? 'कृपया ब्राऊझरमध्ये कॅमेरा परवानगी (Allow Camera) द्या' : 'Please allow camera access if prompted'}
                  </p>
                </div>
              )}
            </div>

            {/* Instant Snapshot Action Button (Eliminates Motion Blur!) */}
            <div className="w-full max-w-md flex flex-col items-center gap-2">
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={handleCaptureSnapshot}
                disabled={!isCameraActive || isCapturingSnapshot}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black min-h-[44px] rounded-xl flex items-center justify-center gap-2 shadow-sm"
              >
                {isCapturingSnapshot ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Aperture className="w-4 h-4 text-emerald-200" />
                )}
                <span>
                  {isCapturingSnapshot
                    ? isMarathi ? 'फोटो वाचत आहे...' : 'Analyzing snapshot...'
                    : isMarathi ? '📸 स्पष्ट फोटो काढून स्कॅन करा (Instant Snapshot)' : '📸 Capture Sharp Snapshot & Scan'}
                </span>
              </Button>

              <p className="text-[11px] text-slate-500 text-center font-medium">
                {isMarathi
                  ? 'टीप: आधार कार्ड कॅमेऱ्यासमोर स्थिर धरा आणि "स्पष्ट फोटो काढून स्कॅन करा" वर क्लिक करा.'
                  : 'Tip: Hold card steady in front of camera and click Capture for instant blur-free scanning.'}
              </p>
            </div>
          </div>
        )}

        {/* Tab 2: USB Scanner Gun */}
        {!parsedData && activeTab === 'usb' && (
          <form onSubmit={handleUsbSubmit} className="space-y-4 p-5 bg-slate-50 rounded-2xl border border-slate-200">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Barcode className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {isMarathi ? 'हँडहेल्ड स्कॅनर गन (USB 2D Scanner Gun)' : 'Handheld USB 2D Barcode Gun'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {isMarathi ? 'स्कॅनर गनने थेट आधार कार्डवरील QR कोड स्कॅन करा' : 'Point USB gun at Aadhaar card and press trigger'}
                </p>
              </div>
            </div>

            <div className="relative">
              <Input
                autoFocus
                value={usbInputText}
                onChange={(e) => handleUsbInputChange(e.target.value)}
                placeholder={isMarathi ? 'स्कॅनर गन येथे आपोआप टाईप करेल किंवा कोड पेस्ट करा...' : 'Scanner gun will type here automatically or paste code...'}
                className="font-mono text-xs rounded-xl pr-10"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" title="Ready to scan" />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold min-h-[42px] rounded-xl"
            >
              {isMarathi ? 'डेटा डीकोड करा (Decode)' : 'Decode Scanned Data'}
            </Button>
          </form>
        )}

        {/* Tab 3: Upload Photo */}
        {!parsedData && activeTab === 'file' && (
          <div className="p-8 border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl flex flex-col items-center justify-center text-center bg-slate-50 transition">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3">
              <Upload className="w-6 h-6" />
            </div>
            <label className="cursor-pointer">
              <span className="text-sm font-bold text-emerald-700 hover:underline">
                {isMarathi ? 'येथे आधार कार्डचा फोटो किंवा स्क्रीनशॉट निवडा' : 'Click to select Aadhaar photo / WhatsApp image'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                disabled={isProcessingFile}
                className="hidden"
              />
            </label>
            <p className="text-xs text-slate-400 mt-1">Supports PNG, JPG, JPEG, e-Aadhaar photos</p>
            {isProcessingFile && (
              <div className="flex items-center gap-2 mt-4 text-xs text-emerald-700 font-bold bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
                <span>{isMarathi ? 'QR कोड शोधून डेटा वाचत आहे...' : 'Detecting QR & decoding Aadhaar data...'}</span>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Manual Entry Fallback */}
        {!parsedData && activeTab === 'manual' && (
          <form onSubmit={handleManualSubmit} className="space-y-3 p-5 bg-slate-50 rounded-2xl border border-slate-200">
            <div className="text-xs font-bold text-slate-700 flex items-center gap-2">
              <FileText className="w-4 h-4 text-violet-600" />
              <span>{isMarathi ? 'कार्ड खराब असल्यास मॅन्युअल माहिती भरा' : 'Enter Guest Details Manually'}</span>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 mb-1 block">
                {isMarathi ? 'पाहुण्याचे पूर्ण नाव *' : 'Guest Full Name *'}
              </label>
              <Input
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="e.g. Ramesh Shankar Patil"
                className="text-xs rounded-xl"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 mb-1 block">
                  {isMarathi ? 'आधार क्रमांक (पर्यायी)' : 'Aadhaar Number (Optional)'}
                </label>
                <Input
                  value={manualAadhaar}
                  onChange={(e) => setManualAadhaar(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  placeholder="12 digit Aadhaar"
                  className="font-mono text-xs rounded-xl"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 mb-1 block">
                  {isMarathi ? 'पत्ता / गाव / शहर' : 'Address / City'}
                </label>
                <Input
                  value={manualAddress}
                  onChange={(e) => setManualAddress(e.target.value)}
                  placeholder="e.g. Pune, Maharashtra"
                  className="text-xs rounded-xl"
                />
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!manualName.trim()}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold min-h-[42px] rounded-xl mt-2"
            >
              {isMarathi ? 'माहिती लागू करा' : 'Apply Details'}
            </Button>
          </form>
        )}

        {/* Error Alert */}
        {scannerError && (
          <div className="flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs font-medium animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <div className="flex-1">
              <span>{scannerError}</span>
            </div>
          </div>
        )}

        {/* Extracted Data Success Card */}
        {parsedData && (
          <div className="p-5 bg-emerald-50/90 border-2 border-emerald-300 rounded-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-emerald-200">
              <div className="flex items-center gap-2 text-emerald-900 font-black text-xs uppercase tracking-wider">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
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
                className="text-[11px] h-7 px-2.5 text-slate-600 bg-white"
              >
                {isMarathi ? 'पुन्हा स्कॅन करा' : 'Scan Again'}
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="flex items-start gap-2.5">
                <User className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold">{isMarathi ? 'पाहुण्याचे नाव' : 'Guest Name'}</p>
                  <p className="font-black text-slate-900 text-sm sm:text-base">{parsedData.name}</p>
                </div>
              </div>

              {parsedData.aadhaarNumber && (
                <div className="flex items-start gap-2.5">
                  <Barcode className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] text-slate-500 font-semibold">{isMarathi ? 'आधार क्रमांक (संरक्षित)' : 'Aadhaar (Masked)'}</p>
                    <p className="font-mono font-black text-slate-900 text-sm">{parsedData.aadhaarNumber}</p>
                  </div>
                </div>
              )}

              {(parsedData.dob || parsedData.yob || parsedData.gender) && (
                <div className="flex items-start gap-2.5">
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
                <div className="flex items-start gap-2.5 sm:col-span-2">
                  <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] text-slate-500 font-semibold">{isMarathi ? 'पत्ता' : 'Full Address'}</p>
                    <p className="font-medium text-slate-800 leading-snug">{parsedData.address}</p>
                  </div>
                </div>
              )}

              {parsedData.photoBase64 && (
                <div className="sm:col-span-2 flex items-center gap-3 p-2.5 bg-white rounded-xl border border-emerald-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={parsedData.photoBase64} alt="Aadhaar Photo" className="w-12 h-14 object-cover rounded-lg border border-slate-200 shadow-2xs" />
                  <div>
                    <p className="text-xs font-bold text-emerald-950">{isMarathi ? 'आधार अधिकृत फोटो प्राप्त झाला' : 'Official Aadhaar Photo Extracted'}</p>
                    <p className="text-[11px] text-slate-500">{isMarathi ? 'पाहुण्याच्या बुकिंग रेकॉर्डमध्ये आपोआप जोडला जाईल' : 'Will be automatically attached to booking folio'}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-emerald-200">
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
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-black min-h-[42px] px-6 flex items-center gap-2 shadow-sm text-xs sm:text-sm rounded-xl"
              >
                <Sparkles className="w-4 h-4" />
                <span>{isMarathi ? 'हे तपशील फॉर्ममध्ये वापरा ✓' : 'Use Guest Details ✓'}</span>
              </Button>
            </div>
          </div>
        )}

        {/* Offscreen scanning anchors */}
        <div id="aadhaar-temp-file-scanner" className="hidden" />
        <div id="aadhaar-temp-snapshot-scanner" className="hidden" />
      </div>
    </Modal>
  );
};
