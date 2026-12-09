import React, { useState, useRef } from 'react';
import { 
  Images, 
  Upload, 
  Glasses, 
  FileCheck, 
  Filter, 
  Search, 
  Plus, 
  Trash2, 
  Download, 
  ExternalLink, 
  ShieldCheck, 
  AlertTriangle, 
  Eye, 
  X, 
  Sparkles,
  Camera,
  CheckCircle2,
  FileText,
  FileSpreadsheet,
  Video,
  Play,
  Clock
} from 'lucide-react';
import { GalleryItem, MediaSource, AISafetyAnalysis, NavTab, User } from '../types';
import { downloadPdfReport } from '../utils/pdfGenerator';
import { compressImageFile, extractVideoThumbnail, SAFE_PHOTO_URL, SAFE_VIDEO_URL } from '../utils/galleryUtils';
import { saveVideoBlob, setCachedBlobUrl, uploadMediaToServer } from '../utils/mediaStorage';
import { exportGalleryToExcel } from '../utils/excelGenerator';

interface GalleryTabProps {
  user?: User | null;
  gallery: GalleryItem[];
  onAddGalleryItem: (newItem: GalleryItem) => void;
  onDeleteGalleryItem: (id: string) => void;
  onSelectForAIAnalysis: (item: GalleryItem) => void;
  onNavigateTab: (tab: NavTab) => void;
}

export const GalleryTab: React.FC<GalleryTabProps> = ({
  user,
  gallery,
  onAddGalleryItem,
  onDeleteGalleryItem,
  onSelectForAIAnalysis,
  onNavigateTab,
}) => {
  const [activeFilter, setActiveFilter] = useState<'all' | 'upload' | 'ar_glasses' | 'ai_export' | 'video'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedItem, setSelectedItem] = useState<GalleryItem | null>(null);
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
  const [isUploadOpen, setIsUploadOpen] = useState<boolean>(false);

  // Upload Form State
  const [uploadTitle, setUploadTitle] = useState<string>('');
  const [uploadSource, setUploadSource] = useState<MediaSource>('upload');
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [exportingItemId, setExportingItemId] = useState<string | null>(null);
  const [isExportingAll, setIsExportingAll] = useState<boolean>(false);

  const filteredItems = gallery.filter((item) => {
    const itemUrl = item.url || '';
    const itemTags = Array.isArray(item.tags) ? item.tags : [];
    let matchesFilter = true;
    if (activeFilter === 'video') {
      matchesFilter = item.type === 'video' || itemUrl.includes('.mp4') || itemUrl.includes('video');
    } else if (activeFilter !== 'all') {
      matchesFilter = item.source === activeFilter;
    }

    const matchesSearch =
      (item.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      itemTags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesFilter && matchesSearch;
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const resolvedTitle = uploadTitle.trim() || file.name.replace(/\.[^/.]+$/, '');
      const isVid = file.type.startsWith('video') || Boolean(file.name.match(/\.(mp4|webm|mov|m4v|mkv)$/i));
      if (isVid) {
        const itemId = `gal-${Date.now()}`;
        // Store video binary blob persistently in IndexedDB and upload to GoCSPS Cloud Media server
        await saveVideoBlob(itemId, file);
        const blobUrl = URL.createObjectURL(file);
        setCachedBlobUrl(itemId, blobUrl);
        const serverMediaUrl = await uploadMediaToServer(file, itemId);
        const thumbnail = await extractVideoThumbnail(file);
        const newItem: GalleryItem = {
          id: itemId,
          title: resolvedTitle,
          type: 'video',
          source: uploadSource,
          url: serverMediaUrl || blobUrl,
          thumbnailUrl: thumbnail,
          fallbackUrl: SAFE_VIDEO_URL,
          createdAt: new Date().toISOString(),
          fileSize: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
          tags: ['Uploaded HD Video', 'GoCSPS Mobile'],
        };
        onAddGalleryItem(newItem);
      } else {
        const compressedUrl = await compressImageFile(file);
        const newItem: GalleryItem = {
          id: `gal-${Date.now()}`,
          title: resolvedTitle,
          type: 'photo',
          source: uploadSource,
          url: compressedUrl,
          createdAt: new Date().toISOString(),
          fileSize: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
          tags: ['User Upload Photo', 'GoCSPS Mobile'],
        };
        onAddGalleryItem(newItem);
      }
      setIsUploadOpen(false);
      setUploadTitle('');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const activeFilterLabel =
    activeFilter === 'video'
      ? 'Videos'
      : activeFilter === 'upload'
      ? 'Uploads'
      : activeFilter === 'ar_glasses'
      ? 'AR Glasses'
      : activeFilter === 'ai_export'
      ? 'AI Safety Exports'
      : 'All Media';

  const handleDownloadExcel = async () => {
    if (isExportingAll || filteredItems.length === 0) return;
    setIsExportingAll(true);
    try {
      await exportGalleryToExcel(filteredItems, activeFilterLabel, false);
    } finally {
      setIsExportingAll(false);
    }
  };

  const handleDownloadSingleExcel = async (item: GalleryItem) => {
    if (exportingItemId) return;
    setExportingItemId(item.id);
    try {
      await exportGalleryToExcel([item], item.title, true);
    } finally {
      setExportingItemId(null);
    }
  };

  return (
    <div className="space-y-4 pb-6 animate-fade-in">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 p-4 rounded-2xl border border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Images className="w-5 h-5 text-cyan-400" />
            Safety Gallery & AI Exports
          </h2>
          <p className="text-xs text-slate-400">
            Holds all uploaded media, captured AR glasses frames, and exported AI Safety breakdowns
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleDownloadExcel}
            disabled={isExportingAll || filteredItems.length === 0}
            title={`Download Excel (.xlsx) spreadsheet for ${activeFilterLabel} (${filteredItems.length} items)`}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 shadow-md shadow-emerald-900/30 disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-100" />
            <span>{isExportingAll ? 'Exporting...' : `Download All (.xlsx) (${filteredItems.length})`}</span>
          </button>

          <button
            onClick={() => setIsUploadOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20 transition-all active:scale-95"
          >
            <Plus className="w-4 h-4" />
            Add / Upload
          </button>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs font-semibold overflow-x-auto">
          <button
            onClick={() => setActiveFilter('all')}
            className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition-all ${
              activeFilter === 'all' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All Media ({gallery.length})
          </button>
          <button
            onClick={() => setActiveFilter('video')}
            className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition-all flex items-center gap-1 ${
              activeFilter === 'video' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Video className="w-3.5 h-3.5 text-cyan-300" />
            Videos ({gallery.filter((g) => g.type === 'video' || (g.url || '').includes('.mp4') || (g.url || '').includes('video')).length})
          </button>
          <button
            onClick={() => setActiveFilter('upload')}
            className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition-all flex items-center gap-1 ${
              activeFilter === 'upload' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Uploads ({gallery.filter((g) => g.source === 'upload').length})
          </button>
          <button
            onClick={() => setActiveFilter('ar_glasses')}
            className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition-all flex items-center gap-1 ${
              activeFilter === 'ar_glasses' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Glasses className="w-3.5 h-3.5" />
            AR Glasses ({gallery.filter((g) => g.source === 'ar_glasses').length})
          </button>
          <button
            onClick={() => setActiveFilter('ai_export')}
            className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition-all flex items-center gap-1 ${
              activeFilter === 'ai_export' ? 'bg-amber-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileCheck className="w-3.5 h-3.5" />
            AI Safety Exports ({gallery.filter((g) => g.source === 'ai_export').length})
          </button>
        </div>

        <div className="relative flex-1 max-w-xs">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
          <input
            type="text"
            placeholder="Search gallery..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      {/* Gallery Cards Grid */}
      {filteredItems.length === 0 ? (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <Images className="w-10 h-10 text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-white">No gallery items found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Upload new photos/videos or export AI safety inspection reports from the AI tab to populate your gallery.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredItems.map((item) => {
            const itemUrl = item.url || '';
            const itemTags = Array.isArray(item.tags) ? item.tags : [];
            const isVid =
              item.type === 'video' ||
              itemTags.some((t) => t.toLowerCase().includes('video')) ||
              itemUrl.includes('.mp4') ||
              itemUrl.includes('video') ||
              itemUrl.startsWith('data:video') ||
              itemUrl.startsWith('blob:');

            return (
              <div
                key={item.id}
                onClick={() => setSelectedItem(item)}
                className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden hover:border-slate-700 cursor-pointer transition-all flex flex-col group"
              >
                <div className="relative aspect-video bg-slate-950 overflow-hidden">
                  {isVid ? (
                    <div className="relative w-full h-full">
                      <video
                        src={item.url}
                        poster={item.thumbnailUrl || undefined}
                        muted
                        loop
                        autoPlay
                        playsInline
                        onError={(e) => {
                          const target = e.currentTarget as HTMLVideoElement;
                          if (!target.dataset.fallbackApplied) {
                            target.dataset.fallbackApplied = '1';
                            target.src = SAFE_VIDEO_URL;
                          }
                        }}
                        className="w-full h-full object-cover pointer-events-none"
                      />
                      <div className="absolute inset-0 bg-slate-950/20 flex items-center justify-center">
                        <div className="w-10 h-10 rounded-full bg-slate-900/80 text-cyan-400 flex items-center justify-center border border-cyan-500/40 backdrop-blur-md shadow-lg group-hover:scale-110 transition-transform">
                          <Play className="w-4 h-4 fill-cyan-400 ml-0.5" />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <img
                      src={item.url || SAFE_PHOTO_URL}
                      alt={item.title}
                      onError={(e) => {
                        const target = e.currentTarget as HTMLImageElement;
                        if (!target.dataset.fallbackApplied) {
                          target.dataset.fallbackApplied = '1';
                          target.src = SAFE_PHOTO_URL;
                        }
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-all duration-300"
                    />
                  )}

                  {/* Badges on Top of Image */}
                  <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md backdrop-blur-md shadow border ${
                      item.source === 'ar_glasses'
                        ? 'bg-cyan-950/80 text-cyan-300 border-cyan-500/40'
                        : item.source === 'ai_export'
                        ? 'bg-amber-950/80 text-amber-300 border-amber-500/40'
                        : 'bg-slate-950/80 text-slate-300 border-slate-700'
                    }`}>
                      {item.source === 'ar_glasses' ? 'AR Glasses' : item.source === 'ai_export' ? 'AI Export' : 'User Upload'}
                    </span>
                    {isVid && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md backdrop-blur-md shadow border bg-indigo-950/80 text-indigo-300 border-indigo-500/40 flex items-center gap-1">
                        <Video className="w-3 h-3" /> Video
                      </span>
                    )}
                  </div>

                  {item.safetyScore !== undefined && (
                    <div className="absolute top-2.5 right-2.5 bg-slate-950/90 backdrop-blur-md px-2 py-0.5 rounded-md border border-slate-700 flex items-center gap-1 text-[10px] font-bold">
                      <ShieldCheck className="w-3 h-3 text-emerald-400" />
                      <span className={item.safetyScore >= 80 ? 'text-emerald-400' : 'text-amber-400'}>
                        {item.safetyScore}%
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold text-xs text-white group-hover:text-cyan-300 transition-all truncate">
                      {item.title}
                    </h3>
                    <p className="text-[10px] text-slate-400 line-clamp-2 mt-1">
                      {item.analysisData?.summary || 'Captured media file in GoCSPS safety vault.'}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span className="shrink-0">{new Date(item.createdAt).toLocaleDateString()}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadSingleExcel(item);
                        }}
                        disabled={exportingItemId === item.id}
                        title={`Download ${item.title} as Excel (.xlsx)`}
                        className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 font-semibold flex items-center gap-1 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                      >
                        <FileSpreadsheet className="w-3 h-3" />
                        <span>{exportingItemId === item.id ? 'Exporting...' : 'Download .xlsx'}</span>
                      </button>
                      <div className="flex items-center gap-1 text-cyan-400 font-semibold group-hover:underline">
                        <span>Inspect Details</span>
                        <Eye className="w-3 h-3" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Modal */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center gap-2 border-b border-slate-800 pb-3 min-w-0">
              <h3 className="font-bold text-sm text-white flex items-center gap-2 min-w-0 truncate">
                <Upload className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                <span className="truncate">Upload Safety Photo or Video</span>
              </h3>
              <button 
                onClick={() => setIsUploadOpen(false)} 
                aria-label="Close modal"
                className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex-shrink-0 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Source</label>
                <select
                  value={uploadSource}
                  onChange={(e) => setUploadSource(e.target.value as MediaSource)}
                  disabled={isUploading}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="upload">User Upload</option>
                  <option value="ar_glasses">AR Glasses</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Title (Optional)</label>
                <input
                  type="text"
                  placeholder="Defaults to selected file name"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  disabled={isUploading}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Select Local File (Photo or Video)</label>
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleFileUpload}
                  disabled={isUploading}
                  className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-cyan-600 file:text-white hover:file:bg-cyan-500 cursor-pointer disabled:opacity-50"
                />
                {isUploading && (
                  <p className="text-[11px] text-cyan-400 mt-1.5 animate-pulse">
                    Processing and uploading media...
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Item Detail View Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3 min-w-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <FileText className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                <h3 className="font-bold text-sm text-white truncate" title={selectedItem.title}>{selectedItem.title}</h3>
              </div>
              <button
                onClick={() => setSelectedItem(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/50 flex-shrink-0 transition-colors cursor-pointer shadow-sm"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4 flex-1">
              <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 aspect-video flex items-center justify-center group">
                {selectedItem.type === 'video' ||
                (selectedItem.tags || []).some((t) => t.toLowerCase().includes('video')) ||
                (selectedItem.url || '').includes('.mp4') ||
                (selectedItem.url || '').includes('video') ||
                (selectedItem.url || '').startsWith('data:video') ||
                (selectedItem.url || '').startsWith('blob:') ? (
                  <video
                    ref={videoRef}
                    key={selectedItem.id}
                    src={selectedItem.url}
                    poster={selectedItem.thumbnailUrl || undefined}
                    controls
                    autoPlay
                    loop
                    playsInline
                    onError={(e) => {
                      const target = e.currentTarget as HTMLVideoElement;
                      if (!target.dataset.fallbackApplied) {
                        target.dataset.fallbackApplied = '1';
                        target.src = SAFE_VIDEO_URL;
                      }
                    }}
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <img 
                    src={selectedItem.url || SAFE_PHOTO_URL} 
                    alt={selectedItem.title} 
                    onError={(e) => {
                      const target = e.currentTarget as HTMLImageElement;
                      if (!target.dataset.fallbackApplied) {
                        target.dataset.fallbackApplied = '1';
                        target.src = SAFE_PHOTO_URL;
                      }
                    }}
                    className="w-full h-full object-contain" 
                  />
                )}

                {/* Seeking Toast */}
                {jumpToast && (
                  <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-cyan-950/90 text-cyan-300 border border-cyan-500/50 px-3 py-1.5 rounded-full text-[11px] font-mono font-bold flex items-center gap-1.5 shadow-xl backdrop-blur-md animate-fade-in z-20">
                    <Play className="w-3.5 h-3.5 fill-cyan-400 text-cyan-400 animate-pulse" />
                    {jumpToast}
                  </div>
                )}
              </div>

              {/* Infraction Timeline Bar if Video has hazards */}
              {(selectedItem.type === 'video' || (selectedItem.tags || []).some((t) => t.toLowerCase().includes('video'))) &&
                (selectedItem.analysisData?.detectedHazards?.length || 0) > 0 && (
                  <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold uppercase">
                      <span className="flex items-center gap-1 text-cyan-400">
                        <Clock className="w-3.5 h-3.5" /> Infraction Timestamps
                      </span>
                      <span className="text-[10px] text-slate-500">Click marker to seek video</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(selectedItem.analysisData?.detectedHazards || []).map((h, i) => {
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
                            <span className="font-sans font-normal truncate max-w-[120px]">({h.title})</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* AI Safety Breakdown Details if present */}
              {selectedItem.analysisData ? (
                <div className="space-y-3 bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <h4 className="font-bold text-xs text-cyan-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      AI Safety Inspector Findings
                    </h4>
                    <span className="text-xs font-extrabold text-emerald-400">
                      Score: {selectedItem.analysisData.safetyScore ?? 0}% ({selectedItem.analysisData.riskLevel || 'MODERATE'})
                    </span>
                  </div>

                  <p className="text-xs text-slate-300">{selectedItem.analysisData.summary || ''}</p>

                  {/* Hazards List */}
                  <div className="space-y-1.5 pt-1">
                    <span className="text-[11px] font-bold text-slate-400 uppercase">Hazards & OSHA Violations</span>
                    {(selectedItem.analysisData.detectedHazards || []).map((h, idx) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs space-y-1.5">
                        <div className="flex justify-between font-bold text-amber-300">
                          <span>{h.title}</span>
                          <span className="text-[9px] bg-amber-500/20 px-1.5 py-0.2 rounded">{h.severity}</span>
                        </div>
                        <p className="text-[11px] text-slate-300">{h.description}</p>
                        
                        {(selectedItem.type === 'video' || (selectedItem.tags || []).some((t) => t.toLowerCase().includes('video'))) && (
                          <div className="flex flex-wrap items-center gap-2">
                            {h.frameImageUrl && (
                              <button
                                type="button"
                                onClick={() => handleJumpToTimestamp(h.timestampSeconds, h.timestamp)}
                                className="rounded-lg overflow-hidden border border-cyan-500/40 hover:border-cyan-400 transition-all shrink-0 cursor-pointer"
                                title={`Frame @ ${h.timestamp || formatSecondsToMMSS(h.timestampSeconds ?? 0)}`}
                              >
                                <img
                                  src={h.frameImageUrl}
                                  alt={`Frame @ ${h.timestamp || formatSecondsToMMSS(h.timestampSeconds ?? 0)}`}
                                  className="w-20 h-12 object-cover"
                                />
                              </button>
                            )}
                            <button
                              onClick={() => handleJumpToTimestamp(h.timestampSeconds, h.timestamp)}
                              className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-500/30 px-2.5 py-1 rounded-lg transition-all active:scale-95 cursor-pointer"
                            >
                              <Play className="w-3 h-3 fill-cyan-400 text-cyan-400" />
                              <span>Rewatch Frame @ {h.timestamp || formatSecondsToMMSS(h.timestampSeconds ?? 0)}</span>
                            </button>
                          </div>
                        )}

                        <div className="text-[10px] text-cyan-400 font-mono">Fix: {h.correctiveAction}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 text-center space-y-2">
                  <p className="text-xs text-slate-400">This media item has not been analyzed by AI yet.</p>
                  <button
                    onClick={() => {
                      const itemToAnalyze = selectedItem;
                      setSelectedItem(null);
                      onSelectForAIAnalysis(itemToAnalyze);
                      onNavigateTab('ai');
                    }}
                    className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition-all flex items-center justify-center gap-1.5 mx-auto"
                  >
                    <Sparkles className="w-4 h-4" />
                    Run Gemini AI Safety Scan
                  </button>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="p-3 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                onClick={() => {
                  onDeleteGalleryItem(selectedItem.id);
                  setSelectedItem(null);
                }}
                className="px-3 py-1.5 rounded-xl text-red-400 hover:bg-red-500/10 border border-red-500/30 font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleDownloadSingleExcel(selectedItem)}
                  disabled={exportingItemId === selectedItem.id}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>{exportingItemId === selectedItem.id ? 'Exporting...' : 'Download .xlsx'}</span>
                </button>

                {selectedItem.analysisData ? (
                  <button
                    onClick={() => downloadPdfReport(selectedItem, user)}
                    className="px-4 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold flex items-center gap-1.5 shadow transition-all active:scale-95 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export PDF Report
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      const itemToAnalyze = selectedItem;
                      setSelectedItem(null);
                      onSelectForAIAnalysis(itemToAnalyze);
                      onNavigateTab('ai');
                    }}
                    className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-bold flex items-center gap-1.5 shadow transition-all active:scale-95 cursor-pointer text-xs"
                    title="Run through Gemini AI Inspector first to unlock PDF export"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                    <span>Run AI Inspector to Export PDF</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
