import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Upload, Brain, CheckCircle2, MapPin, Camera, Image as ImageIcon, X, Sparkles } from 'lucide-react';
import { CitizenLayout } from './CitizenLayout';
import { CATEGORY_PRIORITY, type ComplaintCategory } from '../../data/mockData';
import { apiClient } from '../../../api/client';
import { Loader2 } from 'lucide-react';

const CATEGORIES: ComplaintCategory[] = ['Pothole', 'Damaged Road', 'Manhole', 'Garbage'];

const CATEGORY_ICONS: Record<ComplaintCategory, string> = {
  'Pothole': '🕳️', 'Garbage': '🗑️', 'Manhole': '⚠️', 'Broken Streetlight': '💡',
  'Waterlogging': '🌊', 'Fallen Tree': '🌳', 'Damaged Road': '🚧',
};

/* Sample images with pre-mapped categories for accurate AI detection */
const SAMPLE_IMAGES: Array<{
  url: string;
  category: ComplaintCategory;
  confidence: number;
  label: string;
}> = [
  {
    url: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&h=300&fit=crop&auto=format',
    category: 'Pothole',
    confidence: 94,
    label: 'Pothole / Road Damage',
  },
  {
    url: 'https://images.unsplash.com/photo-1604187351574-c75ca79f5807?w=400&h=300&fit=crop&auto=format',
    category: 'Garbage',
    confidence: 91,
    label: 'Garbage / Waste Dump',
  },
  {
    url: 'https://images.unsplash.com/photo-1557804506-669a67965ba0?w=400&h=300&fit=crop&auto=format',
    category: 'Broken Streetlight',
    confidence: 88,
    label: 'Broken / Non-functional Streetlight',
  },
  {
    url: 'https://images.unsplash.com/photo-1548613053-22087dd8edb8?w=400&h=300&fit=crop&auto=format',
    category: 'Waterlogging',
    confidence: 96,
    label: 'Waterlogging / Flooding',
  },
];

const AUTO_DESCRIPTIONS: Record<ComplaintCategory, string> = {
  'Pothole': 'A significant pothole has been detected on the road surface. The damage poses a risk to vehicles and two-wheelers and requires urgent repair to prevent accidents.',
  'Garbage': 'An overflowing garbage dump / illegally dumped waste has been identified at this location. It is creating a health hazard and foul odour for nearby residents.',
  'Broken Streetlight': 'One or more streetlights at this location are non-functional. The dark stretch poses a safety risk for pedestrians and motorists after sunset.',
  'Waterlogging': 'Severe waterlogging has been detected at this location. Standing water is disrupting traffic flow and may indicate a blocked drain that requires immediate clearing.',
  'Fallen Tree': 'A fallen tree or large branches are blocking the road / footpath at this location. Emergency clearance is required to restore safe passage.',
  'Damaged Road': 'Extensive road surface damage including cracks and deterioration has been detected. Heavy vehicle movement may worsen the condition without timely repair.',
};

const LOCATIONS = [
  { location: 'MG Road near Trinity Metro Station',     area: 'MG Road',         city: 'Bangalore', lat: 12.975, lng: 77.608 },
  { location: 'Anna Nagar 2nd Avenue, near park',       area: 'Anna Nagar',      city: 'Chennai',   lat: 13.085, lng: 80.209 },
  { location: 'Road No.12, Banjara Hills',              area: 'Banjara Hills',   city: 'Hyderabad', lat: 17.413, lng: 78.445 },
  { location: 'Connaught Place Underpass, Block A',     area: 'Connaught Place', city: 'Delhi',     lat: 28.630, lng: 77.219 },
];

type Step = 'upload' | 'detecting' | 'detected' | 'details' | 'submitted';

export function ReportIssue() {
  const navigate    = useNavigate();

  const galleryRef  = useRef<HTMLInputElement>(null);
  const cameraRef   = useRef<HTMLInputElement>(null);
  const videoRef    = useRef<HTMLVideoElement>(null);

  const [step, setStep]           = useState<Step>('upload');
  const [imageUrl, setImageUrl]   = useState('');
  const [detectedCategory, setDetectedCategory] = useState<ComplaintCategory | null>(null);
  const [confidence, setConfidence] = useState(0);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState('');

  const [category, setCategory]       = useState<ComplaintCategory>('Pothole');
  const [title, setTitle]             = useState('');
  const [description, setDescription] = useState('');
  const [locationIdx, setLocationIdx] = useState(0);
  const [submittedId, setSubmittedId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [gps, setGps] = useState<{ latitude: number; longitude: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState('');
  const [detectedLocation, setDetectedLocation] = useState<{
    address: string; city: string; latitude: number; longitude: number; priority: string;
  } | null>(null);

  /* ── Get the user's real GPS location ── */
  function getCurrentLocation(): Promise<{ latitude: number; longitude: number }> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by this browser.'));
        return;
      }

      setGpsStatus('Getting your current GPS location...');
      navigator.geolocation.getCurrentPosition(
        position => {
          const coords = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          };
          setGps(coords);
          setGpsStatus('GPS location captured');
          resolve(coords);
        },
        error => {
          setGpsStatus('Unable to get GPS location');
          reject(new Error(
            error.code === error.PERMISSION_DENIED
              ? 'Location permission was denied. Please allow location access and try again.'
              : 'Unable to get your current location. Please try again.'
          ));
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
      );
    });
  }

  /* ── Send the actual image to the trained YOLOv8 backend ── */
  async function runDetection(file: File | Blob, previewUrl: string) {
    setImageUrl(previewUrl);
    setStep('detecting');

    try {
      const coords = gps ?? await getCurrentLocation();

      const formData = new FormData();
      const uploadFile = file instanceof File ? file : new File([file], 'camera-capture.jpg', { type: 'image/jpeg' });
      formData.append('file', uploadFile);
      formData.append('latitude', String(coords.latitude));
      formData.append('longitude', String(coords.longitude));

      const res = await apiClient.post('/complaints/analyze', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const data = res.data;
      const detected = data.issue_type as ComplaintCategory;

      setDetectedCategory(detected);
      setCategory(detected);
      setConfidence(Number(data.confidence || 0));
      setTitle(data.title || `${detected} detected`);
      setDescription(data.description || '');
      setLocationIdx(0);
      setStep('detected');

      // Store backend-provided address/city for submission.
      setDetectedLocation({
        address: data.address || `GPS: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`,
        city: data.city || '',
        latitude: coords.latitude,
        longitude: coords.longitude,
        priority: data.priority || CATEGORY_PRIORITY[detected],
      });
    } catch (error: any) {
      console.error('AI/GPS analysis failed:', error);
      setStep('upload');
      setCameraError(error?.response?.data?.detail || error?.message || 'AI detection failed. Please try again.');
    }
  }

  /* ── Sample image click ── */
  async function handleSample(sample: typeof SAMPLE_IMAGES[0]) {
    try {
      const response = await fetch(sample.url);
      const blob = await response.blob();
      await runDetection(blob, sample.url);
    } catch {
      setCameraError('Unable to use this sample image. Please upload your own photo.');
    }
  }

  /* ── Gallery file chosen ── */
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const dataUrl = ev.target?.result as string;
      handleCapturedDataUrl(dataUrl, file.name);
    };
    reader.readAsDataURL(file);
  }

  async function handleCapturedDataUrl(dataUrl: string, filename = '') {
    try {
      const response = await fetch(dataUrl);
      const blob = await response.blob();
      const file = new File([blob], filename || 'capture.jpg', { type: blob.type || 'image/jpeg' });
      await runDetection(file, dataUrl);
    } catch (error: any) {
      setCameraError(error?.message || 'Unable to process the selected image.');
    }
  }

  async function openCamera() {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      setCameraStream(stream);
      setCameraActive(true);
    } catch (error: any) {
      setCameraError('Unable to access the camera. Please allow camera permission and try again.');
    }
  }

  function closeCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
    }
    setCameraActive(false);
    setCameraStream(null);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }

  function capturePhoto() {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg');
    closeCamera();
    handleCapturedDataUrl(dataUrl, 'camera-capture.jpg');
  }

  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [cameraStream]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const coords = gps ?? await getCurrentLocation();
      const location = detectedLocation;

      const payload = {
        title,
        issue_type: category,
        priority: location?.priority || CATEGORY_PRIORITY[category],
        address: location?.address || `GPS: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`,
        city: location?.city || '',
        latitude: coords.latitude,
        longitude: coords.longitude,
        description,
      };

      const res = await apiClient.post('/complaints', payload);
      const newComplaintId = res.data.id;
      setSubmittedId(res.data.complaint_number);

      // Upload the same image to the complaint.
      let fileToUpload: File | Blob | null = null;
      const fileInput = galleryRef.current;

      if (fileInput?.files && fileInput.files.length > 0) {
        fileToUpload = fileInput.files[0];
      } else if (imageUrl && imageUrl.startsWith('data:image')) {
        const fetchRes = await fetch(imageUrl);
        fileToUpload = await fetchRes.blob();
      }

      if (fileToUpload) {
        const formData = new FormData();
        const filename = fileToUpload instanceof File ? fileToUpload.name : 'capture.jpg';
        formData.append('file', fileToUpload, filename);

        await apiClient.post(`/complaints/${newComplaintId}/images`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      setStep('submitted');
    } catch (err: any) {
      console.error('Failed to submit complaint', err);
      setCameraError(err?.response?.data?.detail || err?.message || 'Failed to submit complaint.');
    } finally {
      setIsSubmitting(false);
    }
  }

  function resetForm() {
    setStep('upload'); setImageUrl(''); setDetectedCategory(null);
    setTitle(''); setDescription(''); setGps(null); setDetectedLocation(null); setGpsStatus(''); setCameraError('');
    if (galleryRef.current)  galleryRef.current.value  = '';
    if (cameraRef.current)   cameraRef.current.value   = '';
  }

  return (
    <CitizenLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">Report an Issue</h1>
        <p className="text-muted-foreground text-sm mt-1">Upload a photo from your camera or gallery and let AI detect the problem.</p>
      </div>

      {/* Progress steps */}
      {step !== 'submitted' && (
        <div className="flex items-center gap-2 mb-8">
          {(['upload', 'detecting', 'detected', 'details'] as const).map((s, i) => {
            const steps     = ['upload', 'detecting', 'detected', 'details'];
            const currentIdx = steps.indexOf(step);
            const done  = i < currentIdx;
            const active = s === step;
            return (
              <div key={s} className="flex items-center gap-2">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                  done ? 'bg-accent text-white' : active ? 'bg-primary text-white' : 'bg-secondary text-muted-foreground'
                }`}>
                  {done ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
                </div>
                <span className={`text-xs hidden md:block ${active ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                  {s === 'upload' ? 'Upload Photo' : s === 'detecting' ? 'AI Detection' : s === 'detected' ? 'Review' : 'Submit'}
                </span>
                {i < 3 && <div className="w-8 h-px bg-border" />}
              </div>
            );
          })}
        </div>
      )}

      <div className="max-w-6xl grid lg:grid-cols-3 gap-6 items-start">
      <div className="lg:col-span-2">

        {/* ── Step: Upload ── */}
        {step === 'upload' && (
          <div className="space-y-6">
            {/* Camera / Gallery buttons */}
            <div className="grid grid-cols-2 gap-4">
              {/* Camera */}
              <button
                onClick={openCamera}
                className="flex flex-col items-center gap-3 p-6 border-2 border-dashed border-border rounded-xl hover:border-accent hover:bg-accent/5 transition-all"
              >
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                  <Camera className="w-6 h-6 text-primary" />
                </div>
                <div className="text-center">
                  <p className="font-medium text-foreground text-sm">Take Photo</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Open camera</p>
                </div>
              </button>
              {/* Gallery */}
              <button
                onClick={() => galleryRef.current?.click()}
                className="flex flex-col items-center gap-3 p-6 border-2 border-dashed border-border rounded-xl hover:border-accent hover:bg-accent/5 transition-all"
              >
                <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center">
                  <ImageIcon className="w-6 h-6 text-accent" />
                </div>
                <div className="text-center">
                  <p className="font-medium text-foreground text-sm">Choose from Gallery</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Browse photos</p>
                </div>
              </button>
            </div>

            {cameraActive ? (
              <div className="space-y-3">
                <div className="rounded-xl overflow-hidden border border-border">
                  <video ref={videoRef} className="w-full h-72 bg-black object-cover" playsInline muted />
                </div>
                <div className="flex gap-3">
                  <button type="button" onClick={capturePhoto}
                    className="flex-1 bg-primary text-primary-foreground py-2 rounded-lg font-medium hover:opacity-90 transition-opacity">
                    Capture Photo
                  </button>
                  <button type="button" onClick={closeCamera}
                    className="flex-1 border border-border text-foreground py-2 rounded-lg hover:bg-secondary transition-colors">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                {cameraError && (
                  <div className="mb-4 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                    {cameraError}
                    <button
                      type="button"
                      onClick={openCamera}
                      className="ml-3 font-semibold underline"
                    >
                      Retry
                    </button>
                  </div>
                )}
                {/* Hidden camera input fallback */}
                <input
                  ref={cameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleFileChange}
                />
                {/* Hidden gallery input */}
                <input
                  ref={galleryRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </>
            )}

            {/* Sample images */}
            <div>
              <p className="text-sm font-medium text-foreground mb-3 flex items-center gap-2">
                <Upload className="w-4 h-4" /> Or try a sample image:
              </p>
              <div className="grid grid-cols-2 gap-3">
                {SAMPLE_IMAGES.map((s, i) => (
                  <button key={i} onClick={() => handleSample(s)}
                    className="rounded-lg overflow-hidden border border-border hover:border-accent transition-colors text-left">
                    <img src={s.url} alt={s.label} className="w-full h-24 object-cover" />
                    <div className="px-2.5 py-2 bg-card">
                      <p className="text-xs font-medium text-foreground">{s.label}</p>
                      <p className="text-xs text-muted-foreground">{s.category}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── Step: Detecting ── */}
        {step === 'detecting' && (
          <div className="bg-card border border-border rounded-xl p-8 text-center">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6 relative">
              <Brain className="w-8 h-8 text-primary animate-pulse" />
              <div className="absolute inset-0 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
            <h2 className="font-semibold text-foreground mb-2">AI is Analyzing Your Image</h2>
            <p className="text-sm text-muted-foreground">YOLOv8 model is detecting the issue type and assessing priority...</p>
            {imageUrl.startsWith('http') && (
              <img src={imageUrl} alt="Analyzing" className="w-full h-40 object-cover rounded-lg mt-6 opacity-60" />
            )}
          </div>
        )}

        {/* ── Step: Detected ── */}
        {step === 'detected' && (
          <div className="space-y-4">
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              {imageUrl && (
                <img src={imageUrl} alt="Analyzed"
                  className="w-full h-48 object-cover"
                  onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              )}
              <div className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-semibold text-foreground flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-accent" /> AI Detection Result
                  </h2>
                  <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
                    {confidence}% confidence
                  </span>
                </div>
                <div className="flex items-center gap-3 p-3 bg-secondary/50 rounded-lg">
                  <span className="text-2xl">{CATEGORY_ICONS[detectedCategory!]}</span>
                  <div>
                    <p className="font-medium text-foreground">{detectedCategory}</p>
                    <p className="text-xs text-muted-foreground">
                      Suggested priority: <span className="font-medium text-foreground">{CATEGORY_PRIORITY[detectedCategory!]}</span>
                    </p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-3 leading-relaxed">{AUTO_DESCRIPTIONS[detectedCategory!]}</p>
              </div>
            </div>
            <button onClick={() => setStep('details')}
              className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg font-medium hover:opacity-90 transition-opacity">
              Continue to Details →
            </button>
            <button onClick={resetForm} className="w-full text-sm text-muted-foreground hover:text-foreground transition-colors">
              Upload a different photo
            </button>
          </div>
        )}

        {/* ── Step: Details form ── */}
        {step === 'details' && (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              {imageUrl && (
                <img src={imageUrl} alt="Issue"
                  className="w-full h-36 object-cover"
                  onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              )}
              <div className="p-4 flex items-center gap-3">
                <span className="text-xl">{CATEGORY_ICONS[category]}</span>
                <div>
                  <p className="font-medium text-foreground">{category}</p>
                  <p className="text-xs text-muted-foreground">AI Detected · {confidence}% confidence</p>
                </div>
                <button type="button" onClick={resetForm} className="ml-auto">
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Issue Category</label>
              <select value={category} onChange={e => setCategory(e.target.value as ComplaintCategory)}
                className="w-full px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm outline-none focus:ring-2 focus:ring-ring">
                {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_ICONS[c]} {c}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Title</label>
              <input type="text" value={title} onChange={e => setTitle(e.target.value)} required
                className="w-full px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
                placeholder="Brief description of the issue" />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Current Location</label>
              <div className="rounded-lg border border-border bg-input-background p-3">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-accent mt-0.5 flex-shrink-0" />
                  <div className="text-sm">
                    <p className="font-medium text-foreground">
                      {detectedLocation?.address || gpsStatus || 'GPS location will be captured automatically'}
                    </p>
                    {detectedLocation?.city && (
                      <p className="text-xs text-muted-foreground mt-1">{detectedLocation.city}</p>
                    )}
                    {gps && (
                      <p className="text-xs text-muted-foreground mt-1">
                        GPS: {gps.latitude.toFixed(6)}, {gps.longitude.toFixed(6)}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Description</label>
              <textarea value={description} onChange={e => setDescription(e.target.value)} required rows={4}
                className="w-full px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm outline-none focus:ring-2 focus:ring-ring resize-none"
                placeholder="Describe the issue in detail..." />
            </div>

            <div className="flex items-center gap-3 p-3 bg-secondary/50 rounded-lg text-sm">
              <div className="w-3 h-3 rounded-full bg-accent" />
              <span className="text-muted-foreground">
                Priority auto-assigned: <span className="font-medium text-foreground">{CATEGORY_PRIORITY[category]}</span>
              </span>
            </div>

            <button type="submit" disabled={isSubmitting}
              className="w-full bg-accent text-accent-foreground py-2.5 rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2">
              {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Submit Complaint'}
            </button>
          </form>
        )}

        {/* ── Submitted ── */}
        {step === 'submitted' && (
          <div className="bg-card border border-border rounded-xl p-8 text-center">
            <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8 text-green-600" />
            </div>
            <h2 className="text-xl font-bold text-foreground mb-2">Complaint Submitted!</h2>
            <p className="text-muted-foreground text-sm mb-4">
              Your complaint has been registered and authorities have been notified.
            </p>
            <div className="bg-secondary/50 rounded-lg p-3 mb-4">
              <p className="text-xs text-muted-foreground">Complaint ID</p>
              <p className="font-mono font-bold text-foreground">{submittedId}</p>
            </div>
            <div className="bg-accent/10 border border-accent/20 rounded-lg p-3 mb-6">
              <p className="text-accent font-semibold">+50 Reward Points Earned! 🎉</p>
              <p className="text-xs text-muted-foreground mt-1">Points confirmed once complaint is verified</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => navigate('/citizen/track')}
                className="flex-1 border border-border py-2.5 rounded-lg text-sm text-foreground hover:bg-secondary transition-colors">
                Track Status
              </button>
              <button onClick={resetForm}
                className="flex-1 bg-primary text-primary-foreground py-2.5 rounded-lg text-sm font-medium hover:opacity-90 transition-opacity">
                Report Another
              </button>
            </div>
          </div>
        )}
      </div>

        {/* ── Side panel: tips / how it works ── */}
        <aside className="space-y-4 lg:sticky lg:top-20">
          <div className="bg-card border border-border rounded-xl p-5">
            <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent" /> How It Works
            </h3>
            <ol className="space-y-3">
              {[
                { t: 'Add a photo', d: 'Use your camera or pick one from your gallery.' },
                { t: 'AI detects the issue', d: 'Our model classifies the problem and sets a priority.' },
                { t: 'Confirm the details', d: 'Check the location and description, then submit.' },
                { t: 'Earn reward points', d: 'Get points once your complaint is verified.' },
              ].map((s, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-foreground">{s.t}</p>
                    <p className="text-xs text-muted-foreground">{s.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="bg-card border border-border rounded-xl p-5">
            <h3 className="font-semibold text-foreground mb-3">Issue Categories</h3>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map(c => (
                <div key={c} className="flex items-center gap-2 text-xs text-muted-foreground bg-secondary/40 rounded-lg px-2.5 py-2">
                  <span className="text-base">{CATEGORY_ICONS[c]}</span>
                  <span>{c}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-accent/10 border border-accent/20 rounded-xl p-5">
            <p className="text-sm font-medium text-accent mb-1">Tip</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Clear, well-lit photos taken close to the issue help the AI model detect the problem
              more accurately and speed up verification by authorities.
            </p>
          </div>
        </aside>
      </div>
    </CitizenLayout>
  );
}
