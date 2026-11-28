import { analyzeTrack } from "./signal.ts";
self.onmessage = (event: MessageEvent<{ samples: Float32Array }>) => {
  try {
    const analysis = analyzeTrack(event.data.samples, 11025, (progress) =>
      self.postMessage({ progress }),
    );
    self.postMessage({ analysis });
  } catch {
    self.postMessage({
      error: "음높이 분석에 실패했습니다. 다른 음원으로 다시 시도해 주세요.",
    });
  }
};
