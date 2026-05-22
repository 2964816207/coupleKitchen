const formatTime = (ts) => {
  if (!ts) return "";
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

const parseJoinToken = (options = {}) => {
  let token = options.token || "";
  if (!token && options.scene) {
    const scene = decodeURIComponent(options.scene);
    token = scene.includes("=") ? scene.split("=")[1] : scene;
  }
  return token;
};

module.exports = {
  formatTime,
  parseJoinToken,
};
