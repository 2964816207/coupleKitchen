const api = require("../../utils/api");
const pairPoll = require("../../utils/pair-poll");

Page({
  data: {
    inviteToken: "",
    qrcodeUrl: "",
    loading: true,
    isPaired: false,
  },

  onShow() {
    const app = getApp();
    this._pairJoinHandled = false;
    this._wasWaitingForPartner =
      !!app.globalData.user?.coupleId &&
      !app.globalData.isPaired &&
      (app.globalData.memberCount || 0) < 2;
    this.init();
  },

  onHide() {
    pairPoll.stop(this);
  },

  onUnload() {
    pairPoll.stop(this);
  },

  init() {
    const app = getApp();
    this.setData({ loading: true });
    app
      .refreshUserState()
      .then((res) => {
        if (res.isPaired) return res;
        if (!res.user?.coupleId) {
          return api.createCouple().then(() => app.refreshUserState());
        }
        return res;
      })
      .then((res) => {
        if (!res) return null;
        const wasWaiting = this._wasWaitingForPartner;
        this._wasWaitingForPartner =
          !!res.user?.coupleId && !res.isPaired && (res.memberCount || 0) < 2;
        this.setData({ isPaired: res.isPaired });
        if (res.isPaired) {
          pairPoll.stop(this);
          if (wasWaiting) {
            pairPoll.notifyPartnerJoined(this, res);
          }
          return null;
        }
        pairPoll.sync(this);
        return api.getInviteQrcode();
      })
      .then((res) => {
        if (!res) return;
        this.setData({
          inviteToken: res.inviteToken,
          qrcodeUrl: res.fileID,
        });
      })
      .catch((e) => {
        wx.showToast({ title: e.message || "加载失败", icon: "none" });
      })
      .finally(() => {
        this.setData({ loading: false });
      });
  },

  onRefreshQrcode() {
    wx.showLoading({ title: "刷新中" });
    api
      .refreshInvite()
      .then((res) => api.getInviteQrcode(res.inviteToken))
      .then((res) => {
        this.setData({
          inviteToken: res.inviteToken,
          qrcodeUrl: res.fileID,
        });
      })
      .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
      .finally(() => wx.hideLoading());
  },

  onShareAppMessage() {
    const { inviteToken } = this.data;
    return {
      title: "快来我们的情侣厨房，一起点好吃的～",
      path: `/pages/join/index?token=${inviteToken}`,
    };
  },

  onCopyToken() {
    wx.setClipboardData({
      data: this.data.inviteToken,
      success: () => wx.showToast({ title: "已复制邀请码" }),
    });
  },
});
