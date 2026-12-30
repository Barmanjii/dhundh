/**
 * Ask the phone to keep the screen on. The phone drops the request whenever the
 * page is hidden, so it has to be asked again each time the page comes back.
 */
export function keepAwake(onChange: (awake: boolean) => void): () => void {
  let wanted = true;
  let lock: WakeLockSentinel | undefined;

  const ask = async () => {
    if (!wanted || document.hidden || (lock && !lock.released)) return;
    try {
      const granted = await navigator.wakeLock.request("screen");
      if (!wanted) return void granted.release();
      lock = granted;
      onChange(true);
      granted.addEventListener("release", () => wanted && onChange(false));
    } catch {
      // Not supported, or refused, for example in low power mode.
      onChange(false);
    }
  };
  document.addEventListener("visibilitychange", ask);
  void ask();

  return () => {
    wanted = false;
    document.removeEventListener("visibilitychange", ask);
    void lock?.release();
  };
}
