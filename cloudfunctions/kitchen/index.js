const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();
const _ = db.command;

const INVITE_EXPIRE_MS = 72 * 60 * 60 * 1000;
const COLLECTIONS = [
  "couples",
  "users",
  "invites",
  "orders",
  "menu_categories",
  "menu_dishes",
];

const SEED_DISHES = [
  { id: "d1", name: "番茄炒蛋", emoji: "🍳", tags: ["家常菜"] },
  { id: "d2", name: "红烧肉", emoji: "🥩", tags: ["硬菜"] },
  { id: "d3", name: "清炒时蔬", emoji: "🥬", tags: ["清淡"] },
  { id: "d4", name: "酸辣土豆丝", emoji: "🥔", tags: ["家常菜"] },
  { id: "d5", name: "可乐鸡翅", emoji: "🍗", tags: ["硬菜"] },
  { id: "d6", name: "紫菜蛋花汤", emoji: "🍲", tags: ["汤品"] },
  { id: "d7", name: "葱油拌面", emoji: "🍜", tags: ["主食"] },
  { id: "d8", name: "水果沙拉", emoji: "🥗", tags: ["甜品"] },
  { id: "d9", name: "奶茶", emoji: "🧋", tags: ["饮品"] },
  { id: "d10", name: "自定义", emoji: "✨", tags: ["其他"], custom: true },
];

function randomToken(len = 8) {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < len; i++) {
    s += chars[Math.floor(Math.random() * chars.length)];
  }
  return s;
}

function fail(errMsg, code = -1) {
  return { success: false, errMsg, code };
}

function ok(data = {}) {
  return { success: true, ...data };
}

async function ensureCollections() {
  for (const name of COLLECTIONS) {
    try {
      await db.createCollection(name);
    } catch (e) {
      // 已存在则忽略
    }
  }
}

async function getOpenId() {
  const wxContext = cloud.getWXContext();
  return wxContext.OPENID;
}

async function getUserDoc(openid) {
  const res = await db
    .collection("users")
    .where({ _openid: openid })
    .limit(1)
    .get();
  return res.data[0] || null;
}

async function upsertUser(openid, patch) {
  const existing = await getUserDoc(openid);
  const now = Date.now();
  if (existing) {
    await db
      .collection("users")
      .doc(existing._id)
      .update({
        data: { ...patch, updatedAt: now },
      });
    return { ...existing, ...patch, updatedAt: now };
  }
  const data = {
    _openid: openid,
    coupleId: "",
    activeRole: "diner",
    nickname: "",
    avatarUrl: "",
    createdAt: now,
    updatedAt: now,
    ...patch,
  };
  const addRes = await db.collection("users").add({ data });
  return { _id: addRes._id, ...data };
}

async function getCouple(coupleId) {
  if (!coupleId) return null;
  try {
    const res = await db.collection("couples").doc(coupleId).get();
    return res.data;
  } catch (e) {
    return null;
  }
}

async function createInvite(coupleId, creatorOpenId) {
  const token = randomToken(8);
  const now = Date.now();
  await db.collection("invites").add({
    data: {
      token,
      coupleId,
      creatorOpenId,
      expireAt: now + INVITE_EXPIRE_MS,
      used: false,
      createdAt: now,
    },
  });
  return token;
}

async function getValidInvite(token) {
  const res = await db
    .collection("invites")
    .where({ token, used: false })
    .limit(1)
    .get();
  const invite = res.data[0];
  if (!invite) return null;
  if (invite.expireAt < Date.now()) return null;
  return invite;
}

async function leaveSoloKitchen(openid, coupleId) {
  const couple = await getCouple(coupleId);
  if (!couple) {
    await upsertUser(openid, { coupleId: "" });
    return;
  }
  const members = couple.memberOpenIds || [];
  if (members.length >= 2) {
    throw new Error("已配对厨房需双方同意才能解除");
  }
  const newMembers = members.filter((id) => id !== openid);
  await db.collection("couples").doc(coupleId).update({
    data: { memberOpenIds: newMembers, updatedAt: Date.now() },
  });
  await upsertUser(openid, { coupleId: "" });
}

async function executeUnpair(coupleId) {
  const couple = await getCouple(coupleId);
  if (!couple) return;
  const members = couple.memberOpenIds || [];
  for (const memberOpenId of members) {
    await upsertUser(memberOpenId, { coupleId: "" });
  }
  await db.collection("couples").doc(coupleId).update({
    data: {
      memberOpenIds: [],
      unpairRequest: null,
      updatedAt: Date.now(),
    },
  });
}

function buildUnpairInfo(couple, openid) {
  if (!couple?.unpairRequest) return null;
  return {
    requestedBy: couple.unpairRequest.requestedBy,
    requestedAt: couple.unpairRequest.requestedAt,
    requestedByMe: couple.unpairRequest.requestedBy === openid,
  };
}

async function handleGetUserState() {
  const openid = await getOpenId();
  await ensureCollections();
  let user = await getUserDoc(openid);
  if (!user) {
    user = await upsertUser(openid, {});
  }
  let couple = null;
  let memberCount = 0;
  if (user.coupleId) {
    couple = await getCouple(user.coupleId);
    memberCount = couple ? (couple.memberOpenIds || []).length : 0;
  }
  return ok({
    openid,
    user,
    couple,
    memberCount,
    isPaired: memberCount >= 2,
    unpairRequest: buildUnpairInfo(couple, openid),
  });
}

async function handleCreateCouple() {
  const openid = await getOpenId();
  await ensureCollections();
  let user = await getUserDoc(openid);
  if (!user) {
    user = await upsertUser(openid, {});
  }
  if (user.coupleId) {
    const couple = await getCouple(user.coupleId);
    const inviteRes = await db
      .collection("invites")
      .where({ coupleId: user.coupleId, used: false })
      .get();
    const validInvites = (inviteRes.data || [])
      .filter((i) => i.expireAt >= Date.now())
      .sort((a, b) => b.createdAt - a.createdAt);
    let inviteToken = validInvites[0]?.token;
    if (!inviteToken && (couple.memberOpenIds || []).length < 2) {
      inviteToken = await createInvite(user.coupleId, openid);
    }
    return ok({
      coupleId: user.coupleId,
      inviteToken,
      memberCount: (couple?.memberOpenIds || []).length,
    });
  }

  const now = Date.now();
  const coupleRes = await db.collection("couples").add({
    data: {
      name: "我们的厨房",
      memberOpenIds: [openid],
      createdAt: now,
      updatedAt: now,
    },
  });
  const coupleId = coupleRes._id;
  await upsertUser(openid, { coupleId });
  const inviteToken = await createInvite(coupleId, openid);
  return ok({ coupleId, inviteToken, memberCount: 1 });
}

async function handleJoinCouple(event) {
  const openid = await getOpenId();
  const { token } = event;
  if (!token) return fail("缺少邀请码");

  const invite = await getValidInvite(token);
  if (!invite) return fail("邀请已失效，请让对方重新分享");

  if (invite.creatorOpenId === openid) {
    return fail("无需加入自己的厨房");
  }

  const couple = await getCouple(invite.coupleId);
  if (!couple) return fail("厨房不存在");

  const members = couple.memberOpenIds || [];
  if (members.includes(openid)) {
    await upsertUser(openid, { coupleId: invite.coupleId });
    return ok({ coupleId: invite.coupleId, memberCount: members.length });
  }

  if (members.length >= 2) {
    return fail("该厨房已满员");
  }

  let user = await getUserDoc(openid);
  if (user && user.coupleId && user.coupleId !== invite.coupleId) {
    const currentCouple = await getCouple(user.coupleId);
    const currentMembers = currentCouple?.memberOpenIds || [];
    if (currentMembers.length >= 2) {
      return fail("你已绑定其他厨房，需先解除配对");
    }
    if (currentMembers.length === 1 && currentMembers[0] === openid) {
      await leaveSoloKitchen(openid, user.coupleId);
      user = await getUserDoc(openid);
    } else {
      return fail("你已绑定其他厨房");
    }
  }

  await db
    .collection("couples")
    .doc(invite.coupleId)
    .update({
      data: {
        memberOpenIds: _.push(openid),
        updatedAt: Date.now(),
      },
    });

  await upsertUser(openid, { coupleId: invite.coupleId, activeRole: "diner" });

  await db
    .collection("invites")
    .doc(invite._id)
    .update({
      data: { used: true, usedBy: openid, usedAt: Date.now() },
    });

  const updated = await getCouple(invite.coupleId);
  return ok({
    coupleId: invite.coupleId,
    memberCount: (updated.memberOpenIds || []).length,
  });
}

async function handleGetInviteQrcode(event) {
  const openid = await getOpenId();
  const user = await getUserDoc(openid);
  if (!user || !user.coupleId) return fail("请先创建厨房");

  let token = event.token;
  if (!token) {
    const couple = await getCouple(user.coupleId);
    if ((couple?.memberOpenIds || []).length >= 2) {
      return fail("厨房已满员");
    }
    const inviteRes = await db
      .collection("invites")
      .where({ coupleId: user.coupleId, used: false })
      .get();
    const validInvites = (inviteRes.data || [])
      .filter((i) => i.expireAt >= Date.now())
      .sort((a, b) => b.createdAt - a.createdAt);
    const existing = validInvites[0];
    if (existing && existing.expireAt >= Date.now()) {
      token = existing.token;
    } else {
      token = await createInvite(user.coupleId, openid);
    }
  }

  const scene = token.length <= 32 ? token : token.slice(0, 32);
  const resp = await cloud.openapi.wxacode.getUnlimited({
    page: "pages/join/index",
    scene,
    checkPath: false,
  });
  const upload = await cloud.uploadFile({
    cloudPath: `invite/${user.coupleId}_${Date.now()}.png`,
    fileContent: resp.buffer,
  });
  return ok({ fileID: upload.fileID, inviteToken: token });
}

async function handleRefreshInvite() {
  const openid = await getOpenId();
  const user = await getUserDoc(openid);
  if (!user || !user.coupleId) return fail("请先创建厨房");

  const couple = await getCouple(user.coupleId);
  if ((couple?.memberOpenIds || []).length >= 2) {
    return fail("厨房已满员，无需邀请");
  }

  const oldInvites = await db
    .collection("invites")
    .where({ coupleId: user.coupleId, used: false })
    .get();
  for (const inv of oldInvites.data || []) {
    await db.collection("invites").doc(inv._id).update({ data: { used: true } });
  }

  const inviteToken = await createInvite(user.coupleId, openid);
  return ok({ inviteToken });
}

async function handleSetRole(event) {
  const openid = await getOpenId();
  const { role } = event;
  if (!["diner", "chef"].includes(role)) return fail("无效角色");

  const user = await getUserDoc(openid);
  if (!user || !user.coupleId) return fail("请先绑定厨房");

  const updated = await upsertUser(openid, {
    activeRole: role,
    roleUpdatedAt: Date.now(),
  });
  return ok({ user: updated });
}

async function handleUpdateProfile(event) {
  const openid = await getOpenId();
  const { nickname, avatarUrl } = event;
  const patch = {};
  if (nickname !== undefined) patch.nickname = nickname;
  if (avatarUrl !== undefined) patch.avatarUrl = avatarUrl;
  const updated = await upsertUser(openid, patch);
  return ok({ user: updated });
}

function genOrderNo() {
  const d = new Date();
  const p = (n, l = 2) => String(n).padStart(l, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${p(Math.floor(Math.random() * 1000), 3)}`;
}

async function handleCreateOrder(event) {
  const openid = await getOpenId();
  const { items, remark } = event;
  if (!items || !items.length) return fail("请选择菜品");

  const user = await getUserDoc(openid);
  if (!user || !user.coupleId) return fail("请先绑定厨房");
  if (user.activeRole !== "diner") return fail("请切换到「食客」模式再点单");

  const couple = await getCouple(user.coupleId);
  if (!couple || (couple.memberOpenIds || []).length < 2) {
    return fail("请先邀请另一半加入厨房");
  }

  const now = Date.now();
  const order = {
    coupleId: user.coupleId,
    orderNo: genOrderNo(),
    items,
    status: "pending",
    remark: remark || "",
    createdBy: openid,
    createdAsRole: "diner",
    acceptedBy: null,
    acceptedAsRole: null,
    createdAt: now,
    updatedAt: now,
  };

  const addRes = await db.collection("orders").add({ data: order });
  return ok({ orderId: addRes._id, order: { ...order, _id: addRes._id } });
}

async function handleUpdateOrderStatus(event) {
  const openid = await getOpenId();
  const { orderId, status } = event;
  const allowed = ["accepted", "cooking", "done", "cancelled"];
  if (!orderId || !allowed.includes(status)) return fail("参数错误");

  const user = await getUserDoc(openid);
  if (!user || !user.coupleId) return fail("请先绑定厨房");

  let order;
  try {
    const res = await db.collection("orders").doc(orderId).get();
    order = res.data;
  } catch (e) {
    return fail("订单不存在");
  }

  if (order.coupleId !== user.coupleId) return fail("无权操作此订单");

  if (status === "cancelled") {
    if (order.createdBy !== openid) return fail("只能取消自己的订单");
    if (order.status !== "pending") return fail("只能取消待接单订单");
  } else {
    if (user.activeRole !== "chef") return fail("请切换到「主厨」模式");
    if (status === "accepted" && order.status !== "pending") {
      return fail("订单已被接单");
    }
    if (["cooking", "done"].includes(status)) {
      const validFrom = status === "cooking" ? ["accepted", "pending"] : ["accepted", "cooking", "pending"];
      if (!validFrom.includes(order.status)) return fail("订单状态不允许此操作");
    }
  }

  const patch = { status, updatedAt: Date.now() };
  if (status === "accepted") {
    patch.acceptedBy = openid;
    patch.acceptedAsRole = "chef";
  }

  await db.collection("orders").doc(orderId).update({ data: patch });
  return ok({ orderId, status });
}

async function requireCoupleUser(openid) {
  const user = await getUserDoc(openid);
  if (!user || !user.coupleId) return { error: fail("请先绑定厨房") };
  const couple = await getCouple(user.coupleId);
  if (!couple) return { error: fail("厨房不存在") };
  return { user, couple };
}

async function requireChef(user) {
  if (user.activeRole !== "chef") return fail("请切换到主厨模式");
  return null;
}

async function seedMenu(coupleId) {
  const now = Date.now();
  const tagNames = [];
  SEED_DISHES.forEach((d) => {
    (d.tags || []).forEach((t) => {
      if (!tagNames.includes(t)) tagNames.push(t);
    });
  });
  const categoryMap = {};
  let catSort = 0;
  for (const name of tagNames) {
    const addRes = await db.collection("menu_categories").add({
      data: {
        coupleId,
        name,
        sort: catSort++,
        enabled: true,
        createdAt: now,
        updatedAt: now,
      },
    });
    categoryMap[name] = addRes._id;
  }
  let dishSort = 0;
  for (const d of SEED_DISHES) {
    const tag = (d.tags && d.tags[0]) || "其他";
    await db.collection("menu_dishes").add({
      data: {
        coupleId,
        categoryId: categoryMap[tag],
        name: d.name,
        emoji: d.emoji || "🍽️",
        imageFileId: "",
        sort: dishSort++,
        enabled: true,
        custom: !!d.custom,
        createdAt: now,
        updatedAt: now,
      },
    });
  }
}

async function fetchMenuForCouple(coupleId, forEdit) {
  const catRes = await db
    .collection("menu_categories")
    .where({ coupleId })
    .orderBy("sort", "asc")
    .get();
  let categories = catRes.data || [];
  if (!categories.length) {
    await seedMenu(coupleId);
    const again = await db
      .collection("menu_categories")
      .where({ coupleId })
      .orderBy("sort", "asc")
      .get();
    categories = again.data || [];
  }
  if (!forEdit) {
    categories = categories.filter((c) => c.enabled !== false);
  }
  const catIds = categories.map((c) => c._id);
  if (!catIds.length) {
    return { categories: [], dishes: [] };
  }
  const dishRes = await db
    .collection("menu_dishes")
    .where({
      coupleId,
      categoryId: _.in(catIds),
    })
    .orderBy("sort", "asc")
    .get();
  let dishes = dishRes.data || [];
  if (!forEdit) {
    dishes = dishes.filter((d) => d.enabled !== false);
  }
  return { categories, dishes };
}

async function handleGetMenu(event) {
  const openid = await getOpenId();
  await ensureCollections();
  const { forEdit } = event;
  const bound = await requireCoupleUser(openid);
  if (bound.error) return bound.error;
  const { user } = bound;
  const menu = await fetchMenuForCouple(user.coupleId, !!forEdit);
  return ok(menu);
}

async function handleSaveCategory(event) {
  const openid = await getOpenId();
  const bound = await requireCoupleUser(openid);
  if (bound.error) return bound.error;
  const chefErr = await requireChef(bound.user);
  if (chefErr) return chefErr;

  const { id, name, sort, enabled } = event;
  const coupleId = bound.user.coupleId;
  const now = Date.now();

  if (id) {
    const cat = await db.collection("menu_categories").doc(id).get();
    if (!cat.data || cat.data.coupleId !== coupleId) return fail("分类不存在");
    const patch = { updatedAt: now };
    if (name !== undefined) patch.name = String(name).trim();
    if (sort !== undefined) patch.sort = sort;
    if (enabled !== undefined) patch.enabled = enabled;
    await db.collection("menu_categories").doc(id).update({ data: patch });
    return ok({ categoryId: id });
  }

  const n = String(name || "").trim();
  if (!n) return fail("请输入分类名称");
  const maxRes = await db
    .collection("menu_categories")
    .where({ coupleId })
    .orderBy("sort", "desc")
    .limit(1)
    .get();
  const nextSort =
    sort !== undefined ? sort : ((maxRes.data[0] && maxRes.data[0].sort) || 0) + 1;
  const addRes = await db.collection("menu_categories").add({
    data: {
      coupleId,
      name: n,
      sort: nextSort,
      enabled: enabled !== false,
      createdAt: now,
      updatedAt: now,
    },
  });
  return ok({ categoryId: addRes._id });
}

async function handleDeleteCategory(event) {
  const openid = await getOpenId();
  const bound = await requireCoupleUser(openid);
  if (bound.error) return bound.error;
  const chefErr = await requireChef(bound.user);
  if (chefErr) return chefErr;

  const { id } = event;
  if (!id) return fail("缺少分类 id");
  const coupleId = bound.user.coupleId;
  const cat = await db.collection("menu_categories").doc(id).get();
  if (!cat.data || cat.data.coupleId !== coupleId) return fail("分类不存在");

  await db
    .collection("menu_dishes")
    .where({ coupleId, categoryId: id })
    .remove();

  await db.collection("menu_categories").doc(id).remove();
  return ok({ categoryId: id });
}

async function handleSaveDish(event) {
  const openid = await getOpenId();
  const bound = await requireCoupleUser(openid);
  if (bound.error) return bound.error;
  const chefErr = await requireChef(bound.user);
  if (chefErr) return chefErr;

  const { id, categoryId, name, emoji, imageFileId, sort, enabled, custom } =
    event;
  const coupleId = bound.user.coupleId;
  const now = Date.now();

  if (id) {
    const doc = await db.collection("menu_dishes").doc(id).get();
    if (!doc.data || doc.data.coupleId !== coupleId) return fail("菜品不存在");
    const patch = { updatedAt: now };
    if (categoryId !== undefined) patch.categoryId = categoryId;
    if (name !== undefined) patch.name = String(name).trim();
    if (emoji !== undefined) patch.emoji = emoji;
    if (imageFileId !== undefined) patch.imageFileId = imageFileId;
    if (sort !== undefined) patch.sort = sort;
    if (enabled !== undefined) patch.enabled = enabled;
    if (custom !== undefined) patch.custom = custom;
    await db.collection("menu_dishes").doc(id).update({ data: patch });
    return ok({ dishId: id });
  }

  if (!categoryId) return fail("请选择分类");
  const n = String(name || "").trim();
  if (!n) return fail("请输入菜品名称");
  const cat = await db.collection("menu_categories").doc(categoryId).get();
  if (!cat.data || cat.data.coupleId !== coupleId) return fail("分类不存在");

  const maxRes = await db
    .collection("menu_dishes")
    .where({ coupleId, categoryId })
    .orderBy("sort", "desc")
    .limit(1)
    .get();
  const nextSort =
    sort !== undefined ? sort : ((maxRes.data[0] && maxRes.data[0].sort) || 0) + 1;

  const addRes = await db.collection("menu_dishes").add({
    data: {
      coupleId,
      categoryId,
      name: n,
      emoji: emoji || "🍽️",
      imageFileId: imageFileId || "",
      sort: nextSort,
      enabled: enabled !== false,
      custom: !!custom,
      createdAt: now,
      updatedAt: now,
    },
  });
  return ok({ dishId: addRes._id });
}

async function handleDeleteDish(event) {
  const openid = await getOpenId();
  const bound = await requireCoupleUser(openid);
  if (bound.error) return bound.error;
  const chefErr = await requireChef(bound.user);
  if (chefErr) return chefErr;

  const { id, hard } = event;
  if (!id) return fail("缺少菜品 id");
  const coupleId = bound.user.coupleId;
  const doc = await db.collection("menu_dishes").doc(id).get();
  if (!doc.data || doc.data.coupleId !== coupleId) return fail("菜品不存在");

  if (hard) {
    await db.collection("menu_dishes").doc(id).remove();
  } else {
    await db
      .collection("menu_dishes")
      .doc(id)
      .update({ data: { enabled: false, updatedAt: Date.now() } });
  }
  return ok({ dishId: id });
}

async function handleRequestUnpair() {
  const openid = await getOpenId();
  const user = await getUserDoc(openid);
  if (!user || !user.coupleId) return fail("请先绑定厨房");

  const couple = await getCouple(user.coupleId);
  if (!couple) return fail("厨房不存在");

  const members = couple.memberOpenIds || [];
  if (members.length < 2) return fail("尚未配对，可直接加入其他厨房");

  if (couple.unpairRequest) {
    if (couple.unpairRequest.requestedBy === openid) {
      return fail("你已发起解除申请，等待 TA 确认");
    }
    return await handleConfirmUnpair();
  }

  await db.collection("couples").doc(user.coupleId).update({
    data: {
      unpairRequest: { requestedBy: openid, requestedAt: Date.now() },
      updatedAt: Date.now(),
    },
  });
  return ok({ status: "pending" });
}

async function handleConfirmUnpair() {
  const openid = await getOpenId();
  const user = await getUserDoc(openid);
  if (!user || !user.coupleId) return fail("请先绑定厨房");

  const couple = await getCouple(user.coupleId);
  if (!couple) return fail("厨房不存在");

  const req = couple.unpairRequest;
  if (!req) return fail("暂无解除申请");

  if (req.requestedBy === openid) {
    return fail("请等待 TA 确认");
  }

  const members = couple.memberOpenIds || [];
  if (!members.includes(openid) || !members.includes(req.requestedBy)) {
    return fail("无权操作");
  }

  await executeUnpair(user.coupleId);
  return ok({ status: "done" });
}

async function handleCancelUnpair() {
  const openid = await getOpenId();
  const user = await getUserDoc(openid);
  if (!user || !user.coupleId) return fail("请先绑定厨房");

  const couple = await getCouple(user.coupleId);
  if (!couple?.unpairRequest) return fail("暂无解除申请");

  if (couple.unpairRequest.requestedBy !== openid) {
    return fail("仅发起人可撤销申请");
  }

  await db.collection("couples").doc(user.coupleId).update({
    data: { unpairRequest: null, updatedAt: Date.now() },
  });
  return ok({ status: "cancelled" });
}

async function handleListOrders(event) {
  const openid = await getOpenId();
  const { status, limit = 50 } = event;

  const user = await getUserDoc(openid);
  if (!user || !user.coupleId) return fail("请先绑定厨房");

  const cond = { coupleId: user.coupleId };
  if (status) {
    cond.status = Array.isArray(status) ? _.in(status) : status;
  }

  const res = await db
    .collection("orders")
    .where(cond)
    .orderBy("createdAt", "desc")
    .limit(limit)
    .get();
  return ok({ orders: res.data });
}

exports.main = async (event) => {
  try {
    switch (event.action) {
      case "getUserState":
        return await handleGetUserState();
      case "createCouple":
        return await handleCreateCouple();
      case "joinCouple":
        return await handleJoinCouple(event);
      case "getInviteQrcode":
        return await handleGetInviteQrcode(event);
      case "refreshInvite":
        return await handleRefreshInvite();
      case "setRole":
        return await handleSetRole(event);
      case "updateProfile":
        return await handleUpdateProfile(event);
      case "createOrder":
        return await handleCreateOrder(event);
      case "updateOrderStatus":
        return await handleUpdateOrderStatus(event);
      case "listOrders":
        return await handleListOrders(event);
      case "getMenu":
        return await handleGetMenu(event);
      case "saveCategory":
        return await handleSaveCategory(event);
      case "deleteCategory":
        return await handleDeleteCategory(event);
      case "saveDish":
        return await handleSaveDish(event);
      case "deleteDish":
        return await handleDeleteDish(event);
      case "requestUnpair":
        return await handleRequestUnpair();
      case "confirmUnpair":
        return await handleConfirmUnpair();
      case "cancelUnpair":
        return await handleCancelUnpair();
      default:
        return fail(`未知操作: ${event.action || ""}`);
    }
  } catch (e) {
    console.error(e);
    return fail(e.message || "服务器错误");
  }
};
