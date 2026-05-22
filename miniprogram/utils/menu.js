/** 默认菜单（可按 couple 扩展为云端菜品） */
const DEFAULT_DISHES = [
  { id: "d1", name: "番茄炒蛋", emoji: "🍳", tags: ["家常菜"] },
  { id: "d2", name: "红烧肉", emoji: "🥩", tags: ["硬菜"] },
  { id: "d3", name: "清炒时蔬", emoji: "🥬", tags: ["清淡"] },
  { id: "d4", name: "酸辣土豆丝", emoji: "🥔", tags: ["家常菜"] },
  { id: "d5", name: "可乐鸡翅", emoji: "🍗", tags: ["硬菜"] },
  { id: "d6", name: "紫菜蛋花汤", emoji: "🍲", tags: ["汤品"] },
  { id: "d7", name: "葱油拌面", emoji: "🍜", tags: ["主食"] },
  { id: "d8", name: "水果沙拉", emoji: "🥗", tags: ["甜品"] },
  { id: "d9", name: "奶茶", emoji: "🧋", tags: ["饮品"] },
  { id: "d10", name: "自定义", emoji: "✨", tags: ["随心点"], custom: true },
];

const STATUS_MAP = {
  pending: { text: "待接单", color: "#ff9500" },
  accepted: { text: "已接单", color: "#007aff" },
  cooking: { text: "制作中", color: "#5856d6" },
  done: { text: "已完成", color: "#34c759" },
  cancelled: { text: "已取消", color: "#8e8e93" },
};

const ROLE_MAP = {
  diner: "食客",
  chef: "主厨",
};

module.exports = {
  DEFAULT_DISHES,
  STATUS_MAP,
  ROLE_MAP,
};
