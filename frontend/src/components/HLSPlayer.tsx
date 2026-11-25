import React, { useEffect, useRef, useState, useCallback } from 'react';
import Hls from 'hls.js';
import { 
  Play, Pause, Volume2, VolumeX, Maximize, Minimize, 
  RotateCcw, RotateCw, Settings, Check, AlertCircle, Loader2
} from 'lucide-react';

interface HLSPlayerProps {
  src: string; // e.g. "http://localhost:8002/media/hls/lectures/1/master.m3u8" or relative "/media/hls/lectures/1/master.m3u8"
  poster?: string;
  initialTime?: number;
  onProgress?: (currentTime: number, duration: number, isCompleted: boolean) => void;
  onEnded?: () => void;
  title?: string;
}

interface QualityLevel {
  height: number;
  bitrate: number;
  index: number;
  label: string;
}

export const HLSPlayer: React.FC<HLSPlayerProps> = ({
  src,
  poster,
  initialTime = 0,
  onProgress,
  onEnded,
  title
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // States
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [buffered, setBuffered] = useState<number>(0);
  const [volume, setVolume] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [showControls, setShowControls] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [controlsTimeout, setControlsTimeout] = useState<ReturnType<typeof setTimeout> | null>(null);

  // Quality settings
  const [qualityLevels, setQualityLevels] = useState<QualityLevel[]>([]);
  const [currentQuality, setCurrentQuality] = useState<number>(-1); // -1 = Auto
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [activeMenu, setActiveMenu] = useState<'main' | 'speed' | 'quality'>('main');

  // Format full URL if relative
  const getFullMediaUrl = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }
    const backendUrl = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:8002';
    return `${backendUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const streamUrl = getFullMediaUrl(src);
  const posterUrl = poster ? getFullMediaUrl(poster) : undefined;

  // Initialize HLS
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !streamUrl) return;

    setIsLoading(true);
    setErrorMsg(null);

    // Clean up previous HLS instance
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 90,
      });
      hlsRef.current = hls;

      hls.loadSource(streamUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        setIsLoading(false);
        const levels: QualityLevel[] = data.levels.map((lvl, index) => ({
          height: lvl.height,
          bitrate: lvl.bitrate,
          index,
          label: lvl.height ? `${lvl.height}p` : `Stream ${index + 1}`
        }));
        setQualityLevels(levels);

        // Resume playback position if provided
        if (initialTime > 0) {
          video.currentTime = initialTime;
        }
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_, data) => {
        setCurrentQuality(data.level);
      });

      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              console.warn('[HLS] Network error encountered, attempting recovery...');
              hls.startLoad();
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              console.warn('[HLS] Media error encountered, recovering media error...');
              hls.recoverMediaError();
              break;
            default:
              console.error('[HLS] Unrecoverable error:', data);
              setErrorMsg('Unable to load campus video stream. Please check connection or try again.');
              hls.destroy();
              break;
          }
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      // Native Safari / iOS HLS support
      video.src = streamUrl;
      video.addEventListener('loadedmetadata', () => {
        setIsLoading(false);
        if (initialTime > 0) {
          video.currentTime = initialTime;
        }
      });
    } else {
      setErrorMsg('Your browser does not support HLS video streaming.');
      setIsLoading(false);
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [streamUrl]);

  // Periodic progress heartbeat callback
  useEffect(() => {
    if (isPlaying) {
      progressTimerRef.current = setInterval(() => {
        if (videoRef.current && onProgress) {
          const cur = Math.floor(videoRef.current.currentTime);
          const dur = Math.floor(videoRef.current.duration || 0);
          const isDone = dur > 0 && cur >= dur * 0.9;
          onProgress(cur, dur, isDone);
        }
      }, 5000);
    } else {
      if (progressTimerRef.current) {
        clearInterval(progressTimerRef.current);
      }
    }

    return () => {
      if (progressTimerRef.current) {
        clearInterval(progressTimerRef.current);
      }
    };
  }, [isPlaying, onProgress]);

  // Video event handlers
  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    setCurrentTime(video.currentTime);
    setDuration(video.duration || 0);

    // Calculate buffer
    if (video.buffered.length > 0) {
      const bufferedEnd = video.buffered.end(video.buffered.length - 1);
      setBuffered(bufferedEnd);
    }
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = time;
    setCurrentTime(time);
  };

  const skipSeconds = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + seconds));
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    const video = videoRef.current;
    if (!video) return;
    video.volume = val;
    setVolume(val);
    setIsMuted(val === 0);
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    if (isMuted) {
      video.muted = false;
      video.volume = volume || 0.8;
      setIsMuted(false);
    } else {
      video.muted = true;
      setIsMuted(true);
    }
  };

  const handleSpeedChange = (speed: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = speed;
    setPlaybackRate(speed);
    setShowSettings(false);
    setActiveMenu('main');
  };

  const handleQualityChange = (levelIndex: number) => {
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
      setCurrentQuality(levelIndex);
    }
    setShowSettings(false);
    setActiveMenu('main');
  };

  const toggleFullscreen = () => {
    const container = containerRef.current;
    if (!container) return;

    if (!document.fullscreenElement) {
      container.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if typing in an input
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;

      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          e.preventDefault();
          togglePlay();
          break;
        case 'arrowleft':
        case 'j':
          e.preventDefault();
          skipSeconds(-5);
          break;
        case 'arrowright':
        case 'l':
          e.preventDefault();
          skipSeconds(5);
          break;
        case 'm':
          e.preventDefault();
          toggleMute();
          break;
        case 'f':
          e.preventDefault();
          toggleFullscreen();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPlaying, isMuted, volume]);

  // Hide controls on idle
  const handleMouseMove = () => {
    setShowControls(true);
    if (controlsTimeout) clearTimeout(controlsTimeout);
    const timeout = setTimeout(() => {
      if (isPlaying && !showSettings) {
        setShowControls(false);
      }
    }, 3500);
    setControlsTimeout(timeout);
  };

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    if (hrs > 0) {
      return `${hrs}:${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  return (
    <div 
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => isPlaying && !showSettings && setShowControls(false)}
      className="relative w-full aspect-video bg-black rounded-xl overflow-hidden shadow-2xl group select-none flex items-center justify-center"
    >
      {/* HTML5 Video Element */}
      <video
        ref={videoRef}
        poster={posterUrl}
        className="w-full h-full object-contain cursor-pointer"
        onClick={togglePlay}
        onTimeUpdate={handleTimeUpdate}
        onWaiting={() => setIsLoading(true)}
        onPlaying={() => { setIsLoading(false); setIsPlaying(true); }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          if (onEnded) onEnded();
        }}
        playsInline
      />

      {/* Loading Spinner */}
      {isLoading && !errorMsg && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-xs pointer-events-none z-20">
          <Loader2 className="w-12 h-12 text-indigo-400 animate-spin mb-2" />
          <span className="text-xs font-medium text-white/80 tracking-wide">Buffering HLS Stream...</span>
        </div>
      )}

      {/* Error Display */}
      {errorMsg && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/90 p-6 text-center z-30">
          <AlertCircle className="w-12 h-12 text-rose-500 mb-3" />
          <p className="text-sm font-semibold text-white mb-2">{errorMsg}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg shadow-lg transition"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* Big Play / Pause Overlay Icon on Click */}
      {!isPlaying && !isLoading && !errorMsg && (
        <button
          onClick={togglePlay}
          className="absolute w-16 h-16 rounded-full bg-indigo-600/90 hover:bg-indigo-600 text-white flex items-center justify-center shadow-2xl backdrop-blur-sm transition transform hover:scale-110 z-20"
        >
          <Play className="w-7 h-7 ml-1 fill-white" />
        </button>
      )}

      {/* Title Header Bar (Displays on hover) */}
      <div 
        className={`absolute top-0 left-0 right-0 p-4 bg-gradient-to-b from-black/80 via-black/40 to-transparent transition-opacity duration-300 z-20 flex items-center justify-between ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 backdrop-blur-xs">
            Campus Dedicated HLS
          </span>
          {title && <span className="text-xs font-medium text-white/90 truncate max-w-md">{title}</span>}
        </div>
      </div>

      {/* Custom Bottom Control Bar */}
      <div 
        className={`absolute bottom-0 left-0 right-0 px-4 py-3 bg-gradient-to-t from-black/95 via-black/70 to-transparent transition-opacity duration-300 z-20 flex flex-col gap-2 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Timeline / Progress Bar */}
        <div className="relative w-full flex items-center group/scrubber cursor-pointer">
          {/* Buffer Bar */}
          <div 
            className="absolute h-1.5 bg-white/20 rounded-full pointer-events-none"
            style={{ width: `${duration > 0 ? (buffered / duration) * 100 : 0}%` }}
          />
          {/* Played Bar */}
          <div 
            className="absolute h-1.5 bg-indigo-500 rounded-full pointer-events-none transition-all group-hover/scrubber:h-2"
            style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
          />
          {/* Range Slider */}
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            onChange={handleSeek}
            className="w-full h-1.5 opacity-0 cursor-pointer z-10"
          />
        </div>

        {/* Buttons Row */}
        <div className="flex items-center justify-between text-white text-xs">
          {/* Left: Play/Pause, Skip, Volume, Time */}
          <div className="flex items-center gap-3">
            <button
              onClick={togglePlay}
              className="p-1.5 hover:text-indigo-400 transition"
              title={isPlaying ? 'Pause (k)' : 'Play (k)'}
            >
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
            </button>

            <button
              onClick={() => skipSeconds(-5)}
              className="p-1.5 hover:text-indigo-400 transition"
              title="Rewind 5s (j)"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              onClick={() => skipSeconds(5)}
              className="p-1.5 hover:text-indigo-400 transition"
              title="Forward 5s (l)"
            >
              <RotateCw className="w-4 h-4" />
            </button>

            {/* Volume Control */}
            <div className="flex items-center gap-1.5 group/vol">
              <button
                onClick={toggleMute}
                className="p-1.5 hover:text-indigo-400 transition"
                title="Mute (m)"
              >
                {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-16 h-1 bg-white/30 rounded-lg appearance-none cursor-pointer accent-indigo-500 transition-all opacity-80 group-hover/vol:opacity-100"
              />
            </div>

            {/* Time Stamp */}
            <span className="text-[11px] font-mono text-zinc-300 ml-2">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          {/* Right: Quality, Speed Settings, Fullscreen */}
          <div className="flex items-center gap-2 relative">
            {/* Speed indicator pill */}
            <span className="text-[11px] font-semibold text-zinc-400 bg-white/10 px-1.5 py-0.5 rounded">
              {playbackRate}x
            </span>

            {/* Settings Button */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowSettings(!showSettings);
                  setActiveMenu('main');
                }}
                className={`p-1.5 hover:text-indigo-400 transition rounded-md ${
                  showSettings ? 'text-indigo-400 bg-white/10' : ''
                }`}
                title="Settings"
              >
                <Settings className="w-4 h-4" />
              </button>

              {/* Settings Dropdown Popover */}
              {showSettings && (
                <div className="absolute bottom-9 right-0 w-48 bg-zinc-900/95 backdrop-blur-md border border-zinc-800 text-white rounded-xl shadow-2xl p-2 text-xs z-50 animate-in fade-in zoom-in-95 duration-150">
                  {activeMenu === 'main' && (
                    <div className="space-y-1">
                      <button
                        onClick={() => setActiveMenu('speed')}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-zinc-800 transition"
                      >
                        <span className="text-zinc-300">Speed</span>
                        <span className="font-semibold text-indigo-400">{playbackRate}x &rsaquo;</span>
                      </button>

                      <button
                        onClick={() => setActiveMenu('quality')}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-zinc-800 transition"
                      >
                        <span className="text-zinc-300">Quality</span>
                        <span className="font-semibold text-indigo-400">
                          {currentQuality === -1 ? 'Auto' : `${qualityLevels[currentQuality]?.label || 'Auto'}`} &rsaquo;
                        </span>
                      </button>
                    </div>
                  )}

                  {activeMenu === 'speed' && (
                    <div>
                      <button 
                        onClick={() => setActiveMenu('main')}
                        className="text-[10px] text-zinc-400 hover:text-white px-2 py-1 mb-1 block"
                      >
                        &lsaquo; Back
                      </button>
                      <div className="space-y-0.5">
                        {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((s) => (
                          <button
                            key={s}
                            onClick={() => handleSpeedChange(s)}
                            className={`w-full flex items-center justify-between px-3 py-1.5 rounded-md text-xs hover:bg-zinc-800 transition ${
                              playbackRate === s ? 'text-indigo-400 font-bold bg-indigo-500/10' : 'text-zinc-300'
                            }`}
                          >
                            <span>{s}x</span>
                            {playbackRate === s && <Check className="w-3.5 h-3.5" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeMenu === 'quality' && (
                    <div>
                      <button 
                        onClick={() => setActiveMenu('main')}
                        className="text-[10px] text-zinc-400 hover:text-white px-2 py-1 mb-1 block"
                      >
                        &lsaquo; Back
                      </button>
                      <div className="space-y-0.5">
                        <button
                          onClick={() => handleQualityChange(-1)}
                          className={`w-full flex items-center justify-between px-3 py-1.5 rounded-md text-xs hover:bg-zinc-800 transition ${
                            currentQuality === -1 ? 'text-indigo-400 font-bold bg-indigo-500/10' : 'text-zinc-300'
                          }`}
                        >
                          <span>Auto (Adaptive)</span>
                          {currentQuality === -1 && <Check className="w-3.5 h-3.5" />}
                        </button>
                        {qualityLevels.map((lvl) => (
                          <button
                            key={lvl.index}
                            onClick={() => handleQualityChange(lvl.index)}
                            className={`w-full flex items-center justify-between px-3 py-1.5 rounded-md text-xs hover:bg-zinc-800 transition ${
                              currentQuality === lvl.index ? 'text-indigo-400 font-bold bg-indigo-500/10' : 'text-zinc-300'
                            }`}
                          >
                            <span>{lvl.label}</span>
                            {currentQuality === lvl.index && <Check className="w-3.5 h-3.5" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Fullscreen Toggle */}
            <button
              onClick={toggleFullscreen}
              className="p-1.5 hover:text-indigo-400 transition"
              title="Fullscreen (f)"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
