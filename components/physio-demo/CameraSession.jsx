'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { analyseFrame } from './scoring';
import {
  COLORS,
  createProjector,
  drawReferenceFigure,
  drawSkeleton,
  referencePhase,
  segmentKey,
} from './StickFigure';

const WASM_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const UI_INTERVAL_MS = 80;
const SAMPLE_INTERVAL_MS = 400;
const MAX_SAMPLES = 900;

async function createLandmarker(fileset) {
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
  try {
    return await PoseLandmarker.createFromOptions(fileset, options('GPU'));
  } catch {
    return await PoseLandmarker.createFromOptions(fileset, options('CPU'));
  }
}

export default function CameraSession({ areaLabel, exerciseName, onEnd }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const landmarkerRef = useRef(null);
  const streamRef = useRef(null);
  const resultRef = useRef(null);
  const lastVideoTimeRef = useRef(-1);
  const mirrorRef = useRef(true);

  const smoothRef = useRef(null);
  const feedbackRef = useRef('Get your whole body in frame');
  const trackedRef = useRef(false);
  const inZoneRef = useRef(false);
  const repsRef = useRef(0);
  const samplesRef = useRef([]);
  const lastSampleRef = useRef(0);
  const lastUiRef = useRef(0);
  const startedAtRef = useRef(0);

  const [facingMode, setFacingMode] = useState('user');
  const [modelReady, setModelReady] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [error, setError] = useState(null);
  const [ui, setUi] = useState({
    score: null,
    feedback: 'Get your whole body in frame',
    reps: 0,
    tracking: false,
  });

  useEffect(() => {
    mirrorRef.current = facingMode === 'user';
  }, [facingMode]);

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let created = null;
    (async () => {
      try {
        const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
        created = await createLandmarker(fileset);
        if (cancelled) {
          created.close();
          return;
        }
        landmarkerRef.current = created;
        setModelReady(true);
      } catch {
        if (!cancelled) {
          setError('Could not load the pose model — check the connection and reload.');
        }
      }
    })();
    return () => {
      cancelled = true;
      landmarkerRef.current = null;
      if (created) {
        try {
          created.close();
        } catch {
          /* already torn down */
        }
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let stream = null;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        lastVideoTimeRef.current = -1;
        await video.play().catch(() => {});
        setCameraReady(true);
      } catch {
        if (!cancelled) {
          setError('Camera unavailable — allow camera access, then reload this page.');
        }
      }
    })();
    return () => {
      cancelled = true;
      setCameraReady(false);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (streamRef.current === stream) streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [facingMode]);

  useEffect(() => {
    let raf = 0;
    let running = true;

    const applyFrame = (frame, now) => {
      const prev = smoothRef.current;
      smoothRef.current = prev === null ? frame.score : prev * 0.78 + frame.score * 0.22;
      trackedRef.current = true;
      feedbackRef.current = frame.feedback;

      if (frame.inGoodZone) {
        inZoneRef.current = true;
      } else if (inZoneRef.current) {
        inZoneRef.current = false;
        repsRef.current += 1;
      }

      if (now - lastSampleRef.current > SAMPLE_INTERVAL_MS) {
        lastSampleRef.current = now;
        if (samplesRef.current.length < MAX_SAMPLES) {
          samplesRef.current.push(Math.round(smoothRef.current));
        }
      }
    };

    const tick = () => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);

      const now = performance.now();
      const landmarker = landmarkerRef.current;

      if (landmarker && video.readyState >= 2 && video.videoWidth > 0) {
        if (video.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = video.currentTime;
          try {
            resultRef.current = landmarker.detectForVideo(video, now);
          } catch {
            /* a dropped frame is not worth stopping the loop for */
          }
        }

        const landmarks = resultRef.current?.landmarks?.[0];
        if (landmarks?.length) {
          const frame = analyseFrame(landmarks, video.videoWidth / video.videoHeight);
          const project = createProjector({
            width: w,
            height: h,
            videoWidth: video.videoWidth,
            videoHeight: video.videoHeight,
            mirror: mirrorRef.current,
          });
          const segmentColors = {};
          if (frame) {
            segmentColors[segmentKey(frame.indices.hip, frame.indices.knee)] =
              COLORS[frame.raiseStatus];
            segmentColors[segmentKey(frame.indices.knee, frame.indices.ankle)] =
              COLORS[frame.kneeStatus];
          }
          drawSkeleton(ctx, landmarks, project, segmentColors);

          if (frame) {
            applyFrame(frame, now);
          } else {
            trackedRef.current = false;
            feedbackRef.current = 'Step back — hip, knee and ankle need to be visible';
          }
        } else {
          trackedRef.current = false;
          feedbackRef.current = 'Looking for you — step into frame';
        }
      }

      const pad = 12 * dpr;
      const boxW = Math.min(w * 0.36, 230 * dpr);
      drawReferenceFigure(
        ctx,
        { x: w - boxW - pad, y: pad, w: boxW, h: boxW * 0.72 },
        referencePhase(now)
      );

      if (now - lastUiRef.current > UI_INTERVAL_MS) {
        lastUiRef.current = now;
        setUi({
          score: smoothRef.current === null ? null : Math.round(smoothRef.current),
          feedback: feedbackRef.current,
          reps: repsRef.current,
          tracking: trackedRef.current,
        });
      }
    };

    const loop = () => {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      tick();
    };
    raf = requestAnimationFrame(loop);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  const handleEnd = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    const scores = samplesRef.current.slice();
    onEnd({
      scores,
      reps: repsRef.current,
      durationMs: startedAtRef.current ? Date.now() - startedAtRef.current : 0,
      areaLabel,
      exerciseName,
    });
  }, [areaLabel, exerciseName, onEnd]);

  const busy = !error && (!modelReady || !cameraReady);
  const scoreLabel = ui.score === null ? '--' : String(ui.score);
  const scoreTone = ui.score === null ? 'idle' : ui.score >= 85 ? 'good' : ui.score >= 60 ? 'close' : 'off';

  return (
    <div className="pd-stage">
      <video
        ref={videoRef}
        className={`pd-video${facingMode === 'user' ? ' pd-video--mirror' : ''}`}
        playsInline
        muted
        autoPlay
      />
      <canvas ref={canvasRef} className="pd-canvas" />

      <div className="pd-hud">
        <div className="pd-hud-top">
          <span className="pd-chip">{areaLabel}</span>
          <span className="pd-chip pd-chip--muted">{exerciseName}</span>
        </div>

        <div className="pd-hud-bottom">
          <div className={`pd-score pd-score--${scoreTone}`}>
            <span className="pd-score-value">{scoreLabel}</span>
            <span className="pd-score-unit">%</span>
            <span className="pd-score-caption">accuracy</span>
          </div>
          <div className="pd-cue">
            <p className="pd-cue-text">{ui.feedback}</p>
            <p className="pd-cue-meta">
              {ui.reps} rep{ui.reps === 1 ? '' : 's'}
              {ui.tracking ? '' : ' · searching'}
            </p>
          </div>
        </div>
      </div>

      <div className="pd-controls">
        <button
          type="button"
          className="pd-btn pd-btn--ghost"
          onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
        >
          Flip camera
        </button>
        <button type="button" className="pd-btn pd-btn--end" onClick={handleEnd}>
          End session
        </button>
      </div>

      {(busy || error) && (
        <div className="pd-veil">
          <div className="pd-veil-card">
            {error ? (
              <>
                <h2>Camera not running</h2>
                <p>{error}</p>
                <button type="button" className="pd-btn pd-btn--end" onClick={handleEnd}>
                  Skip to summary
                </button>
              </>
            ) : (
              <>
                <h2>Warming up</h2>
                <p>
                  {modelReady ? 'Starting the camera…' : 'Loading the pose model…'} Stand side-on
                  with your whole body in frame.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
