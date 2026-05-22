const api = require("./utils/api");

// 云开发「环境 ID」：开发者工具 → 云开发 → 设置 → 环境 ID（形如 cloud1-xxx，不是 AppID）
const CLOUD_ENV_ID = "cloud1-d3g282hhnc5d36b3c";

App({
  globalData: {
    env: CLOUD_ENV_ID,
    openid: "",
    user: null,
    couple: null,
    memberCount: 0,
    isPaired: false,
    unpairRequest: null,
    pendingJoinToken: "",
  },

  onLaunch(options) {
    if (!wx.cloud) {
      console.error("请使用 2.2.3 或以上的基础库以使用云能力");
      return;
    }
    const env = this.globalData.env;
    if (!env || /^wx[0-9a-f]{16}$/i.test(env)) {
      console.error(
        "请在 miniprogram/app.js 顶部填写 CLOUD_ENV_ID（云开发控制台的环境 ID，不是 project.config.json 里的 appid）"
      );
      wx.showModal({
        title: "云环境未配置",
        content:
          "请开通云开发，在控制台复制「环境 ID」填入 app.js 的 CLOUD_ENV_ID，并与开发者工具云开发面板所选环境一致。",
        showCancel: false,
      });
      return;
    }
    wx.cloud.init({
      env,
      traceUser: true,
    });

    const { parseJoinToken } = require("./utils/util");
    const token = parseJoinToken(options.query || {});
    if (token) {
      this.globalData.pendingJoinToken = token;
    }
  },

  refreshUserState() {
    return api.getUserState().then((res) => {
      this.globalData.openid = res.openid;
      this.globalData.user = res.user;
      this.globalData.couple = res.couple;
      this.globalData.memberCount = res.memberCount;
      this.globalData.isPaired = res.isPaired;
      this.globalData.unpairRequest = res.unpairRequest || null;
      return res;
    });
  },
});
