# 情侣厨房 · 微信小程序

一方点单、一方下厨的情侣互动小程序。支持**角色随时切换**、**微信分享**与**扫码**加入同一厨房。

## 功能

- 创建厨房 / 分享邀请 / 扫码加入
- 食客模式：左侧分类点单、加减数量、备注下单、自定义菜品、取消待接单订单
- 主厨模式：待接单列表（3 秒自动刷新）、接单 → 制作中 → 完成
- 主厨编辑菜单：分类/菜品增删改、菜品图片上传（云存储）
- 订单列表：双方订单记录

## 技术栈

- 微信小程序 + 云开发
- UI：[Ant Design Mini](https://mini.ant.design)（`antd-mini`，微信端使用 `compiled/wechat` 构建产物）
- 云函数 `kitchen`：配对、角色、订单、菜单等业务逻辑
- 云数据库集合：`couples`、`users`、`invites`、`orders`、`menu_categories`、`menu_dishes`

## 本地运行

1. 用 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html) 打开本项目根目录。
2. **开通云开发**（工具栏「云开发」→ 按提示创建环境）。
3. 在云开发控制台 → **设置** 中复制 **环境 ID**（形如 `cloud1-xxxx`，**不是** `project.config.json` 里的 `appid`）。
4. 将环境 ID 填入 `miniprogram/app.js` 顶部的 `CLOUD_ENV_ID`，并确认开发者工具「云开发」面板当前选中的环境与之一致。
5. **为云函数目录绑定环境**（上传前必做）：
   - 在左侧文件树右键 **`cloudfunctions`** 文件夹（云函数根目录，不是 `kitchen` 子目录）
   - 选择 **「当前环境」** 或 **「切换环境」** → 选中与 `CLOUD_ENV_ID` 相同的环境（如 `cloud1-d3g282hhnc5d36b3c`）
   - 若菜单里没有环境，请先完成步骤 2 开通云开发
6. 右键 **`cloudfunctions/kitchen`** → **上传并部署：云端安装依赖**（含菜单接口更新），等待成功。
7. 在 `miniprogram` 目录执行 `npm install` 后，于开发者工具菜单选择 **工具 → 构建 npm**（需已开启 `project.config.json` 中 `nodeModules`）。
8. 编译运行。首次调用云函数会自动创建数据库集合；首次 `getMenu` 会写入默认菜单种子数据。

### 常见错误

| 报错 | 处理 |
|------|------|
| `Env Not Exists` | 环境 ID 错误或环境已删除；核对 `CLOUD_ENV_ID` 与云开发控制台 |
| `FUNCTION_NOT_FOUND` | 未部署 `kitchen` 云函数，或部署到了别的环境 |
| `请在 cloudfunctionRoot 选择一个云环境` | 先对 **`cloudfunctions`** 根目录右键绑定「当前环境」，再上传 `kitchen` |
| `component not found`（`antd-mini/compiled/...`） | 在 `miniprogram` 执行 `npm install` 后 **工具 → 构建 npm**；`app.json` 中组件路径应为 `antd-mini/Button/index` 等形式（构建后由 `miniprogram` 字段映射，勿写 `compiled/wechat/src`） |

## 数据库权限建议

在云开发控制台 → 数据库 → 各集合 → 权限设置：

| 集合 | 建议 |
|------|------|
| `couples` `users` `invites` `orders` `menu_categories` `menu_dishes` | **所有用户不可读写**（仅云函数可读写） |

所有读写经 `kitchen` 云函数完成，无需开放客户端写权限。

## 云函数 API（`data.action`）

| action | 说明 |
|--------|------|
| `getUserState` | 获取用户、厨房、配对状态 |
| `createCouple` | 创建厨房 |
| `joinCouple` | `token` 加入厨房 |
| `getInviteQrcode` | 生成无限量小程序码 |
| `refreshInvite` | 刷新邀请码 |
| `setRole` | `role`: `diner` / `chef` |
| `createOrder` | 下单（需食客角色且已配对） |
| `updateOrderStatus` | 更新订单状态 |
| `listOrders` | 订单列表 |
| `getMenu` | 获取菜单（`forEdit` 含下架项） |
| `saveCategory` | 主厨：保存分类 |
| `deleteCategory` | 主厨：删除分类 |
| `saveDish` | 主厨：保存菜品 |
| `deleteDish` | 主厨：下架菜品 |

## 分享与扫码

- **分享**：邀请页 `button open-type="share"`，路径 `pages/join/index?token=xxx`
- **扫码**：云函数 `wxacode.getUnlimited`，`scene` 为邀请 token，`page` 为 `pages/join/index`

## 页面结构

```
pages/home/        首页（创建厨房、角色切换、导航）
pages/invite/      邀请 TA（分享 + 二维码）
pages/join/        加入厨房
pages/menu/        点单
pages/kitchen/     主厨工作台
pages/order-list/  订单列表
```

## 参考

- [云开发文档](https://developers.weixin.qq.com/miniprogram/dev/wxcloud/basis/getting-started.html)
