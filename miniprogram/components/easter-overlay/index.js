const HEART_EMOJIS = ["❤️", "💕", "💖", "💗", "💓", "🩷"];

Component({
  data: {
    visible: false,
    hearts: [],
    toast: "",
    toastLeaving: false,
  },

  lifetimes: {
    detached() {
      this._clearTimers();
    },
  },

  methods: {
    _clearTimers() {
      if (this._hideTimer) {
        clearTimeout(this._hideTimer);
        this._hideTimer = null;
      }
      if (this._toastTimer) {
        clearTimeout(this._toastTimer);
        this._toastTimer = null;
      }
    },

    _buildHearts(count) {
      const hearts = [];
      const seed = Date.now();
      for (let i = 0; i < count; i += 1) {
        hearts.push({
          id: `h-${seed}-${i}`,
          left: Math.floor(Math.random() * 96) + 2,
          delay: Math.floor(Math.random() * 900),
          duration: 1600 + Math.floor(Math.random() * 1400),
          size: 26 + Math.floor(Math.random() * 40),
          emoji: HEART_EMOJIS[Math.floor(Math.random() * HEART_EMOJIS.length)],
        });
      }
      return hearts;
    },

    playHeartRain(durationMs = 3000, density = "normal") {
      const count = density === "light" ? 20 : 38;
      this._clearTimers();
      this.setData({
        visible: true,
        hearts: this._buildHearts(count),
        toast: "",
        toastLeaving: false,
      });
      this._hideTimer = setTimeout(() => {
        this.setData({ visible: false, hearts: [] });
      }, durationMs);
    },

    showToast(text, durationMs = 2200) {
      this._clearTimers();
      this.setData({
        visible: true,
        hearts: [],
        toast: text,
        toastLeaving: false,
      });
      const fadeAt = Math.max(400, durationMs - 380);
      this._toastTimer = setTimeout(() => {
        this.setData({ toastLeaving: true });
        this._hideTimer = setTimeout(() => {
          this.setData({ visible: false, toast: "", toastLeaving: false });
        }, 360);
      }, fadeAt);
    },
  },
});
