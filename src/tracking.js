// Camera and hand tracking. Loaded only when the visitor asks for it.
import { Steady, classify, centre } from './gestures.js';

const VERSION = '1.5.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export class HandTracker {
  constructor(video) {
    this.video = video;
    this.steady = [new Steady(), new Steady()];
    this.lastFrame = -1;
    this.hands = [];
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot open the camera here. Open the page over https or on localhost.');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
      this.video.srcObject = this.stream;
      await this.video.play();
      if (!this.model) {
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
        const files = await FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`);
        const options = (delegate) => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 2 });
        this.model = await HandLandmarker.createFromOptions(files, options('GPU'))
          .catch(() => HandLandmarker.createFromOptions(files, options('CPU')));
        this.bones = HandLandmarker.HAND_CONNECTIONS;
      }
    } catch (error) {
      this.stop();
      throw error;
    }
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.hands = [];
  }

  read(now) {
    const v = this.video;
    if (!this.stream || !this.model || v.readyState < 2 || v.currentTime === this.lastFrame) return this.hands;
    this.lastFrame = v.currentTime;
    const result = this.model.detectForVideo(v, now);
    const aspect = v.videoWidth / v.videoHeight;
    const seen = [false, false];
    this.hands = result.landmarks.map((points, i) => {
      // Keep each hand in its own slot so left and right never swap roles.
      let slot = result.handedness[i]?.[0]?.categoryName === 'Left' ? 0 : 1;
      if (seen[slot]) slot = 1 - slot;
      seen[slot] = true;
      const gesture = this.steady[slot].push(classify(points, aspect));
      const c = centre(points, gesture);
      return { slot, gesture, x: 1 - c.x, y: c.y, points: points.map((p) => ({ x: 1 - p.x, y: p.y })) };
    });
    seen.forEach((s, i) => { if (!s) this.steady[i] = new Steady(); });
    return this.hands;
  }
}
