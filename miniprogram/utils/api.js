const callKitchen = (action, data = {}) => {
  return wx.cloud
    .callFunction({
      name: "kitchen",
      data: { action, ...data },
    })
    .then((res) => {
      const result = res.result || {};
      if (!result.success) {
        const err = new Error(result.errMsg || "请求失败");
        err.code = result.code;
        throw err;
      }
      return result;
    })
    .catch((err) => {
      const msg = String(err.errMsg || err.message || "");
      if (msg.includes("FUNCTION_NOT_FOUND") || msg.includes("FunctionName")) {
        wx.showModal({
          title: "云函数未部署",
          content:
            "请在开发者工具中右键 cloudfunctions/kitchen →「上传并部署：云端安装依赖」，并确认云开发环境与 app.js 中 CLOUD_ENV_ID 一致。",
          showCancel: false,
        });
      }
      throw err;
    });
};

module.exports = {
  getUserState: () => callKitchen("getUserState"),
  createCouple: () => callKitchen("createCouple"),
  joinCouple: (token) => callKitchen("joinCouple", { token }),
  getInviteQrcode: (token) => callKitchen("getInviteQrcode", token ? { token } : {}),
  refreshInvite: () => callKitchen("refreshInvite"),
  setRole: (role) => callKitchen("setRole", { role }),
  updateProfile: (data) => callKitchen("updateProfile", data),
  createOrder: (items, remark) => callKitchen("createOrder", { items, remark }),
  updateOrderStatus: (orderId, status) =>
    callKitchen("updateOrderStatus", { orderId, status }),
  listOrders: (status, limit) => callKitchen("listOrders", { status, limit }),
  getMenu: (forEdit) => callKitchen("getMenu", { forEdit: !!forEdit }),
  saveCategory: (data) => callKitchen("saveCategory", data),
  deleteCategory: (id) => callKitchen("deleteCategory", { id }),
  saveDish: (data) => callKitchen("saveDish", data),
  deleteDish: (id, hard) => callKitchen("deleteDish", { id, hard: !!hard }),
  requestUnpair: () => callKitchen("requestUnpair"),
  confirmUnpair: () => callKitchen("confirmUnpair"),
  cancelUnpair: () => callKitchen("cancelUnpair"),
};
