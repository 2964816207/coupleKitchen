const api = require("../../utils/api");
const orderPoll = require("../../utils/order-poll");
const pairPoll = require("../../utils/pair-poll");
const unpairPoll = require("../../utils/unpair-poll");
const { countActiveOrders } = require("../../utils/order-format");
const { ROLE_MAP } = require("../../utils/menu");
const withEasterEggs = require("../../behaviors/with-easter-eggs");

const avatarDisplayCache = Object.create(null);

Page({
  behaviors: [withEasterEggs],
  data: {
    loading: true,
    user: null,
    couple: null,
    memberCount: 0,
    isPaired: false,
    unpairRequest: null,
    activeRole: "diner",
    roleLabel: "食客",
    pendingCount: 0,
    showInvitePrompt: true,
    avatarDisplayUrl: "",
    roleOptions: [
      { value: "diner", label: "🍽️ 食客" },
      { value: "chef", label: "👨‍🍳 主厨" },
    ],
  },

  onShow() {
    const app = getApp();
    this._waitingForPartner =
      !!app.globalData.user?.coupleId && !app.globalData.isPaired;
    this._pairJoinHandled = false;
    this._unpairHandled = false;
    if (app.globalData.pendingJoinToken) {
      const token = app.globalData.pendingJoinToken;
      app.globalData.pendingJoinToken = "";
      wx.navigateTo({ url: `/pages/join/index?token=${token}` });
      return;
    }
    this.loadState().finally(() => {
      this.syncOrderPoll();
      if (this._waitingForPartner && getApp().globalData.isPaired) {
        pairPoll.notifyPartnerJoined(this);
      } else {
        this.syncPairPoll();
      }
      this.syncUnpairPoll();
    });
  },

  syncUnpairPoll() {
    const app = getApp();
    if (app.globalData.isPaired || app.globalData.unpairRequest) {
      unpairPoll.sync(this);
    } else {
      unpairPoll.stop(this);
    }
  },

  syncPairPoll() {
    const app = getApp();
    if (app.globalData.user?.coupleId && !app.globalData.isPaired) {
      pairPoll.sync(this);
    } else {
      pairPoll.stop(this);
    }
  },

  syncOrderPoll() {
    orderPoll.stop(this);
    const app = getApp();
    const isPaired = app.globalData.isPaired ?? this.data.isPaired;
    const role = app.globalData.user?.activeRole || this.data.activeRole;
    if (isPaired && role === "chef") {
      orderPoll.start(this, () => this.refreshPendingCount());
    }
  },

  onHide() {
    orderPoll.stop(this);
    pairPoll.stop(this);
    unpairPoll.stop(this);
  },

  onUnload() {
    orderPoll.stop(this);
    pairPoll.stop(this);
    unpairPoll.stop(this);
  },

  refreshPendingCount() {
    const app = getApp();
    const isPaired = app.globalData.isPaired ?? this.data.isPaired;
    const role = app.globalData.user?.activeRole || this.data.activeRole;
    if (!isPaired || role !== "chef") return;
    api
      .listOrders(["pending", "accepted", "cooking"], 20)
      .then((orderRes) => {
        const pendingCount = countActiveOrders(orderRes.orders);
        if (pendingCount !== this.data.pendingCount) {
          this.setData({ pendingCount });
        }
      })
      .catch(() => {});
  },

  loadState() {
    const app = getApp();
    this.setData({ loading: true });
    return app
      .refreshUserState()
      .then((res) => {
        this.applyState(res);
        if (res.isPaired && res.user?.activeRole === "chef") {
          return api.listOrders(["pending", "accepted", "cooking"], 20);
        }
        return null;
      })
      .then((orderRes) => {
        if (orderRes) {
          this.setData({ pendingCount: countActiveOrders(orderRes.orders) });
        }
      })
      .catch((e) => {
        wx.showToast({ title: e.message || "加载失败", icon: "none" });
      })
      .finally(() => {
        this.setData({ loading: false });
      });
  },

  applyState(res) {
    const role = res.user?.activeRole || "diner";
    const patch = {
      user: res.user,
      couple: res.couple,
      memberCount: res.memberCount,
      isPaired: res.isPaired,
      unpairRequest: res.unpairRequest || null,
      activeRole: role,
      roleLabel: ROLE_MAP[role] || "食客",
    };
    if (res.isPaired) {
      patch.showInvitePrompt = false;
      pairPoll.stop(this);
    }
    if (!res.isPaired && !res.user?.coupleId) {
      unpairPoll.stop(this);
      patch.unpairRequest = null;
    }
    this.setData(patch);
    this.syncUnpairPoll();
    this.syncAvatarDisplay(res.user);
  },

  syncAvatarDisplay(user) {
    const source = user?.avatarUrl || "";
    if (!source) {
      this._avatarSource = "";
      this._avatarFailed = "";
      if (this.data.avatarDisplayUrl) {
        this.setData({ avatarDisplayUrl: "" });
      }
      return;
    }
    if (source === this._avatarFailed) {
      if (this.data.avatarDisplayUrl) {
        this.setData({ avatarDisplayUrl: "" });
      }
      return;
    }
    if (source === this._avatarSource && this.data.avatarDisplayUrl) {
      return;
    }
    this._avatarSource = source;
    this.resolveAvatarDisplay(source).then((displayUrl) => {
      if (this._avatarSource !== source) return;
      if (displayUrl !== this.data.avatarDisplayUrl) {
        this.setData({ avatarDisplayUrl: displayUrl });
      }
    });
  },

  resolveAvatarDisplay(source) {
    if (!source) return Promise.resolve("");
    if (source.startsWith("cloud://")) {
      if (avatarDisplayCache[source]) {
        return Promise.resolve(avatarDisplayCache[source]);
      }
      return wx.cloud
        .getTempFileURL({ fileList: [source] })
        .then((r) => {
          const temp = r.fileList?.[0]?.tempFileURL || "";
          if (temp) avatarDisplayCache[source] = temp;
          return temp;
        })
        .catch(() => "");
    }
    if (
      source.startsWith("http://") ||
      source.startsWith("https://") ||
      source.startsWith("wxfile://")
    ) {
      return Promise.resolve(source);
    }
    return Promise.resolve("");
  },

  onAvatarError() {
    const source = this._avatarSource || this.data.user?.avatarUrl || "";
    this._avatarFailed = source;
    if (source && avatarDisplayCache[source]) {
      delete avatarDisplayCache[source];
    }
    if (this.data.avatarDisplayUrl) {
      this.setData({ avatarDisplayUrl: "" });
    }
  },

  onGoJoin() {
    wx.navigateTo({ url: "/pages/join/index" });
  },

  onRequestUnpair() {
    wx.showModal({
      title: "解除配对",
      content: "发起后需 TA 同意才会解除，确定继续吗？",
      confirmText: "发起申请",
      success: (r) => {
        if (!r.confirm) return;
        wx.showLoading({ title: "提交中" });
        api
          .requestUnpair()
          .then(() => getApp().refreshUserState())
          .then((res) => {
            this.applyState(res);
            wx.showToast({ title: "已发起，等待 TA 确认", icon: "none" });
          })
          .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
          .finally(() => wx.hideLoading());
      },
    });
  },

  onConfirmUnpair() {
    wx.showModal({
      title: "同意解除配对",
      content: "同意后双方将解除厨房配对，确定吗？",
      confirmText: "同意",
      success: (r) => {
        if (!r.confirm) return;
        wx.showLoading({ title: "处理中" });
        api
          .confirmUnpair()
          .then(() => getApp().refreshUserState())
          .then((res) => {
            this.applyState(res);
            unpairPoll.notifyUnpaired(this);
          })
          .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
          .finally(() => wx.hideLoading());
      },
    });
  },

  onCancelUnpair() {
    wx.showLoading({ title: "撤销中" });
    api
      .cancelUnpair()
      .then(() => getApp().refreshUserState())
      .then((res) => {
        this.applyState(res);
        wx.showToast({ title: "已撤销申请", icon: "success" });
      })
      .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
      .finally(() => wx.hideLoading());
  },

  onCreateKitchen() {
    wx.showLoading({ title: "创建中" });
    api
      .createCouple()
      .then(() => getApp().refreshUserState())
      .then((res) => {
        this.applyState(res);
        this.setData({ showInvitePrompt: true });
      })
      .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
      .finally(() => wx.hideLoading());
  },

  onGoInvite() {
    wx.navigateTo({ url: "/pages/invite/index" });
  },

  onSkipInvite() {
    this.setData({ showInvitePrompt: false });
  },

  onRoleChange(e) {
    const role = e.detail;
    if (!role || role === this.data.activeRole) return;
    this.switchRole(role);
  },

  onSwitchRole(e) {
    const role = e.currentTarget.dataset.role;
    if (role === this.data.activeRole) return;
    this.switchRole(role);
  },

  switchRole(role) {
    wx.showLoading({ title: "切换中" });
    api
      .setRole(role)
      .then(() => getApp().refreshUserState())
      .then((res) => {
        this.applyState(res);
        this.syncOrderPoll();
        this.refreshPendingCount();
        wx.showToast({ title: `已切换为${ROLE_MAP[role]}`, icon: "success" });
      })
      .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
      .finally(() => wx.hideLoading());
  },

  onNav(e) {
    const url = e.currentTarget.dataset.url;
    if (url.includes("/pages/menu/index") && !url.includes("edit=1") && this.data.activeRole !== "diner") {
      wx.navigateTo({ url: "/pages/menu/index" });
      return;
    }
    if (url === "/pages/kitchen/index" && this.data.activeRole !== "chef") {
      wx.showModal({
        title: "提示",
        content: "当前是食客模式，切换到主厨才能接单",
        confirmText: "切换",
        success: (r) => {
          if (r.confirm) this.onSwitchRole({ currentTarget: { dataset: { role: "chef" } } });
        },
      });
      return;
    }
    wx.navigateTo({ url });
  },

  onChooseAvatar(e) {
    const { avatarUrl } = e.detail;
    if (!avatarUrl) return;
    const app = getApp();
    const cloudPath = `avatar/${app.globalData.openid || app.globalData.user?.coupleId || "tmp"}_${Date.now()}.jpg`;
    wx.showLoading({ title: "保存中" });
    wx.cloud
      .uploadFile({ cloudPath, filePath: avatarUrl })
      .then((up) => api.updateProfile({ avatarUrl: up.fileID }))
      .then(() => getApp().refreshUserState())
      .then((res) => this.applyState(res))
      .catch((err) =>
        wx.showToast({ title: err.message || "头像保存失败", icon: "none" })
      )
      .finally(() => wx.hideLoading());
  },

  saveNickname(nickname) {
    const prev = (this.data.user?.nickname || "").trim();
    if (!nickname || nickname === prev) return;
    if (this._savingNickname === nickname) return;
    this._savingNickname = nickname;
    api
      .updateProfile({ nickname })
      .then(() => getApp().refreshUserState())
      .then((res) => this.applyState(res))
      .catch((e) => wx.showToast({ title: e.message || "保存失败", icon: "none" }))
      .finally(() => {
        if (this._savingNickname === nickname) this._savingNickname = null;
      });
  },

  onNicknameInput(e) {
    const nickname = (e.detail.value || "").trim();
    if (!nickname) return;
    this.saveNickname(nickname);
  },

  onNicknameBlur(e) {
    const nickname = (e.detail.value || "").trim();
    if (!nickname) return;
    this.saveNickname(nickname);
  },
});
