const api = require("../../utils/api");
const { parseJoinToken } = require("../../utils/util");

Page({
  data: {
    token: "",
    joining: false,
    done: false,
    error: "",
    hasSoloKitchen: false,
  },

  onLoad(options) {
    const app = getApp();
    let token = parseJoinToken(options);
    if (!token && app.globalData.pendingJoinToken) {
      token = app.globalData.pendingJoinToken;
      app.globalData.pendingJoinToken = "";
    }
    this.setData({ token });
    if (token) {
      this.tryAutoJoin(token);
    } else {
      app.refreshUserState().then((res) => {
        this.setData({
          hasSoloKitchen: !!res.user?.coupleId && !res.isPaired,
        });
      });
    }
  },

  onInput(e) {
    const v = e.detail?.value !== undefined ? e.detail.value : e.detail;
    this.setData({ token: (v || "").trim() });
  },

  tryAutoJoin(token) {
    const app = getApp();
    app.refreshUserState().then((res) => {
      this.setData({
        hasSoloKitchen: !!res.user?.coupleId && !res.isPaired,
      });
      if (res.isPaired) {
        this.setData({ done: true });
        return;
      }
      if (token) this.doJoin(token);
    });
  },

  onJoin() {
    const { token } = this.data;
    if (!token) {
      wx.showToast({ title: "请输入或扫码获取邀请", icon: "none" });
      return;
    }
    this.doJoin(token);
  },

  doJoin(token) {
    if (this.data.joining) return;
    this.setData({ joining: true, error: "" });
    api
      .joinCouple(token)
      .then(() => getApp().refreshUserState())
      .then(() => {
        this.setData({ done: true });
        wx.showToast({ title: "加入成功", icon: "success" });
        setTimeout(() => {
          wx.reLaunch({ url: "/pages/home/index" });
        }, 1200);
      })
      .catch((e) => {
        this.setData({ error: e.message || "加入失败" });
        wx.showToast({ title: e.message, icon: "none" });
      })
      .finally(() => {
        this.setData({ joining: false });
      });
  },

  onGoHome() {
    wx.reLaunch({ url: "/pages/home/index" });
  },
});
