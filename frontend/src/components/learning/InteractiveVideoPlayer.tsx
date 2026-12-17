import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Play, Pause, Volume2, VolumeX, Maximize, RotateCcw, 
  Settings, Bot, HelpCircle, BarChart2, Compass, 
  ChevronRight, FastForward, CheckCircle2, AlertCircle, Coins, Mic,
  Captions, CaptionsOff, Check 
} from 'lucide-react';
import { Interaction, Lesson, syncLearningProgress } from '../../services/interactiveApi';
import { InteractionOverlay } from './InteractionOverlay';
import { VoiceAiTutorOverlay } from './VoiceAiTutorOverlay';
const resolveAssetUrl = (path?: string | null): string => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('blob:') || path.startsWith('data:')) {
    return path;
  }
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (typeof window !== 'undefined') {
    if (!window.location.port || window.location.port === '80' || window.location.port === '443') {
      return `${window.location.origin}/lms-media${clean}`;
    }
    return `http://${window.location.hostname}:8002${clean}`;
  }
  return `http://localhost:8002${clean}`;
};

interface InteractiveVideoPlayerProps {
  lesson: Lesson;
  interactions: Interaction[];
  initialPositionMs?: number;
  seekToTimestampMs?: number | null;
  seekNonce?: number;
  onProgressUpdate?: (percentage: number, isCompleted: boolean) => void;
  onDurationChange?: (durationSeconds: number) => void;
  onTimeUpdate?: (currentTimeMs: number) => void;
  onInteractionCompleted?: (interactionId: number, isCorrect: boolean | null, score: number) => void;
  isStudentView?: boolean;
}

export const InteractiveVideoPlayer: React.FC<InteractiveVideoPlayerProps> = ({
  lesson,
  interactions = [],
  initialPositionMs = 0,
  seekToTimestampMs = null,
  seekNonce = 0,
  onProgressUpdate,
  onDurationChange,
  onTimeUpdate,
  onInteractionCompleted,
  isStudentView = false
}) => {
  const onTimeUpdateRef = useRef(onTimeUpdate);
  onTimeUpdateRef.current = onTimeUpdate;
  const onProgressUpdateRef = useRef(onProgressUpdate);
  onProgressUpdateRef.current = onProgressUpdate;
  const onDurationChangeRef = useRef(onDurationChange);
  onDurationChangeRef.current = onDurationChange;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeMs, setCurrentTimeMs] = useState(initialPositionMs);
  const [durationSec, setDurationSec] = useState(lesson.duration_seconds || 0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isYtReady, setIsYtReady] = useState(false);

  // Closed Captions / Subtitles State (Default: CLOSED / OFF)
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const captionsEnabledRef = useRef<boolean>(false);
  captionsEnabledRef.current = captionsEnabled;
  const [availableCaptionTracks, setAvailableCaptionTracks] = useState<any[]>([]);
  const [selectedCaptionTrack, setSelectedCaptionTrack] = useState<string>('');
  const [showCaptionsMenu, setShowCaptionsMenu] = useState(false);
  const captionsMenuRef = useRef<HTMLDivElement | null>(null);
  
  // Realtime Local Interactions State
  const [localInteractions, setLocalInteractions] = useState<Interaction[]>(interactions);
  const localInteractionsRef = useRef<Interaction[]>(localInteractions);
  localInteractionsRef.current = localInteractions;

  useEffect(() => {
    setLocalInteractions(prev => {
      if (!prev || prev.length === 0) {
        localInteractionsRef.current = interactions;
        return interactions;
      }
      const merged = interactions.map(item => {
        const existing = prev.find(p => p.id === item.id);
        if (!item.student_response && existing?.student_response) {
          return { ...item, student_response: existing.student_response };
        }
        return item;
      });
      localInteractionsRef.current = merged;
      return merged;
    });
  }, [interactions]);

  // Interactive Overlays
  const [activeInteraction, setActiveInteraction] = useState<Interaction | null>(null);
  const [triggeredInteractions, setTriggeredInteractions] = useState<Set<number>>(new Set());
  const [isVoiceTutorOpen, setIsVoiceTutorOpen] = useState(false);
  const [hoveredMarker, setHoveredMarker] = useState<Interaction | null>(null);
  const [aiCredits, setAiCredits] = useState<number | null>(null);

  // Check if checkpoints should be hidden for student suspense
  const isSuspense = lesson.show_checkpoints_to_students === false || (lesson.show_checkpoints_to_students as any) === 0 || (lesson.show_checkpoints_to_students as any) === '0';
  const shouldHideCheckpoints = Boolean(isStudentView && isSuspense);

  const handleInteractionResponseSubmitted = (interactionId: number, isCorrect: boolean | null, score: number, responseData: any) => {
    setLocalInteractions(prev => prev.map(item => {
      if (item.id === interactionId) {
        return {
          ...item,
          student_response: {
            response: responseData,
            is_correct: isCorrect,
            score: score
          }
        };
      }
      return item;
    }));
    setActiveInteraction(prev => (prev && prev.id === interactionId ? {
      ...prev,
      student_response: {
        response: responseData,
        is_correct: isCorrect,
        score: score
      }
    } : prev));
    onInteractionCompleted?.(interactionId, isCorrect, score);
  };

  const openVoiceTutor = useCallback(() => {
    if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
      try { ytPlayerRef.current.pauseVideo(); } catch (e) {}
    }
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    setIsPlaying(false);
    setIsVoiceTutorOpen(true);
  }, []);

  const resumeFromVoiceTutor = useCallback(() => {
    setIsVoiceTutorOpen(false);
    if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
      try { ytPlayerRef.current.playVideo(); } catch (e) {}
      setIsPlaying(true);
    } else if (videoRef.current) {
      videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  }, []);

  // Close Captions Menu on Click Outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (captionsMenuRef.current && !captionsMenuRef.current.contains(e.target as Node)) {
        setShowCaptionsMenu(false);
      }
    };
    if (showCaptionsMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showCaptionsMenu]);

  // Sync Progress Throttle & Linear Watch Frontier
  const lastSyncRef = useRef<number>(0);
  const initialMaxWatchedMs = Math.max(
    initialPositionMs || 0,
    lesson.my_max_watched_ms || 0,
    (lesson as any).student_progress?.max_watched_ms || 0
  );
  const maxWatchedMsRef = useRef<number>(initialMaxWatchedMs);
  const lastObservedPlaybackMsRef = useRef<number>(initialPositionMs || 0);
  const playbackRateRef = useRef<number>(playbackRate);
  playbackRateRef.current = playbackRate;
  const activeInteractionRef = useRef<Interaction | null>(null);
  activeInteractionRef.current = activeInteraction;

  const [seekGuardNotice, setSeekGuardNotice] = useState<string | null>(null);
  const seekNoticeTimeoutRef = useRef<number | null>(null);

  const notifySeekBlocked = useCallback((msg: string) => {
    setSeekGuardNotice(msg);
    if (seekNoticeTimeoutRef.current) {
      window.clearTimeout(seekNoticeTimeoutRef.current);
    }
    seekNoticeTimeoutRef.current = window.setTimeout(() => {
      setSeekGuardNotice(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (seekNoticeTimeoutRef.current) {
        window.clearTimeout(seekNoticeTimeoutRef.current);
      }
    };
  }, []);

  // Watch Time & Automated Attendance Tracking
  const initialWatchSec = lesson.my_watch_time_seconds || (lesson as any).student_progress?.watch_time_seconds || 0;
  const initialAttMarked = Boolean(lesson.my_attendance_marked || (lesson as any).student_progress?.attendance_marked);

  const [watchTimeSeconds, setWatchTimeSeconds] = useState<number>(initialWatchSec);
  const watchTimeSecondsRef = useRef<number>(initialWatchSec);
  const [attendanceMarked, setAttendanceMarked] = useState<boolean>(initialAttMarked);
  const attendanceMarkedRef = useRef<boolean>(initialAttMarked);
  const isPlayingRef = useRef<boolean>(false);
  isPlayingRef.current = isPlaying;
  const [showAttendanceCelebration, setShowAttendanceCelebration] = useState(false);

  // Format MM:SS
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Helper for YouTube links
  const getYouTubeId = (url?: string, explicitId?: string) => {
    if (explicitId && /^[a-zA-Z0-9_-]{11}$/.test(explicitId.trim())) return explicitId.trim();
    if (!url) return null;
    if (/^[a-zA-Z0-9_-]{11}$/.test(url.trim())) return url.trim();
    const match = url.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i);
    return match ? match[1] : null;
  };

  const ytId = getYouTubeId(lesson.video_url, lesson.youtube_video_id);

  // Resolve video URL
  const getVideoSrc = (url: string) => {
    if (!url) return '';
    if (url.startsWith('blob:')) return url;
    return resolveAssetUrl(url) || url;
  };

  // Helper to sync caption options from YouTube Player & close auto-captions by default
  const syncYtCaptions = (player: any) => {
    try {
      if (typeof player.getOption === 'function') {
        const tracks = player.getOption('captions', 'tracklist') || player.getOption('cc', 'tracklist') || [];
        if (Array.isArray(tracks) && tracks.length > 0) {
          setAvailableCaptionTracks(tracks);
        }
      }
      // Force auto-captions to stay closed unless user explicitly enabled them
      if (!captionsEnabledRef.current) {
        if (typeof player.unloadModule === 'function') {
          player.unloadModule('captions');
          player.unloadModule('cc');
        }
        if (typeof player.setOption === 'function') {
          player.setOption('captions', 'track', {});
          player.setOption('cc', 'track', {});
        }
      }
    } catch (e) {}
  };

  // ============================================================
  // YouTube IFrame API Initialization (Hiding Native YouTube Controls)
  // ============================================================
  useEffect(() => {
    if (!ytId) return;

    let isMounted = true;

    const createYtPlayer = () => {
      if (!isMounted || !ytContainerRef.current) return;
      if (!(window as any).YT || !(window as any).YT.Player) return;

      try {
        if (ytPlayerRef.current && typeof ytPlayerRef.current.destroy === 'function') {
          ytPlayerRef.current.destroy();
        }
      } catch (e) {}

      ytPlayerRef.current = new (window as any).YT.Player(ytContainerRef.current, {
        videoId: ytId,
        playerVars: {
          playsinline: 1,
          rel: 0,
          modestbranding: 1,
          enablejsapi: 1,
          origin: window.location.origin,
          controls: 0,        // HIDE native YouTube controls & timeline
          disablekb: 1,       // Disable YouTube keyboard shortcuts to use our unified controls
          fs: 0,              // Hide native fullscreen
          iv_load_policy: 3,  // Hide annotations
          showinfo: 0,
          autohide: 1,
          cc_load_policy: 0
        },
        events: {
          onReady: (event: any) => {
            if (!isMounted) return;
            setIsYtReady(true);
            const dur = event.target.getDuration();
            if (dur && dur > 0) {
              setDurationSec(dur);
              onDurationChangeRef.current?.(dur);
            }
            if (initialPositionMs > 0) {
              event.target.seekTo(initialPositionMs / 1000, true);
              onTimeUpdateRef.current?.(initialPositionMs);
            }
            syncYtCaptions(event.target);
          },
          onApiChange: (event: any) => {
            if (!isMounted) return;
            syncYtCaptions(event.target);
          },
          onStateChange: (event: any) => {
            if (!isMounted) return;
            // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
            if (event.data === 1) {
              // Ensure auto-captions remain closed when video begins playing
              if (!captionsEnabledRef.current) {
                try {
                  event.target.unloadModule('captions');
                  event.target.unloadModule('cc');
                  event.target.setOption('captions', 'track', {});
                  event.target.setOption('cc', 'track', {});
                } catch (e) {}
              }

              // If an active interaction checkpoint is showing, IMMEDIATELY pause and prevent playback!
              if (activeInteractionRef.current && activeInteractionRef.current.pause_on_trigger) {
                try { event.target.pauseVideo(); } catch (e) {}
                setIsPlaying(false);
                return;
              }
              setIsPlaying(true);
            } else if (event.data === 2 || event.data === 0) {
              setIsPlaying(false);
              try {
                const sec = event.target.getCurrentTime() || 0;
                const ms = Math.floor(sec * 1000);
                setCurrentTimeMs(ms);
                onTimeUpdateRef.current?.(ms);
              } catch (e) {}
            }
            if (isStudentView && event.data === 0) {
              const currentWatchSec = Math.floor(watchTimeSecondsRef.current);
              const thresholdSec = lesson.attendance_threshold_seconds || 0;
              const minWatchRequiredSec = thresholdSec > 0 ? thresholdSec : Math.floor((durationSec || 0) * 0.8);
              const isWatchTimeMet = durationSec > 0 ? (currentWatchSec >= minWatchRequiredSec) : true;
              const hasUnansweredRequiredCheckpoints = (localInteractionsRef.current || []).some(
                (inter) => inter.status === 'active' && inter.is_required && !inter.student_response
              );
              const canMarkComplete = isWatchTimeMet && !hasUnansweredRequiredCheckpoints;
              const completionPct = durationSec > 0 ? Math.min(100, Math.round((currentWatchSec / durationSec) * 100)) : 0;

              syncLearningProgress({
                lesson_id: lesson.id,
                last_watched_ms: currentTimeMs,
                max_watched_ms: maxWatchedMsRef.current,
                duration_ms: Math.floor((durationSec || 0) * 1000),
                watch_time_seconds: currentWatchSec,
                completion_percentage: canMarkComplete ? 100 : completionPct,
                is_completed: canMarkComplete
              }).then(res => {
                if (res.data?.data?.attendance_marked && !attendanceMarkedRef.current) {
                  attendanceMarkedRef.current = true;
                  setAttendanceMarked(true);
                  setShowAttendanceCelebration(true);
                }
              }).catch(console.warn);

              if (onProgressUpdateRef.current) {
                onProgressUpdateRef.current(canMarkComplete ? 100 : completionPct, canMarkComplete);
              }
            }
          }
        }
      });
    };

    if (!(window as any).YT) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag);

      const prevOnReady = (window as any).onYouTubeIframeAPIReady;
      (window as any).onYouTubeIframeAPIReady = () => {
        if (prevOnReady) prevOnReady();
        createYtPlayer();
      };
    } else if ((window as any).YT && (window as any).YT.Player) {
      createYtPlayer();
    } else if (typeof (window as any).YT.ready === 'function') {
      (window as any).YT.ready(() => createYtPlayer());
    } else {
      const waitYt = setInterval(() => {
        if ((window as any).YT?.Player) {
          clearInterval(waitYt);
          createYtPlayer();
        }
      }, 100);
      return () => {
        isMounted = false;
        clearInterval(waitYt);
      };
    }

    return () => {
      isMounted = false;
      try {
        if (ytPlayerRef.current && typeof ytPlayerRef.current.destroy === 'function') {
          ytPlayerRef.current.destroy();
        }
      } catch (e) {}
    };
  }, [ytId]);

  // ============================================================
  // Checkpoint Triggering & Time Polling (Runs for both YouTube & HTML5)
  // ============================================================
  useEffect(() => {
    const interval = setInterval(() => {
      let currentMs = 0;

      // 1. Read current time from YouTube Player
      if (ytId && ytPlayerRef.current && typeof ytPlayerRef.current.getCurrentTime === 'function') {
        try {
          const state = ytPlayerRef.current.getPlayerState();
          if (state === 1) {
            setIsPlaying(true);
          } else if (state === 2 || state === 0) {
            setIsPlaying(false);
          }

          const sec = ytPlayerRef.current.getCurrentTime() || 0;
          currentMs = Math.floor(sec * 1000);
          setCurrentTimeMs(currentMs);

          const dur = ytPlayerRef.current.getDuration();
          if (dur && dur > 0 && dur !== durationSec) {
            setDurationSec(dur);
            onDurationChangeRef.current?.(dur);
          }
        } catch (e) {}
      } 
      // 2. Or read from HTML5 video element
      else if (videoRef.current) {
        currentMs = Math.floor(videoRef.current.currentTime * 1000);
        setCurrentTimeMs(currentMs);
        const dur = videoRef.current.duration;
        if (dur && dur > 0 && dur !== durationSec) {
          setDurationSec(dur);
          onDurationChangeRef.current?.(dur);
        }
      }

      if (currentMs >= 0) {
        onTimeUpdateRef.current?.(currentMs);
      }

      if (currentMs <= 0) return;

      const prevObservedMs = lastObservedPlaybackMsRef.current;
      const deltaMs = currentMs - prevObservedMs;
      lastObservedPlaybackMsRef.current = currentMs;

      if (isStudentView) {
        // Advance maxWatchedMs only on continuous playback (prevent jump/seek inflation)
        const maxStepMs = Math.max(2500, Math.ceil(playbackRateRef.current * 1500));
        if (deltaMs >= 0 && deltaMs <= maxStepMs && currentMs > maxWatchedMsRef.current) {
          maxWatchedMsRef.current = currentMs;
        }
      } else if (currentMs > maxWatchedMsRef.current) {
        maxWatchedMsRef.current = currentMs;
      }

      // If active interaction modal is already showing and pause is required, ensure video stays paused!
      const currentActive = activeInteractionRef.current;
      const isCurrentActivePauseRequired = currentActive ? (
        currentActive.pause_on_trigger !== false &&
        (currentActive.pause_on_trigger as any) !== 0 &&
        (currentActive.pause_on_trigger as any) !== '0'
      ) : false;

      if (currentActive && isCurrentActivePauseRequired) {
        if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
          try { ytPlayerRef.current.pauseVideo(); } catch (e) {}
        }
        if (videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
        }
        return;
      }

      const currentList = localInteractionsRef.current || [];

      // If user rewound/seeked back before an un-submitted checkpoint, allow it to trigger again
      setTriggeredInteractions(prev => {
        let changed = false;
        const nextSet = new Set(prev);
        for (const inter of currentList) {
          if (currentMs < inter.timestamp_ms - 1000 && nextSet.has(inter.id) && !inter.student_response) {
            nextSet.delete(inter.id);
            changed = true;
          }
        }
        return changed ? nextSet : prev;
      });

      // Check all active interactions for timestamp checkpoint match
      for (const inter of currentList) {
        const isPauseRequired = inter.pause_on_trigger !== false &&
          (inter.pause_on_trigger as any) !== 0 &&
          (inter.pause_on_trigger as any) !== '0';

        if (
          inter.status === 'active' &&
          !inter.student_response &&
          !triggeredInteractions.has(inter.id) &&
          currentMs >= inter.timestamp_ms - 250 &&
          currentMs <= inter.timestamp_ms + 1800
        ) {
          // AUTO-PAUSE VIDEO AT CHECKPOINT!
          if (isPauseRequired) {
            if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
              try { ytPlayerRef.current.pauseVideo(); } catch (e) {}
            }
            if (videoRef.current) {
              videoRef.current.pause();
            }
            setIsPlaying(false);
          }
          
          setActiveInteraction(inter);
          setTriggeredInteractions(prev => new Set(prev).add(inter.id));
          break;
        }
      }

      // Accumulate active playback watch time when playing
      if (isPlayingRef.current && !activeInteractionRef.current) {
        watchTimeSecondsRef.current += 0.25;
        const curSec = Math.floor(watchTimeSecondsRef.current);
        setWatchTimeSeconds(curSec);
      }

      // Telemetry progress sync (throttled every 5 seconds for student view)
      const now = Date.now();
      if (isStudentView && now - lastSyncRef.current > 5000 && durationSec > 0) {
        lastSyncRef.current = now;
        const currentWatchSec = Math.floor(watchTimeSecondsRef.current);
        const thresholdSec = lesson.attendance_threshold_seconds || 0;
        const minWatchRequiredSec = thresholdSec > 0 ? thresholdSec : Math.floor((durationSec || 0) * 0.8);
        const isWatchTimeMet = durationSec > 0 ? (currentWatchSec >= minWatchRequiredSec) : true;
        const hasUnansweredRequiredCheckpoints = (localInteractionsRef.current || []).some(
          (inter) => inter.status === 'active' && inter.is_required && !inter.student_response
        );
        const isCompleted = isWatchTimeMet && !hasUnansweredRequiredCheckpoints;
        const completionPct = durationSec > 0 ? Math.min(100, Math.round((currentWatchSec / durationSec) * 100)) : 0;
        
        syncLearningProgress({
          lesson_id: lesson.id,
          last_watched_ms: currentMs,
          max_watched_ms: maxWatchedMsRef.current,
          duration_ms: Math.floor((durationSec || 0) * 1000),
          watch_time_seconds: currentWatchSec,
          completion_percentage: isCompleted ? 100 : completionPct,
          is_completed: isCompleted
        }).then(res => {
          if (res.data?.data?.attendance_marked && !attendanceMarkedRef.current) {
            attendanceMarkedRef.current = true;
            setAttendanceMarked(true);
            setShowAttendanceCelebration(true);
          }
        }).catch(err => console.warn('Progress sync warning:', err));

        if (onProgressUpdateRef.current) {
          onProgressUpdateRef.current(isCompleted ? 100 : completionPct, isCompleted);
        }
      }

    }, 250);

    return () => clearInterval(interval);
  }, [interactions, triggeredInteractions, durationSec, lesson.id, ytId]);

  // Captions / Subtitles Control Handlers
  const toggleCaptions = useCallback(() => {
    setCaptionsEnabled(prev => {
      const next = !prev;
      if (ytPlayerRef.current) {
        try {
          if (next) {
            if (typeof ytPlayerRef.current.loadModule === 'function') {
              ytPlayerRef.current.loadModule('captions');
              ytPlayerRef.current.loadModule('cc');
            }
            if (typeof ytPlayerRef.current.setOption === 'function') {
              ytPlayerRef.current.setOption('captions', 'fontSize', 1);
              ytPlayerRef.current.setOption('captions', 'reload', true);
              const tracks = (ytPlayerRef.current.getOption && (ytPlayerRef.current.getOption('captions', 'tracklist') || ytPlayerRef.current.getOption('cc', 'tracklist'))) || [];
              if (selectedCaptionTrack) {
                ytPlayerRef.current.setOption('captions', 'track', { languageCode: selectedCaptionTrack });
              } else if (tracks && tracks.length > 0) {
                ytPlayerRef.current.setOption('captions', 'track', tracks[0]);
                setSelectedCaptionTrack(tracks[0].languageCode);
              } else {
                ytPlayerRef.current.setOption('captions', 'track', { languageCode: 'en' });
              }
            }
          } else {
            if (typeof ytPlayerRef.current.unloadModule === 'function') {
              ytPlayerRef.current.unloadModule('captions');
              ytPlayerRef.current.unloadModule('cc');
            }
            if (typeof ytPlayerRef.current.setOption === 'function') {
              ytPlayerRef.current.setOption('captions', 'track', {});
              ytPlayerRef.current.setOption('cc', 'track', {});
              ytPlayerRef.current.setOption('captions', 'fontSize', -1);
            }
          }
        } catch (e) {
          console.warn('Captions toggle error:', e);
        }
      }

      if (videoRef.current && videoRef.current.textTracks) {
        for (let i = 0; i < videoRef.current.textTracks.length; i++) {
          videoRef.current.textTracks[i].mode = next ? 'showing' : 'hidden';
        }
      }

      return next;
    });
  }, [selectedCaptionTrack]);

  const turnOffCaptions = useCallback(() => {
    setCaptionsEnabled(false);
    setShowCaptionsMenu(false);
    if (ytPlayerRef.current) {
      try {
        if (typeof ytPlayerRef.current.unloadModule === 'function') {
          ytPlayerRef.current.unloadModule('captions');
          ytPlayerRef.current.unloadModule('cc');
        }
        if (typeof ytPlayerRef.current.setOption === 'function') {
          ytPlayerRef.current.setOption('captions', 'track', {});
          ytPlayerRef.current.setOption('cc', 'track', {});
          ytPlayerRef.current.setOption('captions', 'fontSize', -1);
        }
      } catch (e) {}
    }
    if (videoRef.current && videoRef.current.textTracks) {
      for (let i = 0; i < videoRef.current.textTracks.length; i++) {
        videoRef.current.textTracks[i].mode = 'hidden';
      }
    }
  }, []);

  const selectCaptionTrack = useCallback((track: any) => {
    const langCode = typeof track === 'string' ? track : track.languageCode;
    setSelectedCaptionTrack(langCode);
    setCaptionsEnabled(true);
    setShowCaptionsMenu(false);

    if (ytPlayerRef.current) {
      try {
        if (typeof ytPlayerRef.current.loadModule === 'function') {
          ytPlayerRef.current.loadModule('captions');
          ytPlayerRef.current.loadModule('cc');
        }
        if (typeof ytPlayerRef.current.setOption === 'function') {
          ytPlayerRef.current.setOption('captions', 'track', typeof track === 'object' ? track : { languageCode: langCode });
          ytPlayerRef.current.setOption('captions', 'fontSize', 1);
        }
      } catch (e) {}
    }
  }, []);

  // Keep fullscreen state synced with Esc key / browser controls
  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
      if (activeInteraction) return; // Disable space play when modal is up

      if (e.code === 'Space') {
        if (activeTag === 'BUTTON' || (e.target as HTMLElement | null)?.closest('button')) return;
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'KeyV' && lesson.allow_ai_doubt && !isVoiceTutorOpen && !activeInteraction) {
        e.preventDefault();
        openVoiceTutor();
      } else if (e.code === 'KeyC') {
        e.preventDefault();
        toggleCaptions();
      } else if (e.code === 'ArrowRight') {
        jumpToMs(currentTimeMs + 5000);
      } else if (e.code === 'ArrowLeft') {
        jumpToMs(Math.max(0, currentTimeMs - 5000));
      } else if (e.code === 'KeyM') {
        toggleMute();
      } else if (e.code === 'KeyF') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPlaying, isMuted, currentTimeMs, activeInteraction, isVoiceTutorOpen, lesson.allow_ai_doubt, openVoiceTutor, toggleCaptions]);

  const togglePlay = () => {
    if (activeInteraction && activeInteraction.pause_on_trigger) return;

    if (ytPlayerRef.current) {
      if (isPlaying) {
        try { 
          ytPlayerRef.current.pauseVideo(); 
          const sec = ytPlayerRef.current.getCurrentTime() || 0;
          const ms = Math.floor(sec * 1000);
          setCurrentTimeMs(ms);
          onTimeUpdateRef.current?.(ms);
        } catch (e) {}
        setIsPlaying(false);
      } else {
        try { ytPlayerRef.current.playVideo(); } catch (e) {}
        setIsPlaying(true);
      }
    } else if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
        setIsPlaying(false);
        const ms = Math.floor(videoRef.current.currentTime * 1000);
        setCurrentTimeMs(ms);
        onTimeUpdateRef.current?.(ms);
      } else {
        videoRef.current.play().then(() => setIsPlaying(true)).catch(console.error);
      }
    }
  };

  const toggleMute = () => {
    if (ytPlayerRef.current) {
      if (isMuted) {
        try { ytPlayerRef.current.unMute(); } catch (e) {}
        setIsMuted(false);
      } else {
        try { ytPlayerRef.current.mute(); } catch (e) {}
        setIsMuted(true);
      }
    } else if (videoRef.current) {
      videoRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setVolume(val * 100);
        if (val === 0) ytPlayerRef.current.mute();
        else ytPlayerRef.current.unMute();
        setIsMuted(val === 0);
      } catch (e) {}
    } else if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
      setIsMuted(val === 0);
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!durationSec) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = pos * durationSec;
    jumpToMs(Math.floor(targetSec * 1000));
  };

  const jumpToMs = (ms: number, forcePause: boolean = false) => {
    let effectiveMs = Math.max(0, ms);

    const currentLiveMs = ytPlayerRef.current && typeof ytPlayerRef.current.getCurrentTime === 'function'
      ? Math.floor((ytPlayerRef.current.getCurrentTime() || 0) * 1000)
      : (videoRef.current ? Math.floor((videoRef.current.currentTime || 0) * 1000) : currentTimeMs);

    // Student Watch-Gating: Cannot skip ahead past watched frontier or unattempted required checkpoints
    if (isStudentView && effectiveMs > currentLiveMs) {
      const unlockedCeilingMs = Math.max(currentLiveMs, maxWatchedMsRef.current);
      const blockingCheckpoint = (localInteractionsRef.current || [])
        .filter(inter => inter.status === 'active' && inter.is_required && !inter.student_response)
        .sort((a, b) => a.timestamp_ms - b.timestamp_ms)
        .find(inter => inter.timestamp_ms > currentLiveMs && inter.timestamp_ms <= effectiveMs);

      const checkpointCeilingMs = blockingCheckpoint
        ? Math.max(0, blockingCheckpoint.timestamp_ms - 1500)
        : effectiveMs;

      const maxAllowedMs = Math.min(unlockedCeilingMs, checkpointCeilingMs);

      if (effectiveMs > maxAllowedMs + 500) {
        effectiveMs = maxAllowedMs;
        notifySeekBlocked(
          blockingCheckpoint && checkpointCeilingMs <= unlockedCeilingMs
            ? 'Answer the upcoming checkpoint before skipping ahead.'
            : 'Watch the lecture sequentially — fast-forwarding ahead is disabled until unlocked.'
        );
        if (effectiveMs <= currentLiveMs + 250) {
          return;
        }
      }
    }

    lastObservedPlaybackMsRef.current = effectiveMs;
    const targetSec = effectiveMs / 1000;
    setCurrentTimeMs(effectiveMs);
    onTimeUpdateRef.current?.(effectiveMs);

    const shouldPause = forcePause || Boolean(activeInteractionRef.current);

    if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
      try {
        ytPlayerRef.current.seekTo(targetSec, true);
        if (shouldPause) {
          ytPlayerRef.current.pauseVideo();
          setIsPlaying(false);
        } else if (!activeInteraction) {
          ytPlayerRef.current.playVideo();
          setIsPlaying(true);
        }
      } catch (e) {}
    } else if (videoRef.current) {
      videoRef.current.currentTime = targetSec;
      if (shouldPause) {
        videoRef.current.pause();
        setIsPlaying(false);
      } else if (!isPlaying && !activeInteraction) {
        videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
      }
    }
  };

  // Programmatic seek from outside (e.g. clicking checkpoint in Timeline editor)
  useEffect(() => {
    if (seekToTimestampMs !== undefined && seekToTimestampMs !== null && seekToTimestampMs >= 0) {
      jumpToMs(seekToTimestampMs, true);
    }
  }, [seekToTimestampMs, seekNonce]);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(console.error);
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(console.error);
    }
  };

  const totalDuration = durationSec || 1;
  const currentProgressPercent = Math.min(100, ((currentTimeMs / 1000) / totalDuration) * 100);

  return (
    <div 
      ref={containerRef}
      className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden shadow-2xl border border-zinc-800/80 group select-none"
    >
      {/* 1. YouTube IFrame Player Mount Container (Full-bleed behind docked controls) */}
      {ytId && (
        <div className="absolute inset-0 z-0 pointer-events-none flex items-center justify-center overflow-hidden">
          <div ref={ytContainerRef} className="w-full h-full pointer-events-none" />
        </div>
      )}

      {/* 2. Native HTML5 Video Element (when not YouTube) */}
      {!ytId && (
        <video
          ref={videoRef}
          src={getVideoSrc(lesson.video_url)}
          poster={lesson.thumbnail_url}
          onLoadedMetadata={() => {
            if (videoRef.current) {
              const dur = videoRef.current.duration;
              setDurationSec(dur);
              if (dur && dur > 0) {
                onDurationChangeRef.current?.(dur);
              }
              if (initialPositionMs > 0) {
                videoRef.current.currentTime = initialPositionMs / 1000;
              }
              if (!captionsEnabledRef.current && videoRef.current.textTracks) {
                for (let i = 0; i < videoRef.current.textTracks.length; i++) {
                  videoRef.current.textTracks[i].mode = 'hidden';
                }
              }
            }
          }}
          onPlay={() => {
            setIsPlaying(true);
            if (!captionsEnabledRef.current && videoRef.current?.textTracks) {
              for (let i = 0; i < videoRef.current.textTracks.length; i++) {
                videoRef.current.textTracks[i].mode = 'hidden';
              }
            }
          }}
          onPause={() => {
            setIsPlaying(false);
            if (videoRef.current) {
              const ms = Math.floor(videoRef.current.currentTime * 1000);
              setCurrentTimeMs(ms);
              onTimeUpdateRef.current?.(ms);
            }
          }}
          onSeeked={() => {
            if (videoRef.current) {
              const ms = Math.floor(videoRef.current.currentTime * 1000);
              setCurrentTimeMs(ms);
              onTimeUpdateRef.current?.(ms);
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
            if (isStudentView) {
              const currentWatchSec = Math.floor(watchTimeSecondsRef.current);
              const thresholdSec = lesson.attendance_threshold_seconds || 0;
              const minWatchRequiredSec = thresholdSec > 0 ? thresholdSec : Math.floor((durationSec || 0) * 0.8);
              const isWatchTimeMet = durationSec > 0 ? (currentWatchSec >= minWatchRequiredSec) : true;
              const hasUnansweredRequiredCheckpoints = (localInteractionsRef.current || []).some(
                (inter) => inter.status === 'active' && inter.is_required && !inter.student_response
              );
              const canMarkComplete = isWatchTimeMet && !hasUnansweredRequiredCheckpoints;
              const completionPct = durationSec > 0 ? Math.min(100, Math.round((currentWatchSec / durationSec) * 100)) : 0;

              syncLearningProgress({
                lesson_id: lesson.id,
                last_watched_ms: currentTimeMs,
                max_watched_ms: maxWatchedMsRef.current,
                duration_ms: Math.floor((durationSec || 0) * 1000),
                watch_time_seconds: currentWatchSec,
                completion_percentage: canMarkComplete ? 100 : completionPct,
                is_completed: canMarkComplete
              }).then(res => {
                if (res.data?.data?.attendance_marked && !attendanceMarkedRef.current) {
                  attendanceMarkedRef.current = true;
                  setAttendanceMarked(true);
                  setShowAttendanceCelebration(true);
                }
              }).catch(console.warn);

              if (onProgressUpdateRef.current) {
                onProgressUpdateRef.current(canMarkComplete ? 100 : completionPct, canMarkComplete);
              }
            }
          }}
          onClick={togglePlay}
          className="absolute inset-0 z-0 w-full h-full object-contain cursor-pointer"
          playsInline
        />
      )}

      {/* Click-to-Play/Pause Transparent Overlay */}
      {!activeInteraction && (
        <div 
          onClick={togglePlay}
          className="absolute inset-0 z-10 cursor-pointer pointer-events-auto"
          title={isPlaying ? "Click to Pause" : "Click to Play"}
        />
      )}

      {/* Automated Attendance Live Tracker Pill */}
      {lesson.enable_attendance && (
        <div className="absolute top-4 left-4 z-[25] flex items-center gap-2 pointer-events-auto">
          {attendanceMarked ? (
            <div className="px-3 py-1.5 rounded-full bg-emerald-600/95 text-white text-xs font-bold flex items-center gap-1.5 shadow-xl backdrop-blur-md border border-emerald-400/40 animate-in fade-in">
              <CheckCircle2 size={14} className="text-emerald-200" />
              <span>Attendance Recorded (Present)</span>
            </div>
          ) : (
            <div className="px-3 py-1.5 rounded-full bg-black/80 text-white text-xs font-semibold flex items-center gap-2 shadow-xl backdrop-blur-md border border-white/20">
              <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span>
                Attendance: {Math.floor(watchTimeSeconds / 60)}m / {Math.round((lesson.attendance_threshold_seconds || 0) / 60)}m required
              </span>
              <span className="text-[10px] text-amber-300 font-bold">
                ({lesson.attendance_threshold_seconds ? Math.min(100, Math.round((watchTimeSeconds / lesson.attendance_threshold_seconds) * 100)) : 0}%)
              </span>
            </div>
          )}
        </div>
      )}

      {/* YouTube Pause Edge Masks: hide YouTube Title, Share, Watch Later Clock, More Videos, and YouTube Logo while keeping blackboard readable */}
      {ytId && !isPlaying && (
        <>
          <div className="absolute top-0 inset-x-0 h-[16%] min-h-[56px] z-[14] pointer-events-none bg-gradient-to-b from-black via-black/95 to-transparent" />
          <div className="absolute bottom-0 inset-x-0 h-[28%] min-h-[112px] z-[14] pointer-events-none bg-gradient-to-t from-black via-black via-65% to-transparent" />
        </>
      )}

      {/* Attendance Celebration Modal Overlay */}
      {showAttendanceCelebration && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 backdrop-blur-xs pointer-events-auto p-4 animate-in fade-in zoom-in-95 duration-200">
          <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-6 text-center max-w-sm space-y-4 shadow-2xl text-white">
            <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
              <CheckCircle2 size={32} />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-white">Attendance Marked Present!</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                You have met the required watch time of {Math.round((lesson.attendance_threshold_seconds || 0) / 60)} minutes. Your attendance has been officially submitted to the college register.
              </p>
            </div>
            <button
              onClick={() => setShowAttendanceCelebration(false)}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition cursor-pointer"
            >
              Continue Learning
            </button>
          </div>
        </div>
      )}

      {/* Center Big Play Button Overlay on Pause */}
      {!isPlaying && !activeInteraction && (
        <div 
          onClick={togglePlay}
          className="absolute inset-0 z-[15] flex items-center justify-center bg-black/25 cursor-pointer transition pointer-events-auto"
        >
          <div className="w-20 h-20 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-2xl ring-8 ring-slate-950/95 hover:scale-105 hover:bg-blue-500 transition border border-white/25">
            <Play size={32} className="translate-x-0.5 fill-white" />
          </div>
        </div>
      )}



      {/* Unified Interactive Multi-Layer Scrubber Bar with Checkpoints (Docked Bottom Bar) */}
      <div className="absolute bottom-0 inset-x-0 z-20 p-3 bg-gradient-to-t from-black/95 via-black/80 to-transparent space-y-1.5 opacity-95 group-hover:opacity-100 transition pointer-events-auto">
        
        {/* Scrubber Rail */}
        <div 
          onClick={handleSeek}
          className="relative w-full h-4 group/scrubber cursor-pointer flex items-center"
        >
          {/* Background Track */}
          <div className="w-full h-1.5 bg-zinc-700/80 rounded-full overflow-hidden transition-all group-hover/scrubber:h-2.5">
            <div 
              style={{ width: `${currentProgressPercent}%` }}
              className="h-full bg-blue-500 rounded-full transition-all"
            />
          </div>

          {/* Interactive Checkpoint Markers */}
          {localInteractions.map((inter) => {
            if (inter.status !== 'active' || !durationSec) return null;
            const isCompleted = Boolean(inter.student_response);
            // In suspense mode, hide uncompleted / upcoming checkpoints so student is in suspense
            if (shouldHideCheckpoints && !isCompleted) return null;

            const posPercent = Math.min(100, Math.max(0, ((inter.timestamp_ms / 1000) / durationSec) * 100));
            
            const markerColor = isCompleted
              ? 'bg-emerald-500 border-emerald-400 shadow-emerald-500/50'
              : 'bg-amber-400 border-amber-600 shadow-amber-500/50';

            return (
              <div
                key={inter.id}
                style={{ left: `${posPercent}%` }}
                onMouseEnter={() => setHoveredMarker(inter)}
                onMouseLeave={() => setHoveredMarker(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  const isUnlocked =
                    !isStudentView ||
                    isCompleted ||
                    inter.timestamp_ms <= maxWatchedMsRef.current + 1500;
                  if (!isUnlocked) {
                    notifySeekBlocked('Watch up to this timestamp to unlock this checkpoint.');
                    return;
                  }
                  jumpToMs(inter.timestamp_ms, true);
                  setActiveInteraction(inter);
                }}
                className="absolute z-20 -translate-x-1/2 group/marker cursor-pointer"
              >
                <div className={`w-3.5 h-3.5 rounded-full border-2 ${markerColor} shadow-md hover:scale-135 transition ${
                  isCompleted ? 'ring-2 ring-emerald-400' : ''
                }`} />
              </div>
            );
          })}

          {/* Hover Tooltip Preview */}
          {hoveredMarker && (!shouldHideCheckpoints || Boolean(hoveredMarker.student_response)) && (
            <div 
              style={{ left: `${((hoveredMarker.timestamp_ms / 1000) / (durationSec || 1)) * 100}%` }}
              className="absolute bottom-6 -translate-x-1/2 px-2.5 py-1 bg-zinc-900/95 border border-zinc-700 text-[11px] text-white font-semibold rounded-md shadow-2xl pointer-events-none whitespace-nowrap z-30"
            >
              <div className="flex items-center gap-1.5">
                <span className="uppercase text-[9px] px-1 py-0.5 bg-blue-600 rounded">
                  {hoveredMarker.checkpoint_slot || hoveredMarker.config_json?.checkpoint_slot 
                    ? `Slot ${hoveredMarker.checkpoint_slot || hoveredMarker.config_json?.checkpoint_slot}` 
                    : hoveredMarker.type}
                </span>
                <span>{hoveredMarker.title || 'Checkpoint'} ({formatTime(hoveredMarker.timestamp_ms / 1000)})</span>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Status / Time Info / Controls */}
        <div className="flex items-center justify-between text-zinc-300 text-xs">
          <div className="flex items-center gap-3">
            <button 
              onClick={togglePlay}
              className="p-1 hover:text-white transition cursor-pointer"
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause size={16} /> : <Play size={16} />}
            </button>

            <button 
              onClick={() => jumpToMs(Math.max(0, currentTimeMs - 5000))}
              className="p-1 hover:text-white transition cursor-pointer"
              title="Rewind 5s"
            >
              <RotateCcw size={15} />
            </button>

            {/* Volume Slider */}
            <div className="flex items-center gap-1.5 group/vol">
              <button onClick={toggleMute} className="p-1 hover:text-white transition cursor-pointer">
                {isMuted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
              <input 
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-14 h-1 accent-blue-500 bg-zinc-700 rounded-lg cursor-pointer"
              />
            </div>

            <div className="font-mono text-zinc-300 text-[11px]">
              <span className="text-white font-bold">{formatTime(currentTimeMs / 1000)}</span> / <span>{formatTime(durationSec)}</span>
            </div>

            <div className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700 flex items-center gap-1">
              <span className={`w-1.5 h-1.5 rounded-full ${shouldHideCheckpoints ? 'bg-amber-400' : 'bg-emerald-400'} animate-pulse`} />
              <span>
                {shouldHideCheckpoints
                  ? 'Suspense Mode: Checkpoints Hidden'
                  : `${interactions.length} Checkpoints (Auto-Pause Enabled)`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Subtitles / Captions Toggle & Language Selector */}
            <div className="relative flex items-center" ref={captionsMenuRef}>
              <div className="flex items-center rounded-lg bg-zinc-800/80 border border-zinc-700/60 overflow-hidden">
                <button 
                  onClick={toggleCaptions}
                  className={`px-2 py-1 flex items-center gap-1.5 transition cursor-pointer ${
                    captionsEnabled 
                      ? 'bg-blue-600 text-white shadow-xs font-semibold' 
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-700/60'
                  }`}
                  title={captionsEnabled ? "Close / Turn off captions (C)" : "Turn on captions (C)"}
                >
                  {captionsEnabled ? <Captions size={15} /> : <CaptionsOff size={15} />}
                  <span className="text-[10px] font-mono font-bold">CC</span>
                </button>

                {availableCaptionTracks.length > 0 && (
                  <button
                    onClick={() => setShowCaptionsMenu(prev => !prev)}
                    className={`px-1 py-1 hover:bg-zinc-700/60 transition cursor-pointer border-l border-zinc-700/60 ${
                      captionsEnabled ? 'text-blue-200 hover:text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                    title="Caption languages"
                  >
                    <ChevronRight size={13} className={`transition-transform duration-200 ${showCaptionsMenu ? '-rotate-90' : 'rotate-90'}`} />
                  </button>
                )}
              </div>

              {/* Caption Track Selector Menu */}
              {showCaptionsMenu && (
                <div className="absolute bottom-full right-0 mb-2 w-52 bg-zinc-900/95 backdrop-blur-md border border-zinc-700 rounded-xl shadow-2xl p-1.5 z-40 space-y-1 animate-in fade-in duration-150">
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 border-b border-zinc-800 flex items-center justify-between">
                    <span>Captions / Subtitles</span>
                    <span className="text-[9px] font-mono lowercase text-zinc-500">key 'c'</span>
                  </div>
                  
                  <button
                    onClick={turnOffCaptions}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition text-left cursor-pointer ${
                      !captionsEnabled ? 'bg-blue-600/20 text-blue-400 font-medium' : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                    }`}
                  >
                    <span>Off</span>
                    {!captionsEnabled && <Check size={14} />}
                  </button>

                  {availableCaptionTracks.map((track, idx) => {
                    const trackLang = track.languageCode || track.lang || '';
                    const isSelected = captionsEnabled && (selectedCaptionTrack === trackLang || (!selectedCaptionTrack && idx === 0));
                    const label = track.displayName || track.languageName || track.name || (trackLang ? trackLang.toUpperCase() : `Language ${idx + 1}`);
                    return (
                      <button
                        key={trackLang || idx}
                        onClick={() => selectCaptionTrack(track)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition text-left cursor-pointer ${
                          isSelected ? 'bg-blue-600/20 text-blue-400 font-medium' : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                        }`}
                      >
                        <span className="truncate pr-2">{label} {track.kind === 'asr' ? '(Auto)' : ''}</span>
                        {isSelected && <Check size={14} className="shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Speed Switcher */}
            <button 
              onClick={() => {
                const rates = [1, 1.25, 1.5, 2, 0.75];
                const nextRate = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
                setPlaybackRate(nextRate);
                if (ytPlayerRef.current && typeof ytPlayerRef.current.setPlaybackRate === 'function') {
                  try { ytPlayerRef.current.setPlaybackRate(nextRate); } catch (e) {}
                }
                if (videoRef.current) videoRef.current.playbackRate = nextRate;
              }}
              className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] font-mono font-bold text-zinc-200 transition cursor-pointer"
            >
              {playbackRate}x
            </button>

            <button 
              onClick={toggleFullscreen}
              className="p-1 hover:text-white transition cursor-pointer"
              title="Toggle Fullscreen"
            >
              <Maximize size={16} />
            </button>
          </div>
        </div>

      </div>

      {/* Linear Watch-Gating Notice Pill */}
      {seekGuardNotice && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-amber-950/95 border border-amber-400/50 text-amber-100 text-xs font-bold flex items-center gap-2 shadow-2xl backdrop-blur-md pointer-events-none animate-in fade-in duration-150 whitespace-nowrap max-w-[90%]">
          <AlertCircle size={14} className="text-amber-400 shrink-0" />
          <span className="truncate">{seekGuardNotice}</span>
        </div>
      )}

      {/* Active Modal Interaction Checkpoint (Quiz / Poll / Hotspot / Branch) */}
      {activeInteraction && (
        <InteractionOverlay
          interaction={activeInteraction}
          lessonId={lesson.id}
          onClose={() => {
            const closedInter = activeInteraction;
            setActiveInteraction(null);
            if (
              isStudentView &&
              closedInter &&
              closedInter.is_required &&
              !closedInter.student_response
            ) {
              const rewindMs = Math.max(0, closedInter.timestamp_ms - 3000);
              jumpToMs(rewindMs, true);
              notifySeekBlocked('Complete this required checkpoint before continuing past it.');
              return;
            }
            // Resume video playback after checkpoint completion
            if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
              try { ytPlayerRef.current.playVideo(); } catch (e) {}
              setIsPlaying(true);
            } else if (videoRef.current) {
              videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
            }
          }}
          onJumpToTimestamp={(ms) => {
            jumpToMs(ms);
            // Auto resume playback on branch jump
            if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
              try { ytPlayerRef.current.playVideo(); } catch (e) {}
              setIsPlaying(true);
            } else if (videoRef.current) {
              videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
            }
          }}
          onResponseSubmitted={handleInteractionResponseSubmitted}
        />
      )}

      {/* Bottom-Right Voice-Over AI Tutor Floating Pill */}
      {lesson.allow_ai_doubt && (
        <VoiceAiTutorOverlay
          lessonId={lesson.id}
          lessonTitle={lesson.title}
          subjectName={lesson.subject_name || lesson.course_title}
          currentTimestampMs={currentTimeMs}
          isOpen={isVoiceTutorOpen}
          onOpen={openVoiceTutor}
          onClose={() => setIsVoiceTutorOpen(false)}
          onResumeVideo={resumeFromVoiceTutor}
          onCreditsUpdated={(c) => setAiCredits(c)}
        />
      )}

    </div>
  );
};
