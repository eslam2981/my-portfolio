import { useState, useEffect, useCallback } from 'react';

/**
 * Controls the intro countdown and exit animation.
 * Deliberately brief: ~420 ms of progress, then a 350 ms exit slide
 * (content is reachable as soon as the exit starts; fully gone by
 * ~0.8 s). Skip/Escape finish immediately.
 */
export function useIntroTimer(isOpen, onComplete) {
  const [progress, setProgress] = useState(0);
  const [isExiting, setIsExiting] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  const handleFinish = useCallback(() => {
    if (isExiting) return;
    setIsExiting(true);
    setTimeout(() => {
      onComplete?.();
      setIsExiting(false);
      setProgress(0);
      setStepIndex(0);
    }, 350);
  }, [isExiting, onComplete]);

  // Hard cap: whatever the frame/interval timing does, the intro starts
  // exiting by 1.1 s and is fully gone well inside 1.5 s.
  useEffect(() => {
    if (!isOpen || isExiting) return;
    const cap = setTimeout(handleFinish, 1100);
    return () => clearTimeout(cap);
  }, [isOpen, isExiting, handleFinish]);

  // Progress counter (0 to 100)
  useEffect(() => {
    if (!isOpen || isExiting) return;

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setTimeout(handleFinish, 60);
          return 100;
        }
        const next = prev + 5;
        if (next >= 33 && next < 66) setStepIndex(1);
        else if (next >= 66) setStepIndex(2);
        return Math.min(next, 100);
      });
    }, 18);

    return () => {
      clearInterval(interval);
    };
  }, [isOpen, isExiting, handleFinish]);

  return {
    progress,
    stepIndex,
    isExiting,
    handleFinish
  };
}

export default useIntroTimer;
