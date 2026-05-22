const INTERVAL_MS = 3000;

function start(page, onTick) {
  stop(page);
  page._orderPollOnTick = onTick;
  page._orderPollTimer = setInterval(() => {
    if (typeof page._orderPollOnTick === "function") {
      page._orderPollOnTick(true);
    }
  }, INTERVAL_MS);
}

function stop(page) {
  if (page._orderPollTimer) {
    clearInterval(page._orderPollTimer);
    page._orderPollTimer = null;
  }
  page._orderPollOnTick = null;
}

module.exports = { start, stop, INTERVAL_MS };
