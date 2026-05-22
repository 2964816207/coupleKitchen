const { STATUS_MAP } = require("./menu");
const { formatTime } = require("./util");

function formatOrders(orders, openid) {
  return (orders || []).map((o) => ({
    ...o,
    statusText: (STATUS_MAP[o.status] || {}).text || o.status,
    statusColor: (STATUS_MAP[o.status] || {}).color || "#999",
    timeText: formatTime(o.createdAt),
    itemsText: (o.items || []).map((i) => `${i.name}×${i.qty}`).join("、"),
    isMine: openid ? o.createdBy === openid : false,
    canCancel: openid ? o.createdBy === openid && o.status === "pending" : false,
  }));
}

function countActiveOrders(orders) {
  return (orders || []).filter((o) =>
    ["pending", "accepted", "cooking"].includes(o.status)
  ).length;
}

module.exports = { formatOrders, countActiveOrders };
