import React, { useState, useEffect, useRef } from 'react';
import { Play, CheckCircle2, RotateCcw, Volume2, ShieldCheck, Sparkles } from 'lucide-react';
import { api } from '../api/client';

interface Props {
  lectureId: number;
  youtubeVideoId: string;
  durationSeconds: number;
  isCompleted: boolean;
  initialWatchTime: number;
  onCompleted?: () => void;
}

export const YouTubePlayer: React.FC<Props> = ({
  lectureId,
  youtubeVideoId,
  durationSeconds,
  isCompleted,
  initialWatchTime,
  onCompleted
}) => {
  const [completed, setCompleted] = useState(isCompleted);
  const [watchSeconds, setWatchSeconds] = useState(initialWatchTime || 0);
  const [isPlaying, setIsPlaying] = useState(false);
  const timerRef = useRef<any>(null);
  const completedRef = useRef(completed);
  completedRef.current = completed;
  const onCompletedRef = useRef(onCompleted);
  onCompletedRef.current = onCompleted;

  useEffect(() => {
    setCompleted(isCompleted);
    setWatchSeconds(initialWatchTime || 0);
  }, [lectureId, isCompleted, initialWatchTime]);

  // Heartbeat tracking: interval only keyed to lectureId
  useEffect(() => {
    timerRef.current = setInterval(async () => {
      setWatchSeconds((prev) => {
        const nextTime = prev + 5;
        // Ping backend every 15 seconds
        if (nextTime % 15 === 0) {
          api.post('/player/progress', {
            lecture_id: lectureId,
            watch_time_seconds: nextTime
          }).then((res) => {
            if (res.data.is_completed && !completedRef.current) {
              setCompleted(true);
              if (onCompletedRef.current) onCompletedRef.current();
            }
          }).catch((err) => console.error("Heartbeat error", err));
        }
        return nextTime;
      });
    }, 5000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [lectureId]);

  const handleManualComplete = async () => {
    try {
      const res = await api.post('/player/progress', {
        lecture_id: lectureId,
        watch_time_seconds: durationSeconds || 600,
        is_completed: true
      });
      setCompleted(true);
      if (onCompleted) onCompleted();
    } catch (e) {
      console.error("Failed to mark complete", e);
    }
  };

  // Extract clean 11-char ID
  const cleanId = youtubeVideoId?.includes('v=') 
    ? youtubeVideoId.split('v=')[1].split('&')[0] 
    : (youtubeVideoId?.includes('youtu.be/') ? youtubeVideoId.split('youtu.be/')[1] : youtubeVideoId);

  return (
    <div className="flex flex-col bg-slate-950 rounded-2xl overflow-hidden shadow-2xl border border-slate-800">
      {/* Video Container */}
      <div className="relative aspect-video w-full bg-black">
        {cleanId ? (
          <iframe
            key={cleanId}
            src={`https://www.youtube.com/embed/${cleanId}?autoplay=1&enablejsapi=1&rel=0&modestbranding=1`}
            title="Lecture Video Player"
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          ></iframe>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 gap-3">
            <Play className="h-12 w-12 text-slate-600" />
            <p className="text-sm font-medium">Video stream loading...</p>
          </div>
        )}
      </div>

      {/* Video Control & Completion Bar */}
      <div className="p-4 bg-slate-900 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>Campus Active Verified Stream</span>
          </div>
          <span className="text-slate-700">&bull;</span>
          <div className="text-xs text-slate-400">
            Watch progress: {Math.min(100, Math.round((watchSeconds / (durationSeconds || 600)) * 100))}%
          </div>
        </div>

        <div className="flex items-center gap-3">
          {completed ? (
            <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold border border-emerald-500/20">
              <CheckCircle2 className="h-4 w-4" />
              <span>Lecture Completed</span>
            </div>
          ) : (
            <button
              onClick={handleManualComplete}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold shadow-md shadow-orange-600/20 transition-all active:scale-95"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Mark as Completed</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
