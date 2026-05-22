/** 将分类与菜品组装为分组列表，并解析云存储图片 */
function groupMenu(categories, dishes) {
  const grouped = (categories || []).map((cat) => ({
    categoryId: cat._id,
    categoryName: cat.name,
    dishes: (dishes || []).filter((d) => d.categoryId === cat._id),
  }));
  return grouped;
}

function resolveDishImages(dishes) {
  const fileIds = (dishes || [])
    .map((d) => d.imageFileId)
    .filter((id) => id && id.startsWith("cloud://"));
  if (!fileIds.length) return Promise.resolve(dishes);

  return wx.cloud
    .getTempFileURL({ fileList: [...new Set(fileIds)] })
    .then((res) => {
      const map = {};
      (res.fileList || []).forEach((f) => {
        if (f.fileID && f.tempFileURL) map[f.fileID] = f.tempFileURL;
      });
      return dishes.map((d) => ({
        ...d,
        imageUrl: d.imageFileId ? map[d.imageFileId] || "" : "",
      }));
    })
    .catch(() => dishes);
}

module.exports = {
  groupMenu,
  resolveDishImages,
};
