const SHAKE_MESSAGES = [
  "有人在想你吗 💕",
  "今天也要好好吃饭呀 🍳",
  "晚饭记得一起开动哦 🥘",
  "厨房里有爱的味道 ❤️",
  "想你了，来碗热汤吧 🍲",
  "一起把日子过成热菜 🫶",
  "忙完了记得歇口气喝口水 💧",
  "今晚谁来主厨？都可以 👨‍🍳",
  "点单的人正在等你下锅呢 📋",
  "小吵小闹也要好好吃饭呀 🍚",
  "爱你不止三餐，还有夜宵 🌙",
  "把喜欢都端上餐桌吧 ✨",
];

const AVATAR_COOLDOWN_MS = 6000;
const SHAKE_COOLDOWN_MS = 2800;
const SHAKE_THRESHOLD = 0.72;
const SHAKE_SPIKES_NEEDED = 2;
const SHAKE_WINDOW_MS = 450;

function pickShakeMessage() {
  return SHAKE_MESSAGES[Math.floor(Math.random() * SHAKE_MESSAGES.length)];
}

module.exports = Behavior({
  lifetimes: {
    attached() {
      this._avatarLastTrigger = 0;
      this._shakeLastTrigger = 0;
      this._shakeSpikes = [];
    },
    detached() {
      this._stopShakeWatch();
    },
  },

  pageLifetimes: {
    show() {
      this._startShakeWatch();
    },
    hide() {
      this._stopShakeWatch();
    },
  },

  methods: {
    onAvatarEasterLongPress() {
      if (!this.data.isPaired) return;
      const now = Date.now();
      if (now - this._avatarLastTrigger < AVATAR_COOLDOWN_MS) return;
      this._avatarLastTrigger = now;
      const overlay = this._getEasterOverlay();
      if (!overlay) return;
      wx.vibrateShort({ type: "light" });
      overlay.playHeartRain(5000, "normal");
    },

    _getEasterOverlay() {
      return this.selectComponent("#easter-overlay");
    },

    _triggerShake() {
      const now = Date.now();
      if (now - this._shakeLastTrigger < SHAKE_COOLDOWN_MS) return;
      this._shakeLastTrigger = now;
      const overlay = this._getEasterOverlay();
      if (!overlay) return;
      wx.vibrateShort({ type: "heavy" });
      overlay.showToast(pickShakeMessage());
    },

    _startShakeWatch() {
      if (this._shakeBound) return;
      this._shakeBound = true;
      this._shakeSpikes = [];
      this._accel = { x: 0, y: 0, z: 0, t: 0, ready: false };

      wx.startAccelerometer({
        interval: "game",
        fail: () => {
          this._shakeBound = false;
        },
      });

      this._onAccelerometer = (res) => {
        const now = Date.now();
        if (now - this._accel.t < 50) return;

        if (!this._accel.ready) {
          this._accel = { x: res.x, y: res.y, z: res.z, t: now, ready: true };
          return;
        }

        const dx = Math.abs(res.x - this._accel.x);
        const dy = Math.abs(res.y - this._accel.y);
        const dz = Math.abs(res.z - this._accel.z);
        const delta = dx + dy + dz;
        this._accel = { x: res.x, y: res.y, z: res.z, t: now, ready: true };

        if (delta < SHAKE_THRESHOLD) return;

        this._shakeSpikes.push(now);
        this._shakeSpikes = this._shakeSpikes.filter((t) => now - t < SHAKE_WINDOW_MS);
        if (this._shakeSpikes.length >= SHAKE_SPIKES_NEEDED) {
          this._shakeSpikes = [];
          this._triggerShake();
        }
      };

      wx.onAccelerometerChange(this._onAccelerometer);
    },

    _stopShakeWatch() {
      if (!this._shakeBound) return;
      this._shakeBound = false;
      this._shakeSpikes = [];
      if (this._onAccelerometer) {
        wx.offAccelerometerChange(this._onAccelerometer);
        this._onAccelerometer = null;
      }
      wx.stopAccelerometer();
    },
  },
});
