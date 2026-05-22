const api = require("./api");

const INTERVAL_MS = 3000;
const KITCHEN_URL = "/pages/kitchen/index";

function notifyPartnerJoined(page, res) {
  if (page._pairJoinHandled) return;
  page._pairJoinHandled = true;

  const app = getApp();
  if (res) {
    app.globalData.user = res.user;
    app.globalData.couple = res.couple;
    app.globalData.memberCount = res.memberCount;
    app.globalData.isPaired = res.isPaired;
  }

  const goKitchen = () => {
    wx.navigateTo({ url: KITCHEN_URL });
  };

  wx.showModal({
    title: "TA 已加入",
    content: "另一半已加入你们的厨房，即将进入厨房",
    showCancel: false,
    complete: () => {
      const role = app.globalData.user?.activeRole;
      if (role === "chef") {
        goKitchen();
        return;
      }
      api
        .setRole("chef")
        .then(() => app.refreshUserState())
        .then(goKitchen)
        .catch(() => goKitchen());
    },
  });
}

function start(page, onPaired) {
  stop(page);
  const app = getApp();
  page._pairPollWasPaired = !!(app.globalData.isPaired);
  page._pairPollMemberCount = app.globalData.memberCount || 0;
  page._pairPollOnPaired = onPaired || ((res) => notifyPartnerJoined(page, res));
  page._pairPollTimer = setInterval(() => {
    app
      .refreshUserState()
      .then((res) => {
        const becamePaired =
          !page._pairPollWasPaired &&
          (res.isPaired || res.memberCount >= 2);
        page._pairPollMemberCount = res.memberCount || 0;
        if (becamePaired) {
          page._pairPollWasPaired = true;
          stop(page);
          if (typeof page._pairPollOnPaired === "function") {
            page._pairPollOnPaired(res);
          }
        }
      })
      .catch(() => {});
  }, INTERVAL_MS);
}

function stop(page) {
  if (page._pairPollTimer) {
    clearInterval(page._pairPollTimer);
    page._pairPollTimer = null;
  }
  page._pairPollOnPaired = null;
}

function sync(page) {
  const app = getApp();
  const waiting =
    app.globalData.user?.coupleId &&
    !app.globalData.isPaired &&
    (app.globalData.memberCount || 0) < 2;
  if (waiting) {
    start(page);
  } else {
    stop(page);
  }
}

module.exports = {
  start,
  stop,
  sync,
  notifyPartnerJoined,
  INTERVAL_MS,
};
