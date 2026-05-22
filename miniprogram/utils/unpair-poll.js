const INTERVAL_MS = 3000;

function notifyUnpaired(page) {
  if (page._unpairHandled) return;
  page._unpairHandled = true;
  wx.showModal({
    title: "已解除配对",
    content: "你们已解除厨房配对，可以重新创建或加入新厨房",
    showCancel: false,
    complete: () => {
      if (typeof page.loadState === "function") {
        page.loadState();
      }
    },
  });
}

function start(page) {
  stop(page);
  const app = getApp();
  page._unpairWasPaired = !!(app.globalData.isPaired);
  page._unpairPollTimer = setInterval(() => {
    app
      .refreshUserState()
      .then((res) => {
        if (page._unpairWasPaired && !res.isPaired && !res.user?.coupleId) {
          stop(page);
          notifyUnpaired(page);
          return;
        }
        if (typeof page.applyState === "function") {
          page.applyState(res);
        }
        page._unpairWasPaired = !!res.isPaired;
      })
      .catch(() => {});
  }, INTERVAL_MS);
}

function stop(page) {
  if (page._unpairPollTimer) {
    clearInterval(page._unpairPollTimer);
    page._unpairPollTimer = null;
  }
}

function sync(page) {
  const app = getApp();
  const isPaired = app.globalData.isPaired;
  const hasUnpairRequest = !!app.globalData.unpairRequest;
  if (isPaired || hasUnpairRequest) {
    start(page);
  } else {
    stop(page);
  }
}

module.exports = {
  start,
  stop,
  sync,
  notifyUnpaired,
  INTERVAL_MS,
};
