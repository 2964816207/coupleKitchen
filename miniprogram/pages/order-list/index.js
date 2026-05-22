const api = require("../../utils/api");
const orderPoll = require("../../utils/order-poll");
const { formatOrders } = require("../../utils/order-format");
const withEasterEggs = require("../../behaviors/with-easter-eggs");

Page({
  behaviors: [withEasterEggs],
  data: {
    orders: [],
    loading: true,
    openid: "",
    isPaired: false,
  },

  onShow() {
    const app = getApp();
    app.refreshUserState().then((res) => {
      this.setData({
        openid: res.openid,
        isPaired: res.isPaired,
      });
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
    const openid = this.data.openid || getApp().globalData.openid;
    api
      .listOrders(null, 80)
      .then((res) => {
        const orders = formatOrders(res.orders || [], openid);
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

  onCancel(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: "取消订单",
      content: "确定取消这份点单吗？",
      success: (r) => {
        if (!r.confirm) return;
        wx.showLoading({ title: "取消中" });
        api
          .updateOrderStatus(id, "cancelled")
          .then(() => {
            wx.showToast({ title: "已取消", icon: "success" });
            this.loadOrders(true);
          })
          .catch((err) => wx.showToast({ title: err.message, icon: "none" }))
          .finally(() => wx.hideLoading());
      },
    });
  },
});
