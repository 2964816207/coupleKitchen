const api = require("../../utils/api");
const orderPoll = require("../../utils/order-poll");
const { formatOrders } = require("../../utils/order-format");
const withEasterEggs = require("../../behaviors/with-easter-eggs");

Page({
  behaviors: [withEasterEggs],
  data: {
    orders: [],
    loading: true,
    activeRole: "chef",
  },

  onShow() {
    const app = getApp();
    app.refreshUserState().then((res) => {
      this.setData({ activeRole: res.user?.activeRole || "diner" });
      if (res.user?.activeRole !== "chef") {
        wx.showToast({ title: "请切换为主厨模式", icon: "none" });
      }
      this.loadOrders();
      orderPoll.start(this, (silent) => this.loadOrders(silent));
    });
  },

  onHide() {
    orderPoll.stop(this);
  },

  onUnload() {
    orderPoll.stop(this);
  },

  loadOrders(silent) {
    if (this._orderLoading) return;
    this._orderLoading = true;
    if (!silent) this.setData({ loading: true });
    api
      .listOrders(["pending", "accepted", "cooking"], 50)
      .then((res) => {
        const orders = formatOrders(res.orders || []);
        this.setData({ orders });
      })
      .catch((e) => {
        if (!silent) wx.showToast({ title: e.message, icon: "none" });
      })
      .finally(() => {
        this._orderLoading = false;
        if (!silent) this.setData({ loading: false });
      });
  },

  onAccept(e) {
    this.updateStatus(e.currentTarget.dataset.id, "accepted");
  },

  onCooking(e) {
    this.updateStatus(e.currentTarget.dataset.id, "cooking");
  },

  onDone(e) {
    this.updateStatus(e.currentTarget.dataset.id, "done");
  },

  updateStatus(orderId, status) {
    wx.showLoading({ title: "处理中" });
    api
      .updateOrderStatus(orderId, status)
      .then(() => {
        wx.showToast({ title: "已更新", icon: "success" });
        this.loadOrders(true);
      })
      .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
      .finally(() => wx.hideLoading());
  },
});
