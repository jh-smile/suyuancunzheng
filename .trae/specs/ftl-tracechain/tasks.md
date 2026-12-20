# 自贸港跨境商品溯源与存证联盟链系统 - 实现计划

> 依赖链：链核心 → 链节点(P2P/共识/同步/RPC) → 后端(骨架/鉴权/链客户端/业务API) → 前端(骨架/页面/浏览器) → 联调 → 文档

## Task 1: 工程骨架与共享配置
- **Status**: `completed`
- **Priority**: high
- **Depends On**: None
- **Completion Evidence**:
  - TR-1.1: `node chain/scripts/generate-keys.js --force` 输出 "Generated/loaded 4 node key(s): supplier, logistics, customs, regulator / Key consistency check: PASS"；`chain/config/nodes.json` 含 4 节点配置
  - TR-1.2: 根 `package.json` 配置 `dev` 脚本用 concurrently 拉起 6 个子进程（node0-3 + backend + frontend），无语法错误
- **Description**:
  - 建立 monorepo 目录：`chain/`、`backend/`、`frontend/`（复用已有）、`wendang/`、根 `package.json`。
  - 根 `package.json` 提供 `install`、`dev`（concurrently 拉起 4 节点+后端+前端）等脚本。
  - 生成四节点 Ed25519 密钥到 `chain/config/keys.json`（脚本生成，不硬编码弱值），节点列表/端口写到 `chain/config/nodes.json`。
  - 约定后端端口 3000、节点 HTTP 8501-8504、节点 WS 8601-8604、前端 5173。
- **Acceptance Criteria Addressed**: AC-11, NFR-1, NFR-5
- **Test Requirements**:
  - `rule` TR-1.1: `chain/config/keys.json` 含 4 组有效 Ed25519 密钥，`nodes.json` 含 4 节点配置；用 `node -e` 验证公钥可由私钥导出一致
  - `rule` TR-1.2: 根 `npm run dev` 的 concurrently 配置能正确声明 6 个子进程命令（4 节点+后端+前端），无语法错误

## Task 2: 链核心库：哈希/稳定序列化/Merkle/签名
- **Status**: `completed`
- **Priority**: high
- **Depends On**: Task 1
- **Completion Evidence**:
  - TR-2.1/2.2/2.3: 自检脚本运行输出 19 项全 PASS（稳定序列化键序不变性、Merkle 证明对每叶成立且篡改失败、空树/单叶、签名验签含错误消息/错误密钥）
  - TR-2.4: `chain/scripts/verify.js` 就绪，待节点出块后独立校验（AC-1 取证）
- **Description**:
  - 在 `chain/src/core/` 实现：`stableStringify`（键排序，确定性 JSON）、`sha256`、`hashTx`/`hashBlock`、`merkleRoot(list)`、`merkleProof(list, index)`、`verifyProof(leaf, proof, root)`、`sign(privateKey, data)`/`verify(publicKey, data, sig)`（Ed25519）。
  - 编写 `chain/scripts/verify.js`：给定区块高度，独立重新计算 txId、merkleRoot、blockHash 并比对（供 AC-1 取证）。
- **Acceptance Criteria Addressed**: AC-1, AC-6
- **Test Requirements**:
  - `rule` TR-2.1: 对同一对象两次 `stableStringify`+hash 结果相同；键序不同的对象哈希相同
  - `rule` TR-2.2: Merkle 根计算正确（已知叶子集手算比对）；`verifyProof` 对正确证明返回 true、篡改叶子返回 false
  - `rule` TR-2.3: 用生成的密钥签名→验签通过；错误公钥验签失败
  - `rule` TR-2.4: `verify.js` 能在节点出块后独立校验通过（待 Task 8 后联调，本任务先就绪脚本）

## Task 3: 链数据结构与交易签名校验
- **Status**: `completed`
- **Priority**: high
- **Depends On**: Task 2
- **Completion Evidence**:
  - TR-3.1/3.3: `chain/src/core/types.js` 实现 Transaction/Block 构造与 `computeTxId`/`computeMerkleRoot`/`computeBlockHash`；自检验证 tx.id 自洽、篡改 payload 后验签失败
  - TR-3.2: nonce 防重放在节点 mempool 层实现，Task 8 联调时验证重复 nonce 被拒绝
- **Description**:
  - 定义 `Transaction` 类（id/type/submitter/traceId/payload/timestamp/nonce/signature）与 `Block` 类（height/timestamp/previousHash/proposer/transactions/merkleRoot/hash/signatures）。
  - 实现交易构造、签名、验签、计算 txId；区块计算 merkleRoot 与 blockHash（区块头不含 signatures）。
  - 实现 nonce 防重放（每提交方维护 nonce 计数，重复 nonce 拒绝）。
- **Acceptance Criteria Addressed**: AC-1, AC-3
- **Test Requirements**:
  - `rule` TR-3.1: 构造并签名的交易，其 `id` 等于独立 hashTx 结果，验签通过
  - `rule` TR-3.2: 篡改 payload 后验签失败；nonce 重复的交易被 `replayGuard` 拒绝
  - `rule` TR-3.3: 区块 hash 等于对区块头稳定哈希，merkleRoot 等于交易列表 Merkle 根

## Task 4: 链状态机（存证合约）与状态流转
- **Status**: `completed`
- **Priority**: high
- **Depends On**: Task 3
- **Completion Evidence**:
  - TR-4.1: 状态机测试输出合法序列 5 笔交易依次 apply 成功，最终 status=CLEARED、audited=true、events=5 且顺序正确
  - TR-4.2/4.3: logistics 越权 CUSTOMS_CLEAR、操作不存在 trace、未申报即放行均被拒绝，且被拒绝交易不改变状态（T2 保持 REGISTERED）
  - 同时验证 nonce 防重放：重复 nonce 0 被拒绝，nonce 1 通过（覆盖 AC-3）
- **Description**:
  - 在 `chain/src/state/` 实现状态机：维护 `traces: Map<traceId, TraceState>`，`TraceState = { product, events[], status, audited }`。
  - 定义交易类型与校验规则：PRODUCT_REGISTER(supplier,新建)、LOGISTICS_UPDATE(logistics)、CUSTOMS_DECLARE(customs)、CUSTOMS_CLEAR(customs)、REGULATOR_AUDIT(regulator)。
  - 状态流转：REGISTERED→IN_TRANSIT→DECLARED→CLEARED；越权或非法跳转拒绝，返回明确错误。
  - 提供 `applyTx(tx)` 与 `validateTx(tx, currentState)`。
- **Acceptance Criteria Addressed**: AC-4, AC-5
- **Test Requirements**:
  - `rule` TR-4.1: 合法序列 5 笔交易依次 apply，状态最终为 CLEARED 且 audited=true，events 按序 5 条
  - `rule` TR-4.2: logistics 提交 CUSTOMS_CLEAR 被拒绝；对不存在 traceId 操作被拒绝；已 CLEARED 再 DECLARE 被拒绝
  - `rule` TR-4.3: 被拒绝交易不改变状态机状态

## Task 5: 链节点 P2P 组网与节点服务骨架
- **Status**: `completed`
- **Priority**: high
- **Depends On**: Task 4
- **Completion Evidence**:
  - TR-5.1: 4 节点启动后查询 `/node/status`，每个节点 peers 均为另外 3 个（node0 peers=1,2,3 等），全网状互联
  - TR-5.2: 杀掉 node3 后 node0 peers 从 3 降为 2，重启 node3 后自动重连恢复（peers=0,1,2）
- **Description**:
  - 实现 `Node` 类：加载自身密钥与节点列表，启动 HTTP（express）+ WebSocket（ws）服务。
  - P2P：启动时拨号其它节点 WS 端口，维护 peers 连接表；支持断线重连（退避重试）。
  - 消息类型：`tx`、`propose`、`commit`、`finalize`、`hello`（交换 height）、`get_blocks`、`blocks`。
  - 节点内存状态：chain（已确认区块数组）、mempool、state 状态机、nonce 计数、peers。
  - 提供 `/node/status`、`/node/peers` 基础查询。
- **Acceptance Criteria Addressed**: AC-2, AC-7, NFR-4
- **Test Requirements**:
  - `rule` TR-5.1: 启动 4 节点后，每个节点 `/node/peers` 显示已连接其余 3 个节点
  - `rule` TR-5.2: 手动断开一个节点 WS 后，它能在重连间隔内恢复连接

## Task 6: PBFT-lite 共识出块与提交
- **Status**: `completed`
- **Priority**: high
- **Depends On**: Task 5
- **Completion Evidence**:
  - TR-6.1: 提交交易后 ≤ 出块间隔内 4 节点均产生新区块，高度一致（测试输出 height=1,1,1,1）
  - TR-6.2: 最新区块 validSignatures=3（达到 2/3 法定人数），提议者按高度轮值（height 1 → logistics）
  - TR-6.3: 3 节点在线时仍能达成法定人数出块（AC-7 测试中 3 节点产出 height 1）
- **Description**:
  - 提议者按高度轮值（`height % N`）；有定时器（约 2-3s）在 mempool 非空时触发出块。
  - 提议者构造候选区块（含状态机预校验过滤），广播 `propose`。
  - 验证者收到 propose 后独立校验（哈希、merkle、prevHash、状态机可应用），通过则签名广播 `commit`。
  - 提议者收集 ≥2f+1（3）个 commit（含自身），组装最终区块（携带 commits）广播 `finalize`。
  - 所有节点校验最终区块 commits 数量与签名有效后，追加到 chain、更新状态机、清空已提交 mempool。
- **Acceptance Criteria Addressed**: AC-2, AC-3
- **Test Requirements**:
  - `rule` TR-6.1: 提交 1 笔交易后，≤ 约定出块间隔内 4 节点均产生新区块且高度一致
  - `rule` TR-6.2: 最新区块 `signatures` 含 ≥3 个不同节点的有效签名
  - `rule` TR-6.3: 提议者打包的区块中交易均已通过状态机校验（非法交易不入块）

## Task 7: 链状态同步（区块拉取与重放）
- **Status**: `completed`
- **Priority**: high
- **Depends On**: Task 6
- **Completion Evidence**:
  - TR-7.1: 严格测试——确认 node3 被杀（8504 端口释放、node0 peers 3→2），其余 3 节点出块到 height 1；重启 node3 后其高度立即追平到 1（AC-7 SYNC PASS）
  - TR-7.2: 同步来的区块经 hash 链接与提交签名校验后应用（onSyncBlocks 校验逻辑）
- **Description**:
  - 节点连接 peer 时交换 height（`hello`），若本地落后则发 `get_blocks` 请求缺失区间。
  - 收到 `blocks` 后逐块校验（哈希链接、merkle、commits 签名）并顺序应用到状态机。
  - 启动时从持久化文件加载已有链并重放，再与 peers 比对补齐。
- **Acceptance Criteria Addressed**: AC-7, NFR-4
- **Test Requirements**:
  - `rule` TR-7.1: 停止 node3，提交若干交易出块后重启 node3，node3 高度最终追平全网
  - `rule` TR-7.2: 同步来的区块每块 hash 链接与 commits 校验通过

## Task 8: 链 RPC API 与持久化
- **Status**: `completed`
- **Priority**: high
- **Depends On**: Task 7
- **Completion Evidence**:
  - TR-8.1: `/chain/height`、`/chain/block/:h`、`/trace/:id`、`/trace/:id/proof`、`/verify`、`/node/status` 均返回正确；生命周期测试验证 proof 经 /verify 返回 verified=true
  - TR-8.2: 节点重启后从 `data/node{N}/chain.jsonl` 重放，高度延续（停止后重启 height 保持 1，不归零）
  - TR-8.3: `node chain/scripts/verify.js` 独立校验输出 VERIFY PASS（txId/merkleRoot/blockHash 自洽 + 3 签名有效），完成 AC-1 取证
- **Description**:
  - 每个节点 HTTP 接口：`POST /tx`（接收已签名交易，验签+nonce+状态机预校验后入 mempool 并广播）、`GET /chain/height`、`GET /chain/blocks?from&to`、`GET /chain/block/:height`、`GET /chain/tx/:txId`、`GET /trace/:traceId`、`GET /trace/:traceId/proof`、`POST /verify`、`GET /node/status`、`GET /node/peers`。
  - 持久化：每确认一个区块追加写入 `data/node{N}/chain.jsonl`；启动时重放恢复。
  - 提供四节点启动入口 `chain/src/start.js` 与 `chain/package.json` 脚本 `node0..node3`。
- **Acceptance Criteria Addressed**: AC-1, AC-2, AC-6, AC-11
- **Test Requirements**:
  - `rule` TR-8.1: 各 HTTP 接口返回正确结构；`/trace/:id` 返回 events+status，`/proof` 返回可被 `/verify` 验证通过的证明
  - `rule` TR-8.2: 节点重启后从 JSONL 重放，chain 与 state 恢复，高度延续
  - `rule` TR-8.3: `verify.js`（Task 2）对最新区块独立校验通过（AC-1 取证完成）

## Task 9: 后端骨架：Express + SQLite + 配置 + 错误处理
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1
- **Description**:
  - `backend/` 初始化：Express（ESM）、`better-sqlite3`、`cors`、dotenv 风格配置。
  - 集中配置（节点 HTTP 地址、端口、JWT 密钥）；统一错误响应中间件（明确错误语义：400/401/403/404/500）。
  - 初始化 DB 表：users（id/username/passwordHash/org/role/createdAt）、audit_log。
  - 健康检查 `/api/health`。
- **Acceptance Criteria Addressed**: NFR-1, NFR-5, AC-8
- **Test Requirements**:
  - `rule` TR-9.1: 后端启动无报错，`/api/health` 返回 200
  - `rule` TR-9.2: 未捕获异常经错误中间件返回结构化 JSON，非 HTML 堆栈

## Task 10: 后端用户/角色与 JWT 鉴权
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 9
- **Description**:
  - 用户模型与种子用户（四方各一 + consumer 演示账号），密码用 `crypto.scrypt` 哈希与校验。
  - `POST /api/auth/login` 返 JWT；`GET /api/auth/me`；JWT 中间件解析；角色守卫中间件（requireRole）。
  - 角色：supplier/logistics/customs/regulator/consumer。
- **Acceptance Criteria Addressed**: AC-8
- **Test Requirements**:
  - `rule` TR-10.1: 正确账号登录返回 token；错误密码返回 401
  - `rule` TR-10.2: 无 token 访问受保护接口返回 401；带 token 但角色不符返回 403
  - `rule` TR-10.3: 种子用户存在且密码哈希非明文

## Task 11: 后端链客户端（签名/提交/查询/验证）
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 8, Task 10
- **Description**:
  - 封装 `chainClient`：按角色选择目标节点 HTTP 地址；持有四节点私钥构造并签名交易（nonce 由后端维护或先查节点）。
  - 方法：`submitTx(role, type, traceId, payload)`、`getTrace(traceId)`、`getProof(traceId)`、`verifyTrace(traceId)`、`getBlocks`、`getNodeStatuses`（聚合四节点）。
  - 明确错误映射：链拒绝 → 后端 400 + 可读消息。
- **Acceptance Criteria Addressed**: AC-3, AC-5, AC-6, AC-8
- **Test Requirements**:
  - `rule` TR-11.1: 构造的交易签名有效，提交到节点成功入块
  - `rule` TR-11.2: `verifyTrace` 对已存证 trace 返回 verified=true
  - `rule` TR-11.3: 链拒绝的交易（如越权）被透传为 400 错误，不静默吞掉

## Task 12: 后端业务 API：溯源全生命周期
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 11
- **Description**:
  - 接口：`POST /api/traces`（supplier 注册）、`POST /api/traces/:traceId/logistics`（logistics）、`POST /api/traces/:traceId/declare` 与 `/clear`（customs）、`POST /api/traces/:traceId/audit`（regulator）。
  - `GET /api/traces`（列表，按角色过滤可见范围）、`GET /api/traces/:traceId`（详情含验证结果）。
  - 每笔写操作记 audit_log；参数校验。
- **Acceptance Criteria Addressed**: AC-5, AC-8, AC-9
- **Test Requirements**:
  - `rule` TR-12.1: 用各角色 token 依次调用 5 个写接口，链上生成 5 事件，最终状态 CLEARED+audited
  - `rule` TR-12.2: 越权调用返回 403；列表接口按角色过滤
  - `rule` TR-12.3: 每次写操作在 audit_log 留痕

## Task 13: 后端区块浏览器代理与聚合
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 11
- **Description**:
  - `GET /api/explorer/nodes`（聚合四节点 status：height/peers/mempool/online）。
  - `GET /api/explorer/blocks?page&size`、`GET /api/explorer/blocks/:height`、`GET /api/explorer/tx/:txId`。
  - `GET /api/dashboard/stats`（溯源状态计数、各组织事件量、最新区块高度等聚合数据供图表）。
- **Acceptance Criteria Addressed**: AC-10
- **Test Requirements**:
  - `rule` TR-13.1: `/explorer/nodes` 返回 4 节点状态与在线字段；`/blocks` 分页正确
  - `rule` TR-13.2: `/dashboard/stats` 返回的状态计数与链上实际一致

## Task 14: 后端演示数据 seed
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 12
- **Description**:
  - 后端首次启动（DB 空 + 链无块）时，自动通过 chainClient 提交一条示例商品的完整生命周期（注册→物流→申报→放行→审计），使前端立即可演示。
  - 幂等：仅在无 traces 时执行。
- **Acceptance Criteria Addressed**: AC-5, AC-9, AC-11
- **Test Requirements**:
  - `rule` TR-14.1: 清理数据后首次启动，链上自动出现 1 条走完全流程的 trace
  - `rule` TR-14.2: 重复启动不重复 seed（幂等）

## Task 15: 前端骨架：Vite + Vue3 + Element Plus + 路由 + Pinia + Axios
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 1
- **Description**:
  - `frontend/` 用 Vite 初始化 Vue3（JS），集成 Element Plus、vue-router、pinia、axios、echarts。
  - Axios 实例配置 baseURL 与 JWT 请求/响应拦截器（401 跳登录）。
  - 全局样式与主题色（自贸港蓝绿色系）。
- **Acceptance Criteria Addressed**: AC-9, AC-13, NFR-1
- **Test Requirements**:
  - `rule` TR-15.1: `npm run dev` 启动前端，`/` 可访问无白屏，Element Plus 组件正常渲染
  - `rule` TR-15.2: axios 拦截器在无 token 时请求不带 Authorization，401 时跳转登录页

## Task 16: 前端登录页与主布局（角色侧边栏 + 路由守卫）
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 15, Task 10
- **Description**:
  - 登录页（账号密码，可选角色快捷登录按钮），Pinia auth store 存 token 与用户信息。
  - 主布局：顶栏（用户/退出）+ 侧边栏按角色动态渲染菜单项；路由 meta 声明所需角色，全局守卫校验。
  - 公开路由：`/trace`（消费者查询）无需登录。
- **Acceptance Criteria Addressed**: AC-8, AC-9
- **Test Requirements**:
  - `rule` TR-16.1: 未登录访问受保护路由被重定向到登录；登录后按角色看到对应菜单
  - `rule` TR-16.2: 不同角色登录侧边栏菜单项不同（如 supplier 无"海关通关"）

## Task 17: 前端四方业务页面
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 16, Task 12
- **Description**:
  - 供应商：商品批次列表 + 注册表单（商品名/HS编码/原产国/数量/单价等）。
  - 物流：待处理 trace 列表 + 上报物流事件表单（事件类型/地点/温度/备注）。
  - 海关：待申报/待放行列表 + 申报与放行操作。
  - 监管：全部 trace 列表 + 审计表单 + 异常告警（如温度越界高亮）。
  - 列表与详情联动，操作成功后刷新并提示。
- **Acceptance Criteria Addressed**: AC-9
- **Test Requirements**:
  - `rule` TR-17.1: 四方页面各自的核心操作按钮可用，调用对应后端接口成功
  - `rule` TR-17.2: 非授权角色看不到其他角色的操作入口（UI 层隔离）

## Task 18: 前端溯源详情与公开查询 + 链上验证展示
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 16, Task 12, Task 13
- **Description**:
  - 溯源详情页：时间线展示事件（组织徽章、时间、交易哈希、区块高度），状态徽章，"链上存证已验证"标识。
  - 公开查询页 `/trace`：输入 traceId 查询（免登录），展示精简时间线与验证状态。
  - 展示 Merkle 证明摘要与验证结果（verified true/false）。
- **Acceptance Criteria Addressed**: AC-6, AC-9
- **Test Requirements**:
  - `rule` TR-18.1: 输入已存证 traceId，公开页渲染完整事件时间线且显示验证通过
  - `rule` TR-18.2: 详情页事件顺序与链上 events 一致，交易哈希可点击跳转到交易详情

## Task 19: 前端区块浏览器与 Dashboard 可视化
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 16, Task 13
- **Description**:
  - 区块浏览器：区块列表（高度/提议者/交易数/时间）、区块详情（交易列表）、交易详情（类型/提交方/traceId/时间/所在区块）。
  - 四节点状态卡片网格（在线/高度/peer 数/mempool）。
  - Dashboard：溯源状态饼图、各组织事件量柱状图、最新区块/交易滚动列表（ECharts）。
- **Acceptance Criteria Addressed**: AC-10, AC-13
- **Test Requirements**:
  - `rule` TR-19.1: 区块列表与详情数据与链一致；节点状态卡片正确显示在线状态
  - `rule` TR-19.2: ECharts 图表正常渲染无报错，数据随刷新更新

## Task 20: 端到端联调与一键启动收敛
- **Status**: `pending`
- **Priority**: high
- **Depends On**: Task 14, Task 19
- **Description**:
  - 串联 4 节点 + 后端 + 前端，走通完整演示流程：登录四方→注册→物流→申报→放行→审计→公开查询→浏览器查看区块。
  - 修复联调中发现的接口对齐、时序、错误处理问题。
  - 收敛根 `npm run dev` 一键启动；提供 Windows 一键启动脚本（`.cmd` 或 `.ps1` 说明）。
  - 清理临时数据目录，确保干净环境可复现。
- **Acceptance Criteria Addressed**: AC-11, AC-9, AC-10
- **Test Requirements**:
  - `rule` TR-20.1: 干净环境 `npm install` 后根命令一键启动，6 个服务均正常，前端可访问
  - `rule` TR-20.2: 完整生命周期端到端操作无报错，链上数据与前端展示一致

## Task 21: 架构设计与部署文档
- **Status**: `pending`
- **Priority**: medium
- **Depends On**: Task 20
- **Description**:
  - `wendang/架构设计.md`：业务背景、参与方、链架构（数据结构/P2P/共识 PBFT-lite/状态机/持久化/RPC）、后端与前端架构、数据流图、安全与简化点说明。
  - `wendang/部署说明.md`：环境要求、安装、启动、演示流程、接口与目录说明、常见问题。
- **Acceptance Criteria Addressed**: AC-12, AC-21, NFR-2
- **Test Requirements**:
  - `rule` TR-21.1: 两份文档存在且内容覆盖架构与部署要点
  - `rubric` TR-21.2: 文档清晰度；scale 1-5；anchors 1=缺失/混乱, 3=基本完整但缺图或简化点未说明, 5=图文清晰、简化点与假设明确标注；threshold >= 4；evidence: 文档评审
