const api = require("../../utils/api");
const { groupMenu, resolveDishImages } = require("./menu-util");
const withEasterEggs = require("../../behaviors/with-easter-eggs");

const DISH_PLACEHOLDER = "/images/dish-placeholder.svg";

Page({
  behaviors: [withEasterEggs],
  data: {
    loading: true,
    dishPlaceholder: DISH_PLACEHOLDER,
    categories: [],
    dishes: [],
    groupedMenu: [],
    activeCategoryId: "",
    scrollIntoView: "",
    cart: {},
    cartCount: 0,
    remark: "",
    showCustom: false,
    customName: "",
    isPaired: false,
    activeRole: "diner",
    editMode: false,
    canOrder: false,
    showDishPopup: false,
    showCategoryPopup: false,
    editingDish: null,
    editingCategory: null,
    dishForm: { name: "", categoryId: "", imageFileId: "" },
    categoryForm: { name: "" },
    dishImageList: [],
    categoryOptions: [],
    onDishImageUpload: null,
    actionSheetVisible: false,
    actionSheetActions: [],
    actionSheetTarget: null,
    dialogVisible: false,
    dialogTitle: "",
    dialogContent: "",
    dialogAction: "",
    dialogPayload: null,
    dialogFooter: {
      layout: "horizontal",
      buttons: [
        { text: "取消", type: "default" },
        { text: "确定", type: "primary" },
      ],
    },
  },

  _observer: null,

  onLoad() {
    this.setData({
      onDishImageUpload: (file) => this.uploadDishImage(file),
    });
  },

  onShow() {
    const app = getApp();
    app.refreshUserState().then((res) => {
      const role = res.user?.activeRole || "diner";
      const editMode = this.data.editMode && role === "chef";
      this.setData({
        isPaired: res.isPaired,
        activeRole: role,
        editMode,
        canOrder: role === "diner" && !editMode,
      });
      wx.setNavigationBarTitle({
        title: editMode && role === "chef" ? "编辑菜单" : "点单",
      });
      this.loadMenu();
    });
  },

  onUnload() {
    this.disconnectObserver();
  },

  loadMenu() {
    const { editMode } = this.data;
    this.setData({ loading: true });
    api
      .getMenu(editMode)
      .then((res) => {
        const categories = res.categories || [];
        const dishes = res.dishes || [];
        return resolveDishImages(dishes).then((withImg) => ({
          categories,
          dishes: withImg,
        }));
      })
      .then(({ categories, dishes }) => {
        const groupedMenu = groupMenu(categories, dishes).filter(
          (g) => editMode || g.dishes.length > 0
        );
        const visibleCategories = editMode
          ? categories
          : categories.filter((c) =>
              dishes.some((d) => d.categoryId === c._id && d.enabled !== false)
            );
        const activeCategoryId =
          this.data.activeCategoryId ||
          groupedMenu[0]?.categoryId ||
          categories[0]?._id ||
          "";
        const categoryOptions = categories.map((c) => ({
          text: c.name,
          value: c._id,
        }));
        this.setData({
          categories: visibleCategories,
          dishes,
          groupedMenu,
          activeCategoryId,
          categoryOptions,
        });
        if (!editMode) {
          wx.nextTick(() => this.setupSectionObserver());
        }
      })
      .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
      .finally(() => this.setData({ loading: false }));
  },

  setupSectionObserver() {
    this.disconnectObserver();
    const { groupedMenu } = this.data;
    if (!groupedMenu.length) return;
    this._observer = wx.createIntersectionObserver(this, {
      observeAll: true,
    });
    this._observer
      .relativeTo(".dish-scroll", { top: 0, bottom: 0 })
      .observe(".menu-section", (res) => {
        if (res.intersectionRatio > 0) {
          const id = res.dataset.category;
          if (id && id !== this.data.activeCategoryId) {
            this.setData({ activeCategoryId: id });
          }
        }
      });
  },

  disconnectObserver() {
    if (this._observer) {
      this._observer.disconnect();
      this._observer = null;
    }
  },

  onCategoryTap(e) {
    const { id } = e.currentTarget.dataset;
    this.setData({
      activeCategoryId: id,
      scrollIntoView: `cat-${id}`,
    });
    setTimeout(() => this.setData({ scrollIntoView: "" }), 400);
  },

  onToggleEdit() {
    const { activeRole, editMode } = this.data;
    if (activeRole !== "chef") {
      wx.showToast({ title: "请切换为主厨模式", icon: "none" });
      return;
    }
    const next = !editMode;
    this.setData({
      editMode: next,
      canOrder: !next && activeRole === "diner",
    });
    wx.setNavigationBarTitle({ title: next ? "编辑菜单" : "点单" });
    this.loadMenu();
  },

  onAddCategory() {
    this.setData({
      showCategoryPopup: true,
      editingCategory: null,
      categoryForm: { name: "" },
    });
  },

  onEditCategory(e) {
    const { id } = e.currentTarget.dataset;
    const cat = this.data.categories.find((c) => c._id === id);
    if (!cat) return;
    this.setData({
      showCategoryPopup: true,
      editingCategory: cat,
      categoryForm: { name: cat.name },
    });
  },

  onCategoryNameInput(e) {
    const v = e.detail?.value !== undefined ? e.detail.value : e.detail;
    this.setData({ "categoryForm.name": v || "" });
  },

  onSaveCategory() {
    const name = (this.data.categoryForm.name || "").trim();
    if (!name) {
      wx.showToast({ title: "请输入分类名", icon: "none" });
      return;
    }
    const { editingCategory } = this.data;
    wx.showLoading({ title: "保存中" });
    api
      .saveCategory({
        id: editingCategory?._id,
        name,
      })
      .then(() => {
        wx.showToast({ title: "已保存", icon: "success" });
        this.setData({ showCategoryPopup: false });
        this.loadMenu();
      })
      .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
      .finally(() => wx.hideLoading());
  },

  onCloseCategoryPopup() {
    this.setData({ showCategoryPopup: false });
  },

  onDeleteCategory() {
    const { editingCategory } = this.data;
    if (!editingCategory) return;
    this.confirmDeleteCategory(editingCategory, { closeCategoryPopup: true });
  },

  onCategoryLongPress(e) {
    if (!this.data.editMode) return;
    const { id } = e.currentTarget.dataset;
    const cat = this.data.categories.find((c) => c._id === id);
    if (!cat) return;
    this.setData({
      actionSheetVisible: true,
      actionSheetTarget: { type: "category", item: cat },
      actionSheetActions: [
        { text: "编辑分类" },
        { text: "删除分类", danger: true },
      ],
    });
  },

  onAddDish() {
    const categoryId =
      this.data.activeCategoryId || this.data.categories[0]?._id || "";
    this.openDishForm(null, categoryId);
  },

  onEditDish(e) {
    const { id } = e.currentTarget.dataset;
    const dish = this.data.dishes.find((d) => d._id === id);
    if (!dish) return;
    this.openDishForm(dish);
  },

  onDishTap(e) {
    if (!this.data.editMode) return;
    this.onEditDish(e);
  },

  onDishLongPress(e) {
    if (!this.data.editMode) return;
    const { id } = e.currentTarget.dataset;
    const dish = this.data.dishes.find((d) => d._id === id);
    if (!dish || dish.custom) return;
    this.setData({
      actionSheetVisible: true,
      actionSheetTarget: { type: "dish", item: dish },
      actionSheetActions: [
        { text: "编辑菜品" },
        { text: "删除菜品", danger: true },
      ],
    });
  },

  openDishForm(dish, defaultCategoryId) {
    const list = [];
    if (dish?.imageFileId) {
      list.push({
        url: dish.imageUrl || dish.imageFileId,
        status: "done",
      });
    }
    this.setData({
      showDishPopup: true,
      editingDish: dish,
      dishForm: {
        name: dish?.name || "",
        categoryId: dish?.categoryId || defaultCategoryId || "",
        imageFileId: dish?.imageFileId || "",
      },
      dishImageList: list,
    });
  },

  onDishNameInput(e) {
    const v = e.detail?.value !== undefined ? e.detail.value : e.detail;
    this.setData({ "dishForm.name": v || "" });
  },

  uploadDishImage(file) {
    const path = file?.path;
    if (!path) return Promise.reject(new Error("无效图片"));
    const app = getApp();
    const cloudPath = `menu/${app.globalData.user?.coupleId || "tmp"}_${Date.now()}.jpg`;
    return wx.cloud
      .uploadFile({ cloudPath, filePath: path })
      .then((up) => up.fileID);
  },

  onDishCategoryChange(e) {
    const detail = e.detail;
    const categoryId = Array.isArray(detail) ? detail[0] : detail;
    if (!categoryId) return;
    this.setData({ "dishForm.categoryId": categoryId });
  },

  onDishImageChange(e) {
    const files = e.detail || [];
    if (!files.length) {
      this.setData({ dishImageList: [], "dishForm.imageFileId": "" });
      return;
    }
    const done = files.find((f) => f.status === "done");
    const uploading = files.some((f) => f.status === "uploading");
    if (uploading) {
      this.setData({ dishImageList: files });
      return;
    }
    if (files.some((f) => f.status === "error")) {
      wx.showToast({ title: "上传失败", icon: "none" });
    }
    const fileId =
      done?.url && String(done.url).startsWith("cloud://") ? done.url : "";
    this.setData({
      dishImageList: files.filter((f) => f.status !== "error"),
      "dishForm.imageFileId": fileId,
    });
  },

  onSaveDish() {
    const { dishForm, editingDish } = this.data;
    const name = (dishForm.name || "").trim();
    if (!name) {
      wx.showToast({ title: "请输入菜名", icon: "none" });
      return;
    }
    if (!dishForm.categoryId) {
      wx.showToast({ title: "请选择分类", icon: "none" });
      return;
    }
    wx.showLoading({ title: "保存中" });
    api
      .saveDish({
        id: editingDish?._id,
        name,
        categoryId: dishForm.categoryId,
        imageFileId: dishForm.imageFileId || "",
      })
      .then(() => {
        wx.showToast({ title: "已保存", icon: "success" });
        this.setData({ showDishPopup: false });
        this.loadMenu();
      })
      .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
      .finally(() => wx.hideLoading());
  },

  onCloseDishPopup() {
    this.setData({ showDishPopup: false });
  },

  onDeleteDish() {
    const { editingDish } = this.data;
    if (!editingDish) return;
    this.confirmDeleteDish(editingDish, { hard: true, closeDishPopup: true });
  },

  onActionSheetClose() {
    this.setData({ actionSheetVisible: false });
  },

  onActionSheetAction(e) {
    const [action] = e.detail || [];
    const target = this.data.actionSheetTarget;
    this.setData({ actionSheetVisible: false });
    if (!action || !target) return;
    if (target.type === "category") {
      if (action.text === "编辑分类") {
        this.onEditCategory({ currentTarget: { dataset: { id: target.item._id } } });
      }
      if (action.text === "删除分类") this.confirmDeleteCategory(target.item);
    }
    if (target.type === "dish") {
      if (action.text === "编辑菜品") this.openDishForm(target.item);
      if (action.text === "删除菜品") {
        this.confirmDeleteDish(target.item, { hard: true });
      }
    }
  },

  confirmDeleteCategory(cat, options = {}) {
    this.setData({
      dialogVisible: true,
      dialogTitle: "删除分类",
      dialogContent: `确定删除「${cat.name}」及其下全部菜品？删除后不可恢复。`,
      dialogAction: "deleteCategory",
      dialogPayload: {
        categoryId: cat._id,
        closeCategoryPopup: !!options.closeCategoryPopup,
      },
    });
  },

  confirmDeleteDish(dish, options = {}) {
    this.setData({
      dialogVisible: true,
      dialogTitle: "删除菜品",
      dialogContent: `确定删除「${dish.name}」？删除后不可恢复。`,
      dialogAction: "deleteDish",
      dialogPayload: {
        dishId: dish._id,
        hard: !!options.hard,
        closeDishPopup: !!options.closeDishPopup,
      },
    });
  },

  onDialogClose() {
    this.setData({
      dialogVisible: false,
      dialogAction: "",
      dialogPayload: null,
    });
  },

  onDialogButtonTap(e) {
    const btn = e.detail;
    if (!btn || btn.text !== "确定") {
      this.onDialogClose();
      return;
    }
    const { dialogAction, dialogPayload } = this.data;
    this.onDialogClose();
    if (dialogAction === "deleteCategory" && dialogPayload) {
      this.executeDeleteCategory(dialogPayload);
    } else if (dialogAction === "deleteDish" && dialogPayload) {
      this.executeDeleteDish(dialogPayload);
    }
  },

  executeDeleteCategory(payload) {
    wx.showLoading({ title: "删除中" });
    const { categoryId } = payload;
    const dishIds = this.data.dishes
      .filter((d) => d.categoryId === categoryId)
      .map((d) => d._id);

    const removeDishes = dishIds.length
      ? Promise.all(dishIds.map((id) => api.deleteDish(id, true)))
      : Promise.resolve();

    removeDishes
      .then(() => api.deleteCategory(categoryId))
      .then(() => {
        wx.showToast({ title: "已删除", icon: "success" });
        const patch = {};
        if (payload.closeCategoryPopup) {
          patch.showCategoryPopup = false;
          patch.editingCategory = null;
        }
        if (Object.keys(patch).length) this.setData(patch);
        this.loadMenu();
      })
      .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
      .finally(() => wx.hideLoading());
  },

  executeDeleteDish(payload) {
    wx.showLoading({ title: "删除中" });
    api
      .deleteDish(payload.dishId, payload.hard)
      .then(() => {
        wx.showToast({ title: "已删除", icon: "success" });
        const patch = {};
        if (payload.closeDishPopup) {
          patch.showDishPopup = false;
          patch.editingDish = null;
        }
        if (Object.keys(patch).length) this.setData(patch);
        this.loadMenu();
      })
      .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
      .finally(() => wx.hideLoading());
  },

  getCartList() {
    const { cart, dishes } = this.data;
    return Object.keys(cart)
      .filter((k) => cart[k] > 0)
      .map((id) => {
        const dish = dishes.find((d) => d._id === id) || {
          _id: id,
          name: id.startsWith("custom_") ? id.replace("custom_", "") : id,
        };
        return {
          dishId: id,
          name: dish.name,
          qty: cart[id],
        };
      });
  },

  updateCartCount() {
    const { cart } = this.data;
    const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
    this.setData({ cartCount });
  },

  onStepperChange(e) {
    const { id } = e.currentTarget.dataset;
    const val = Math.max(0, Number(e.detail) || 0);
    const dish = this.data.dishes.find((d) => d._id === id);
    if (dish && dish.custom && val > (this.data.cart[id] || 0)) {
      this.setData({ showCustom: true, customName: "" });
      return;
    }
    const cart = { ...this.data.cart };
    if (val <= 0) delete cart[id];
    else cart[id] = val;
    this.setData({ cart });
    this.updateCartCount();
  },

  onCustomInput(e) {
    const v = e.detail?.value !== undefined ? e.detail.value : e.detail;
    this.setData({ customName: v || "" });
  },

  onCancelCustom() {
    this.setData({ showCustom: false });
  },

  onConfirmCustom() {
    const name = (this.data.customName || "").trim();
    if (!name) {
      wx.showToast({ title: "请输入菜名", icon: "none" });
      return;
    }
    const id = `custom_${name}`;
    const cart = { ...this.data.cart };
    cart[id] = (cart[id] || 0) + 1;
    this.setData({ showCustom: false, customName: "", cart });
    this.updateCartCount();
  },

  onRemarkChange(e) {
    const v = e.detail?.value !== undefined ? e.detail.value : e.detail;
    this.setData({ remark: v || "" });
  },

  onSubmit() {
    const items = this.getCartList().map((x) => ({
      dishId: x.dishId,
      name: x.name,
      qty: x.qty,
    }));
    if (!items.length) {
      wx.showToast({ title: "请先选菜", icon: "none" });
      return;
    }
    wx.showLoading({ title: "下单中" });
    api
      .createOrder(items, this.data.remark)
      .then(() => {
        wx.showToast({ title: "下单成功", icon: "success" });
        this.setData({ cart: {}, cartCount: 0, remark: "" });
        setTimeout(() => {
          wx.navigateTo({ url: "/pages/order-list/index" });
        }, 800);
      })
      .catch((e) => wx.showToast({ title: e.message, icon: "none" }))
      .finally(() => wx.hideLoading());
  },
});
