import React, { useState, useRef } from 'react';
import { 
  Scan, 
  Sparkles, 
  Upload, 
  Glasses, 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  FileCheck, 
  Download, 
  RefreshCw, 
  Building2, 
  FileText, 
  Layers, 
  HelpCircle,
  Camera,
  Check,
  AlertOctagon,
  ArrowRight,
  Play,
  Clock,
  FileSpreadsheet
} from 'lucide-react';
import { AISafetyAnalysis, GalleryItem, RiskLevel, Severity, NavTab, User } from '../types';
import { downloadPdfReport } from '../utils/pdfGenerator';
import { exportGalleryToExcel } from '../utils/excelGenerator';
import { saveVideoBlob, getVideoBlob, setCachedBlobUrl, uploadMediaWithMeta } from '../utils/mediaStorage';
import { compressImageFile, extractVideoThumbnail, isVideoUrl, populateHazardFrameImages, SAFE_VIDEO_URL, sampleVideoFramesEvenlyClient } from '../utils/galleryUtils';

interface AITabProps {
  user?: User | null;
  gallery: GalleryItem[];
  preSelectedItem?: GalleryItem | null;
  onExportToGallery: (newExportItem: GalleryItem) => void;
  onNavigateTab: (tab: NavTab) => void;
  onOpenPaywall?: () => void;
}

export const AITab: React.FC<AITabProps> = ({
  user,
  gallery,
  preSelectedItem,
  onExportToGallery,
  onNavigateTab,
  onOpenPaywall,
}) => {
  const ENVIRONMENT_OPTIONS = [
    'Industrial Construction Site',
    'Electrical High Voltage Substation',
    'Chemical & Petrochemical Facility',
    'Manufacturing & Machine Shop',
    'Logistics & Automated Warehouse',
    'Laboratory Cleanroom',
    'Rail Yard & Track Work Zone',
    'Shop & Maintenance Warehouse',
    'Food Processing & Packaging Facility',
    'Meat, Poultry & Egg Processing Plant',
  ];

  const REGULATORY_STANDARDS_OPTIONS = [
    '29 CFR 1910 General Industry',
    '29 CFR 1926 Construction',
    'EM 385 1-1',
    'Title 49 USC (Part A Safety: Chapters 201-213)',
    'Title 49 CFR (Part 213/ 214 / 229 / 234)',
  ];

  const FOOD_SPECIFIC_OPTIONS = [
    'HACCP 9 CFR Part 417 (Critical Control Points)',
    'Sanitation Requirements 9 CFR Part 416',
    'Worker Safety OSHA: 29 CFR 1910',
    '21 CFR Part 117 Food Manufacturing Code (FDA)',
    'USDA 9CFR Chapter III Meat, poultry and Processed Egg Safety',
  ];

  const [selectedContexts, setSelectedContexts] = useState<string[]>([
    'Industrial Construction Site',
    'Rail Yard & Track Work Zone',
  ]);

  const [selectedStandards, setSelectedStandards] = useState<string[]>([
    '29 CFR 1910 General Industry',
    '29 CFR 1926 Construction',
  ]);

  const [selectedFoodStandards, setSelectedFoodStandards] = useState<string[]>([]);

  const toggleContext = (option: string) => {
    setSelectedContexts((prev) => {
      if (prev.includes(option)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== option);
      } else {
        return [...prev, option];
      }
    });
  };

  const toggleStandard = (option: string) => {
    setSelectedStandards((prev) =>
      prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]
    );
  };

  const toggleFoodStandard = (option: string) => {
    setSelectedFoodStandards((prev) =>
      prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]
    );
  };

  const siteContext = selectedContexts.join(', ');
  const customPrompt = '';
  const videoRef = useRef<HTMLVideoElement>(null);
  const [jumpToast, setJumpToast] = useState<string | null>(null);

  const parseTimestampToSeconds = (ts?: string, defaultSec = 0): number => {
    if (!ts) return defaultSec;
    const parts = ts.split(':').map(Number);
    if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      return parts[0] * 60 + parts[1];
    }
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    const parsed = parseFloat(ts);
    return isNaN(parsed) ? defaultSec : parsed;
  };

  const formatSecondsToMMSS = (sec?: number): string => {
    if (sec === undefined || sec === null || isNaN(sec)) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleJumpToTimestamp = (sec?: number, tsStr?: string) => {
    const targetSeconds = sec !== undefined ? sec : parseTimestampToSeconds(tsStr);
    if (videoRef.current) {
      videoRef.current.currentTime = targetSeconds;
      videoRef.current.play().catch(() => {});
      const label = tsStr || formatSecondsToMMSS(targetSeconds);
      setJumpToast(`Jumped to ${label} in video stream`);
      setTimeout(() => setJumpToast(null), 2500);
    }
  };
  
  // Selected Media Source for Analysis
  const [selectedMediaUrl, setSelectedMediaUrl] = useState<string>(
    preSelectedItem?.url || 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=800&q=80'
  );
  const [mediaTitle, setMediaTitle] = useState<string>(
    preSelectedItem?.title || 'AR Glasses Frame - Scaffolding Inspection'
  );
  const [selectedMediaId, setSelectedMediaId] = useState<string>(preSelectedItem?.id || '');
  const [uploadedVideoFile, setUploadedVideoFile] = useState<File | null>(null);
  const [videoPosterUrl, setVideoPosterUrl] = useState<string>(preSelectedItem?.thumbnailUrl || '');
  const [isProcessingVideo, setIsProcessingVideo] = useState<boolean>(false);

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisStage, setAnalysisStage] = useState<string>('');
  const [analysisStatusText, setAnalysisStatusText] = useState<string>('');
  const [analysisResult, setAnalysisResult] = useState<AISafetyAnalysis | null>(
    preSelectedItem?.analysisData || null
  );
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [exportedSuccess, setExportedSuccess] = useState<boolean>(false);
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);
  const [isExportingGallery, setIsExportingGallery] = useState<boolean>(false);

  // Handle local image/video file upload for instant analysis
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setMediaTitle(file.name.replace(/\.[^/.]+$/, ''));
    const isVid =
      file.type.startsWith('video') ||
      Boolean(file.name.match(/\.(mp4|webm|mov|m4v|mkv|3gp|3g2|avi|ogv|ts|mts|wmv|flv)$/i));

    if (isVid) {
      setUploadedVideoFile(file);
      setIsProcessingVideo(true);
      setVideoPosterUrl('');
      const tempId = `vid-${Date.now()}`;
      setSelectedMediaId(tempId);
      await saveVideoBlob(tempId, file);
      const blobUrl = URL.createObjectURL(file);
      setCachedBlobUrl(tempId, blobUrl);
      setSelectedMediaUrl(blobUrl);

      // Upload & normalize phone/desktop videos on server to universal H.264 MP4 + thumbnail
      try {
        const serverResult = await uploadMediaWithMeta(file, tempId);
        if (serverResult?.url) {
          setSelectedMediaUrl(serverResult.url);
        }
        if (serverResult?.thumbnailUrl) {
          setVideoPosterUrl(serverResult.thumbnailUrl);
        }
      } finally {
        setIsProcessingVideo(false);
      }
    } else {
      setUploadedVideoFile(null);
      setIsProcessingVideo(false);
      setVideoPosterUrl('');
      setSelectedMediaId(`img-${Date.now()}`);
      const compressedUrl = await compressImageFile(file);
      setSelectedMediaUrl(compressedUrl);
    }
    setAnalysisResult(null);
    setExportedSuccess(false);
    e.target.value = '';
  };

  const isVideoMedia =
    Boolean(uploadedVideoFile) ||
    isProcessingVideo ||
    preSelectedItem?.type === 'video' ||
    Boolean(preSelectedItem?.tags?.some((t) => t.toLowerCase().includes('video'))) ||
    isVideoUrl(selectedMediaUrl) ||
    selectedMediaUrl.startsWith('blob:') ||
    mediaTitle.toLowerCase().includes('video') ||
    Boolean(mediaTitle.toLowerCase().match(/\.(mp4|mov|m4v|webm|3gp|mkv|avi)$/));

  const handleRunAnalysis = async () => {
    setIsAnalyzing(true);
    setAnalysisStage('sampling');
    setAnalysisStatusText('Preparing media frames across full timeline...');
    setErrorMsg('');
    setExportedSuccess(false);

    let mimeType = 'image/jpeg';
    if (selectedMediaUrl.startsWith('data:')) {
      mimeType = selectedMediaUrl.split(';')[0].replace('data:', '');
    } else if (isVideoMedia) {
      mimeType = 'video/mp4';
    } else if (selectedMediaUrl.startsWith('data:image/png')) {
      mimeType = 'image/png';
    }

    try {
      let requestBody: Record<string, any> = {
        mimeType,
        siteContext,
        selectedStandards,
        selectedFoodStandards,
        customPrompt,
        stream: true,
      };

      const videoDurationSecFromEl =
        isVideoMedia && videoRef.current && isFinite(videoRef.current.duration) && videoRef.current.duration > 0
          ? Number(videoRef.current.duration.toFixed(2))
          : undefined;

      if (isVideoMedia) {
        const videoBlob = uploadedVideoFile || (selectedMediaId ? await getVideoBlob(selectedMediaId) : null);
        if (selectedMediaUrl.startsWith('/api/media/') && !videoBlob) {
          // Server holds the video file and extracts up to 12 high-res frames evenly across full duration
          requestBody.imageBase64 = selectedMediaUrl;
          if (videoDurationSecFromEl) requestBody.mediaDurationSeconds = videoDurationSecFromEl;
        } else {
          // Prefer client-side even frame sampling when blob/video is available locally (1-2 MB compact payload),
          // falling back to server media extraction if browser cannot seek/decode the video codec.
          const source = videoBlob || selectedMediaUrl;
          setAnalysisStatusText('Sampling up to 20 high-resolution frames evenly across full video...');
          const sampled = await sampleVideoFramesEvenlyClient(source, 20);
          if (sampled.frames.length > 0) {
            requestBody.sampledFrames = sampled.frames;
            requestBody.mediaDurationSeconds = sampled.durationSeconds || videoDurationSecFromEl;
          } else if (selectedMediaUrl.startsWith('/api/media/') || selectedMediaUrl.startsWith('http')) {
            requestBody.imageBase64 = selectedMediaUrl;
            if (videoDurationSecFromEl) requestBody.mediaDurationSeconds = videoDurationSecFromEl;
          } else if (selectedMediaUrl.startsWith('blob:')) {
            const response = await fetch(selectedMediaUrl);
            const blob = await response.blob();
            if (blob.size > 24 * 1024 * 1024) {
              throw new Error('Could not decode video frames in browser and file exceeds 24MB direct transfer limit. Try re-uploading an MP4/MOV file.');
            }
            const payloadBase64 = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve((reader.result as string) || '');
              reader.readAsDataURL(blob);
            });
            requestBody.imageBase64 = payloadBase64;
          } else {
            requestBody.imageBase64 = selectedMediaUrl;
          }
        }
      } else {
        let payloadBase64 = selectedMediaUrl;
        if (selectedMediaUrl.startsWith('blob:')) {
          const response = await fetch(selectedMediaUrl);
          const blob = await response.blob();
          payloadBase64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve((reader.result as string) || '');
            reader.readAsDataURL(blob);
          });
        }
        requestBody.imageBase64 = payloadBase64;
      }

      const customKey = localStorage.getItem('gocsps_gemini_api_key') || '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (customKey) {
        headers['x-gemini-api-key'] = customKey;
      }

      const res = await fetch('/api/analyze-safety', {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody),
      });

      const contentType = res.headers.get('content-type') || '';
      let data: any = null;

      if (contentType.includes('application/x-ndjson') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const rawLine of lines) {
            const trimmed = rawLine.trim();
            if (!trimmed) continue;
            const evt = JSON.parse(trimmed);
            if (evt.type === 'progress') {
              setAnalysisStage(evt.stage || '');
              setAnalysisStatusText(evt.message || '');
            } else if (evt.type === 'error') {
              throw new Error(evt.error || 'AI Safety Analysis request failed.');
            } else if (evt.type === 'result') {
              data = evt;
            }
          }
        }
        if (buffer.trim()) {
          const evt = JSON.parse(buffer.trim());
          if (evt.type === 'error') {
            throw new Error(evt.error || 'AI Safety Analysis request failed.');
          } else if (evt.type === 'result') {
            data = evt;
          }
        }
      } else {
        data = await res.json();
      }

      if (!res.ok || !data || !data.success || !data.data) {
        throw new Error(data?.error || `AI Safety Analysis request failed (${res.status}).`);
      }

      let resultData: AISafetyAnalysis = {
        ...data.data,
        siteContext: data.data.siteContext || siteContext,
        selectedStandards: data.data.selectedStandards || selectedStandards,
        selectedFoodStandards: data.data.selectedFoodStandards || selectedFoodStandards,
        mediaDurationSeconds: data.data.mediaDurationSeconds || requestBody.mediaDurationSeconds || videoDurationSecFromEl,
      };

      if (isVideoMedia && resultData?.detectedHazards?.length > 0) {
        const videoBlob = uploadedVideoFile || (selectedMediaId ? await getVideoBlob(selectedMediaId) : null);
        const enrichedHazards = await populateHazardFrameImages(resultData.detectedHazards, {
          mediaUrl: selectedMediaUrl,
          videoBlob,
          itemId: selectedMediaId || `ai-${Date.now()}`,
        });
        resultData = { ...resultData, detectedHazards: enrichedHazards };
      }

      setAnalysisResult(resultData);
    } catch (err: any) {
      console.error('Error in AI analysis:', err);
      setAnalysisResult(null);
      setErrorMsg(
        err?.message || 'AI Safety Analysis failed. Please verify your network connection and server configuration, then retry.'
      );
    } finally {
      setIsAnalyzing(false);
      setAnalysisStage('');
      setAnalysisStatusText('');
    }
  };

  const handleExportToGallery = async () => {
    if (!analysisResult || isExportingGallery) return;

    setIsExportingGallery(true);
    try {
      const exportItemId = `ai-export-${Date.now()}`;
      let exportUrl = selectedMediaUrl;
      let videoThumbnail: string | undefined = undefined;
      let videoBlobToSave: Blob | File | null = uploadedVideoFile || null;

      // If it is a video, ensure the video is saved on server / IndexedDB under export item ID
      if (isVideoMedia) {
        if (!videoPosterUrl && uploadedVideoFile) {
          try {
            videoThumbnail = (await extractVideoThumbnail(uploadedVideoFile)) || undefined;
          } catch (err) {
            console.warn('Could not generate video thumbnail:', err);
          }
        }

        if (!exportUrl.startsWith('/api/media/')) {
          if (!videoBlobToSave && selectedMediaId) {
            videoBlobToSave = await getVideoBlob(selectedMediaId);
          }

          if (!videoBlobToSave && preSelectedItem?.id) {
            videoBlobToSave = await getVideoBlob(preSelectedItem.id);
          }

          if (!videoBlobToSave && selectedMediaUrl.startsWith('blob:')) {
            try {
              const response = await fetch(selectedMediaUrl);
              videoBlobToSave = await response.blob();
            } catch (e) {
              console.warn('Could not fetch blob URL to store:', e);
            }
          }

          if (videoBlobToSave) {
            await saveVideoBlob(exportItemId, videoBlobToSave);
            if (selectedMediaUrl.startsWith('blob:')) {
              setCachedBlobUrl(exportItemId, selectedMediaUrl);
            }
            const serverResult = await uploadMediaWithMeta(videoBlobToSave, exportItemId);
            if (serverResult?.url) {
              exportUrl = serverResult.url;
            }
            if (!videoThumbnail && serverResult?.thumbnailUrl) {
              videoThumbnail = serverResult.thumbnailUrl;
            }
          }
        }
      }

      if (selectedMediaUrl.startsWith('blob:')) {
        setCachedBlobUrl(exportItemId, selectedMediaUrl);
      }
      if (!isVideoMedia && exportUrl && exportUrl.startsWith('blob:')) {
        try {
          const resp = await fetch(exportUrl);
          const blob = await resp.blob();
          exportUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve((reader.result as string) || '');
            reader.readAsDataURL(blob);
          });
        } catch (err) {
          console.warn('Could not read image blob as base64 data URL:', err);
        }
      }

      if (!exportUrl) {
        exportUrl = isVideoMedia
          ? 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'
          : 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1200&q=80';
      }

      // Ensure every detected hazard in a video has its timestamp snapshot frameImageUrl captured
      let finalAnalysisData = analysisResult;
      if (isVideoMedia && finalAnalysisData.detectedHazards?.length > 0 && finalAnalysisData.detectedHazards.some((h) => !h.frameImageUrl)) {
        const enrichedHazards = await populateHazardFrameImages(finalAnalysisData.detectedHazards, {
          mediaUrl: exportUrl,
          videoBlob: videoBlobToSave,
          itemId: exportItemId,
        });
        finalAnalysisData = { ...finalAnalysisData, detectedHazards: enrichedHazards };
        setAnalysisResult(finalAnalysisData);
      }

      const newExportItem: GalleryItem = {
        id: exportItemId,
        title: `AI Safety Breakdown - ${mediaTitle}`,
        type: isVideoMedia ? 'video' : 'ai_report',
        source: 'ai_export',
        url: exportUrl,
        thumbnailUrl: videoPosterUrl || videoThumbnail || preSelectedItem?.thumbnailUrl,
        fallbackUrl: SAFE_VIDEO_URL,
        createdAt: new Date().toISOString(),
        fileSize: isVideoMedia ? '18.4 MB' : '4.8 MB',
        safetyScore: finalAnalysisData.safetyScore,
        riskLevel: finalAnalysisData.riskLevel,
        analysisData: finalAnalysisData,
        tags: ['AI Safety Export', siteContext, finalAnalysisData.riskLevel, isVideoMedia ? 'Video Stream' : 'Photo Inspection'],
      };

      onExportToGallery(newExportItem);
      setExportedSuccess(true);
      setTimeout(() => {
        onNavigateTab('gallery');
      }, 1000);
    } catch (err) {
      console.error('Error exporting to gallery:', err);
    } finally {
      setIsExportingGallery(false);
    }
  };

  const handleDownloadCurrentExcel = async () => {
    if (!analysisResult || isExportingExcel) return;
    setIsExportingExcel(true);
    try {
      let enrichedAnalysis = analysisResult;
      const videoBlob = uploadedVideoFile || (selectedMediaId ? await getVideoBlob(selectedMediaId) : null);
      if (isVideoMedia && enrichedAnalysis.detectedHazards?.length > 0 && enrichedAnalysis.detectedHazards.some((h) => !h.frameImageUrl)) {
        const populated = await populateHazardFrameImages(enrichedAnalysis.detectedHazards, {
          mediaUrl: selectedMediaUrl,
          videoBlob,
          itemId: selectedMediaId || `xlsx-${Date.now()}`,
        });
        enrichedAnalysis = { ...enrichedAnalysis, detectedHazards: populated };
        setAnalysisResult(enrichedAnalysis);
      }

      const tempItem: GalleryItem = {
        id: selectedMediaId || `xlsx-${Date.now()}`,
        title: mediaTitle || 'AI Safety Inspection',
        type: isVideoMedia ? 'video' : 'ai_report',
        source: 'ai_export',
        url: selectedMediaUrl,
        thumbnailUrl: videoPosterUrl || preSelectedItem?.thumbnailUrl,
        createdAt: new Date().toISOString(),
        fileSize: isVideoMedia ? '18.4 MB' : '4.8 MB',
        safetyScore: enrichedAnalysis.safetyScore,
        riskLevel: enrichedAnalysis.riskLevel,
        analysisData: enrichedAnalysis,
        tags: ['AI Safety', siteContext],
      };
      await exportGalleryToExcel([tempItem], mediaTitle || 'AI Inspection', true);
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div className="space-y-4 pb-6 animate-fade-in">
      {/* Header */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-4 rounded-2xl border border-indigo-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-cyan-400" />
            <h2 className="text-lg font-extrabold text-white">AI Safety & Hazard Inspector</h2>
            <span className="text-[10px] bg-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded-full border border-cyan-500/30 font-semibold">
              Gemini 4 Hydrogen
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-0.5">
            Analyzes workplace photos & video frames to deliver instant OSHA hazard breakdowns and risk ratings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-semibold border border-cyan-500/30 cursor-pointer transition-all flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" />
            Upload New Media
            <input type="file" accept="image/*,video/*,.mp4,.mov,.m4v,.webm,.3gp,.3g2,.mkv,.avi,.ogv" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
      </div>

      {/* Media Selection Bar & Context Config */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left Side: Media Preview Stage */}
        <div className="lg:col-span-1 space-y-3">
          <div className="bg-slate-900 p-3 rounded-2xl border border-slate-800 space-y-3">
            <div className="flex justify-between items-center text-xs font-bold text-white">
              <span>Target Visual Media</span>
              <span className="text-[10px] text-cyan-400 font-normal">
                {isProcessingVideo ? 'Optimizing video...' : 'Ready for AI Scan'}
              </span>
            </div>

            <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 aspect-video group flex items-center justify-center">
              {isVideoMedia ? (
                <video
                  ref={videoRef}
                  key={selectedMediaUrl}
                  src={selectedMediaUrl}
                  poster={videoPosterUrl || preSelectedItem?.thumbnailUrl || undefined}
                  controls
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="auto"
                  onError={(e) => {
                    if (isProcessingVideo) return;
                    const target = e.currentTarget as HTMLVideoElement;
                    if (!target.dataset.fallbackApplied) {
                      target.dataset.fallbackApplied = '1';
                      target.src = SAFE_VIDEO_URL;
                    }
                  }}
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <img src={selectedMediaUrl} alt="Inspection Target" className="w-full h-full object-cover" />
              )}

              {/* Video Optimization Overlay */}
              {isProcessingVideo && (
                <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center z-10">
                  <div className="w-10 h-10 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin mb-2" />
                  <span className="text-xs font-bold text-cyan-300">
                    Preparing video for playback...
                  </span>
                  <span className="text-[10px] text-slate-400 mt-1">
                    Converting phone & HD video format
                  </span>
                </div>
              )}

              {/* Timestamp Seeking Toast */}
              {jumpToast && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-cyan-950/90 text-cyan-300 border border-cyan-500/50 px-3 py-1.5 rounded-full text-[11px] font-mono font-bold flex items-center gap-1.5 shadow-xl backdrop-blur-md animate-fade-in z-20">
                  <Play className="w-3.5 h-3.5 fill-cyan-400 text-cyan-400 animate-pulse" />
                  {jumpToast}
                </div>
              )}

              {/* Scanning Overlay Animation */}
              {isAnalyzing && (
                <div className="absolute inset-0 bg-cyan-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center z-20">
                  <div className="w-16 h-16 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin mb-3" />
                  <span className="text-xs font-bold text-white animate-pulse">
                    {analysisStage === 'pass1'
                      ? 'Pass 1/2: Visual Frame Discovery'
                      : analysisStage === 'pass2'
                      ? 'Pass 2/2: Regulatory Audit Synthesis'
                      : 'Sampling Full Media Timeline'}
                  </span>
                  <span className="text-[10px] text-cyan-300 mt-1 max-w-[240px]">
                    {analysisStatusText || 'Running two-pass Gemini 4 Hydrogen safety audit...'}
                  </span>
                </div>
              )}
            </div>

            {/* Infraction Timeline Bar for Videos */}
            {isVideoMedia && analysisResult?.detectedHazards && (
              <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold uppercase">
                  <span className="flex items-center gap-1 text-cyan-400">
                    <Clock className="w-3.5 h-3.5" /> Infraction Timeline
                  </span>
                  <span className="text-[10px] text-slate-500">Click marker to seek</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {analysisResult.detectedHazards.map((h, i) => {
                    const sec = h.timestampSeconds ?? parseTimestampToSeconds(h.timestamp);
                    const timeLabel = h.timestamp || formatSecondsToMMSS(sec);
                    return (
                      <button
                        key={i}
                        onClick={() => handleJumpToTimestamp(sec, timeLabel)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95 border cursor-pointer ${
                          h.severity === 'CRITICAL'
                            ? 'bg-red-500/15 border-red-500/40 text-red-300 hover:bg-red-500/25'
                            : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
                        }`}
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>{timeLabel}</span>
                        <span className="font-sans font-normal truncate max-w-[110px]">({h.title})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 1. Site / Work Environment Checklist */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-semibold text-slate-300">
                  Site / Work Environment
                </label>
                <span className="text-[10px] font-bold text-cyan-400 bg-cyan-950/80 px-2 py-0.5 rounded-full border border-cyan-500/30">
                  {selectedContexts.length} Selected
                </span>
              </div>
              <p className="text-[10px] text-slate-400">
                Check active workplace environments that apply:
              </p>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-2 space-y-1 max-h-44 overflow-y-auto custom-scrollbar">
                {ENVIRONMENT_OPTIONS.map((option) => {
                  const isChecked = selectedContexts.includes(option);
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => toggleContext(option)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition-all border ${
                        isChecked
                          ? 'bg-cyan-950/70 border-cyan-500/50 text-cyan-200'
                          : 'bg-slate-900/60 border-slate-800/80 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <span className="truncate pr-2">{option}</span>
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-all ${
                          isChecked
                            ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                            : 'border-slate-700 bg-slate-900'
                        }`}
                      >
                        {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. General Regulatory Standards Checklist */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-semibold text-slate-300">
                  General & Regulatory Standards
                </label>
                <span className="text-[10px] font-bold text-blue-400 bg-blue-950/80 px-2 py-0.5 rounded-full border border-blue-500/30">
                  {selectedStandards.length} Active
                </span>
              </div>
              <p className="text-[10px] text-slate-400">
                Select safety codes for AI inspection rules:
              </p>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-2 space-y-1 max-h-44 overflow-y-auto custom-scrollbar">
                {REGULATORY_STANDARDS_OPTIONS.map((option) => {
                  const isChecked = selectedStandards.includes(option);
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => toggleStandard(option)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition-all border ${
                        isChecked
                          ? 'bg-blue-950/70 border-blue-500/50 text-blue-200'
                          : 'bg-slate-900/60 border-slate-800/80 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <span className="truncate pr-2">{option}</span>
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-all ${
                          isChecked
                            ? 'bg-blue-500 border-blue-400 text-slate-950'
                            : 'border-slate-700 bg-slate-900'
                        }`}
                      >
                        {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Food Specific Standards Checklist */}
            <div className="space-y-1.5 bg-amber-950/20 p-2.5 rounded-xl border border-amber-500/20">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                  Food Specific Safety Standards
                </label>
                <span className="text-[10px] font-bold text-amber-300 bg-amber-950/80 px-2 py-0.5 rounded-full border border-amber-500/40">
                  {selectedFoodStandards.length} Selected
                </span>
              </div>
              <p className="text-[10px] text-amber-200/70">
                Check FDA, USDA & HACCP sanitation codes:
              </p>

              <div className="bg-slate-950/90 border border-amber-900/40 rounded-xl p-2 space-y-1 max-h-48 overflow-y-auto custom-scrollbar">
                {FOOD_SPECIFIC_OPTIONS.map((option) => {
                  const isChecked = selectedFoodStandards.includes(option);
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => toggleFoodStandard(option)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition-all border ${
                        isChecked
                          ? 'bg-amber-950/70 border-amber-500/60 text-amber-200'
                          : 'bg-slate-900/60 border-slate-800/80 text-slate-400 hover:border-amber-800/50 hover:text-amber-200'
                      }`}
                    >
                      <span className="truncate pr-2">{option}</span>
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-all ${
                          isChecked
                            ? 'bg-amber-400 border-amber-300 text-slate-950'
                            : 'border-slate-700 bg-slate-900'
                        }`}
                      >
                        {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Trigger Button */}
            <button
              onClick={handleRunAnalysis}
              disabled={isAnalyzing}
              className="w-full py-3 px-4 rounded-xl font-bold text-xs bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-slate-950 shadow-lg shadow-cyan-500/25 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
            >
              <Scan className="w-4 h-4" />
              <span>{isAnalyzing ? 'Analyzing Media...' : 'Analyze Safety & Key Breakdown'}</span>
            </button>
          </div>
        </div>

        {/* Right Side: Key Breakdown & Findings Output */}
        <div className="lg:col-span-2 space-y-4">
          {errorMsg && (
            <div className="bg-red-950/50 border border-red-500/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-red-300">
                    AI Inspection Error
                  </h4>
                  <p className="text-xs text-red-100/90 leading-relaxed">{errorMsg}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRunAnalysis}
                disabled={isAnalyzing}
                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all active:scale-95 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                Retry Analysis
              </button>
            </div>
          )}

          {!analysisResult ? (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
              <Scan className={`w-12 h-12 text-cyan-400 mx-auto ${isAnalyzing ? 'animate-spin' : 'animate-pulse'}`} />
              <h3 className="text-base font-bold text-white">
                {isAnalyzing
                  ? analysisStage === 'pass1'
                    ? 'Pass 1/2: Inspecting Sampled Frames'
                    : analysisStage === 'pass2'
                    ? 'Pass 2/2: Correlating Checked Safety Codes'
                    : 'Sampling Media Timeline'
                  : 'Ready to Inspect'}
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {isAnalyzing ? (
                  analysisStatusText || 'Running Gemini 4 Hydrogen two-pass visual & regulatory analysis...'
                ) : (
                  <>
                    Click <strong>"Analyze Safety & Key Breakdown"</strong> to run a two-pass Gemini 4 Hydrogen evaluation across the full media timeline.
                  </>
                )}
              </p>
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-5">
              {/* Top Score Banner */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-slate-950 rounded-xl border border-slate-800">
                <div className="flex items-center gap-3">
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center font-extrabold text-xl border ${
                    analysisResult.safetyScore >= 80
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : analysisResult.safetyScore >= 60
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-red-500/20 text-red-300 border-red-500/40'
                  }`}>
                    {analysisResult.safetyScore}%
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-base text-white">Overall Safety Index</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border uppercase ${
                        analysisResult.riskLevel === 'CRITICAL' || analysisResult.riskLevel === 'HIGH'
                          ? 'bg-red-500/20 text-red-300 border-red-500/40'
                          : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      }`}>
                        {analysisResult.riskLevel} RISK
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">{analysisResult.summary}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => {
                      if (analysisResult) {
                        const tempItem: GalleryItem = {
                          id: `pdf-${Date.now()}`,
                          title: mediaTitle || 'AI Safety Inspection',
                          type: 'ai_report',
                          source: 'ai_export',
                          url: selectedMediaUrl,
                          createdAt: new Date().toISOString(),
                          fileSize: '4.8 MB',
                          safetyScore: analysisResult.safetyScore,
                          riskLevel: analysisResult.riskLevel,
                          analysisData: analysisResult,
                          tags: ['AI Safety', siteContext],
                        };
                        downloadPdfReport(tempItem, user);
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white shadow flex items-center gap-1.5 transition-all active:scale-95"
                  >
                    <Download className="w-4 h-4" />
                    Download PDF Report
                  </button>

                  <button
                    onClick={handleDownloadCurrentExcel}
                    disabled={isExportingExcel}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-50"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    {isExportingExcel ? 'Preparing .xlsx...' : 'Download .xlsx'}
                  </button>

                  <button
                    onClick={handleExportToGallery}
                    disabled={exportedSuccess || isExportingGallery}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow ${
                      exportedSuccess
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    }`}
                  >
                    <FileCheck className="w-4 h-4" />
                    {exportedSuccess ? 'Exported to Gallery!' : isExportingGallery ? 'Capturing Frames...' : 'Save to Gallery'}
                  </button>
                </div>
              </div>

              {/* Detected Hazards Breakdown */}
              <div className="space-y-2.5">
                <h3 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                  analysisResult.detectedHazards.length === 0 ? 'text-emerald-400' : 'text-amber-400'
                }`}>
                  {analysisResult.detectedHazards.length === 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                  )}
                  Key Breakdown of Hazards & Violations ({analysisResult.detectedHazards.length})
                </h3>

                {analysisResult.detectedHazards.length === 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span className="font-bold text-xs text-emerald-300 block flex items-center gap-1.5">
                        No Safety Hazards Detected
                      </span>
                      <p className="text-xs text-emerald-200/90 leading-relaxed">
                        No safety hazards or violations were detected in the provided visual media. Please always verify site conditions and physical workplace hazards directly with a qualified <strong>HSE (Health, Safety & Environment) Professional</strong> on-site.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {analysisResult.detectedHazards.map((hazard, idx) => {
                      const isObserved =
                        !hazard.assessmentType ||
                        hazard.assessmentType.toLowerCase().includes('observed') ||
                        hazard.assessmentType.toLowerCase().includes('confirmed');
                      return (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 hover:border-slate-700 transition-all"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <span className="font-bold text-xs text-white flex items-center gap-1.5">
                              <AlertOctagon className={`w-3.5 h-3.5 shrink-0 ${isObserved ? 'text-red-400' : 'text-amber-400'}`} />
                              <span>#{idx + 1} {hazard.title}</span>
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[9px] font-bold px-2 py-0.5 rounded border ${
                                  isObserved
                                    ? 'bg-red-500/15 border-red-500/40 text-red-300'
                                    : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                                }`}
                              >
                                {hazard.assessmentType || (isObserved ? 'Observed concern' : 'Potential - verify onsite')}
                              </span>
                              <span
                                className={`text-[9px] font-extrabold px-2 py-0.5 rounded ${
                                  hazard.severity === 'CRITICAL'
                                    ? 'bg-red-500/20 text-red-300'
                                    : hazard.severity === 'WARNING'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-slate-700 text-slate-200'
                                }`}
                              >
                                {hazard.severity}
                              </span>
                            </div>
                          </div>

                          <p className="text-xs text-slate-300 leading-relaxed">{hazard.description}</p>

                          {/* Video Infraction Seek Button & Timestamp Frame Preview */}
                          {isVideoMedia && (
                            <div className="pt-0.5 flex flex-wrap items-center gap-2.5">
                              {hazard.frameImageUrl && (
                                <button
                                  type="button"
                                  onClick={() => handleJumpToTimestamp(hazard.timestampSeconds, hazard.timestamp)}
                                  className="relative rounded-lg overflow-hidden border border-cyan-500/40 hover:border-cyan-400 transition-all shrink-0 cursor-pointer group"
                                  title={`Frame captured at ${hazard.timestamp || formatSecondsToMMSS(hazard.timestampSeconds ?? 0)}`}
                                >
                                  <img
                                    src={hazard.frameImageUrl}
                                    alt={`Frame @ ${hazard.timestamp || formatSecondsToMMSS(hazard.timestampSeconds ?? 0)}`}
                                    className="w-24 h-14 object-cover group-hover:scale-105 transition-transform"
                                  />
                                </button>
                              )}
                              <button
                                onClick={() => handleJumpToTimestamp(hazard.timestampSeconds, hazard.timestamp)}
                                className="inline-flex items-center gap-1.5 text-xs font-mono font-bold bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 px-2.5 py-1 rounded-lg transition-all active:scale-95 cursor-pointer shadow-sm"
                              >
                                <Play className="w-3.5 h-3.5 fill-cyan-400 text-cyan-400" />
                                <span>Rewatch Frame @ {hazard.timestamp || formatSecondsToMMSS(hazard.timestampSeconds ?? 0)}</span>
                              </button>
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
                            <div className="bg-slate-900 p-2.5 rounded-lg text-cyan-300 whitespace-pre-line">
                              <span className="font-bold text-slate-400 block text-[10px]">CORRECTIVE ACTION</span>
                              {hazard.correctiveAction}
                            </div>
                            <div className="bg-slate-900 p-2.5 rounded-lg text-slate-300 whitespace-pre-line">
                              <span className="font-bold text-slate-400 block text-[10px]">REGULATORY CITATIONS & SCOPE</span>
                              <span className="font-semibold text-white">{hazard.oshaReference || '29 CFR 1910 / 1926 General Duty Clause'}</span>
                              {hazard.oshaMissingDetails && (
                                <span className="block text-[10px] text-slate-300 mt-1">{hazard.oshaMissingDetails}</span>
                              )}
                              {hazard.otherAuthorities && (
                                <span className="block text-[10px] text-cyan-300/80 mt-1">{hazard.otherAuthorities}</span>
                              )}
                            </div>
                          </div>

                          {(hazard.verificationNeeded || hazard.verificationCriteria || hazard.interimControls || hazard.evidenceLimitations) && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                              {(hazard.verificationNeeded || hazard.verificationCriteria) && (
                                <div className="bg-slate-900/70 p-2.5 rounded-lg text-amber-200/90 border border-amber-500/20 space-y-1">
                                  <span className="font-bold text-amber-400 block text-[10px]">ONSITE VERIFICATION & DECISION CRITERIA</span>
                                  {hazard.verificationNeeded && <p>{hazard.verificationNeeded}</p>}
                                  {hazard.verificationCriteria && (
                                    <p className="text-[10px] text-amber-100/80">{hazard.verificationCriteria}</p>
                                  )}
                                </div>
                              )}
                              <div className="bg-slate-900/70 p-2.5 rounded-lg text-slate-300 border border-slate-800 space-y-1">
                                {hazard.interimControls && (
                                  <div>
                                    <span className="font-bold text-slate-400 block text-[10px]">INTERIM CONTROLS</span>
                                    <p className="text-[10px]">{hazard.interimControls}</p>
                                  </div>
                                )}
                                {hazard.evidenceLimitations && (
                                  <div>
                                    <span className="font-bold text-slate-400 block text-[10px]">EVIDENCE LIMITATIONS</span>
                                    <p className="text-[10px] text-slate-400">{hazard.evidenceLimitations}</p>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px] text-slate-400">
                            {hazard.category && (
                              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                                Category: {hazard.category}
                              </span>
                            )}
                            {hazard.trainingStatus && (
                              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                                Training: {hazard.trainingStatus}
                              </span>
                            )}
                            {hazard.disposition && (
                              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                                Disposition: {hazard.disposition}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* PPE Compliance Checklist */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  PPE Compliance Checklist
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {analysisResult.ppeChecklist.map((ppe, idx) => (
                    <div key={idx} className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-white">{ppe.item}</span>
                        <p className="text-[10px] text-slate-400">{ppe.notes}</p>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        ppe.status === 'PASSED'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-red-500/20 text-red-300'
                      }`}>
                        {ppe.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recommended Protocol */}
              {analysisResult.recommendedProtocol && (
                <div className="p-3 bg-indigo-950/40 rounded-xl border border-indigo-500/30 text-xs text-indigo-200">
                  <span className="font-bold block text-[10px] uppercase text-indigo-400">Recommended Safety Protocol</span>
                  {analysisResult.recommendedProtocol}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
