# 开发设计：通用记录 · 记录链（Record Chain）

## 1. 目标

在「通用记录」子系统中新增“记录链”能力：把多条记录（可以来自不同记录类型）组织成一个有标题、有类型、有独立字段和共享标签的集合。原有 `records` 表与既有数据完全不动，旧库自动兼容升级。

## 2. 数据模型（records.db）

沿用 `records` + `record_chains` + `record_chain_links` 三表模型表达多对多关系：

- `records`（已存在，保持不变）
- `record_chains`（记录链）
  - `id` INTEGER PK
  - `type_id` INTEGER NOT NULL → `record_chain_types(id)` ON DELETE RESTRICT
  - `title` TEXT NOT NULL
  - `created_at` TEXT NOT NULL
  - `updated_at` TEXT NOT NULL
- `record_chain_links`（记录 ↔ 记录链 关系表）
  - `chain_id` INTEGER NOT NULL → `record_chains(id)` ON DELETE CASCADE
  - `record_id` INTEGER NOT NULL → `records(id)` ON DELETE CASCADE
  - `added_at` TEXT NOT NULL
  - PRIMARY KEY (`chain_id`, `record_id`)

记录链自有类型（可自定义、持续新增）：

- `record_chain_types`：`id`、`name`（唯一，大小写不敏感）、`created_at`
- `record_chain_type_fields`：`id`、`type_id`（级联删除）、`field_name`、`sort_order`，`UNIQUE(type_id, field_name)`
- `record_chain_field_values`：`id`、`chain_id`（级联删除）、`field_id`（级联删除）、`content_value`
- `record_chain_tags`：`chain_id`、`tag_id`（共享已有 `tags` 表）

种子：首次升级时预置「记录(Q&A)」「问题根因」「需求记录」三类及对应字段，使用 `app_meta.record_chain_seed_version = 1` 标记，之后删除类型不会在重启时自动恢复。

兼容策略：
- 只使用 `CREATE TABLE IF NOT EXISTS` 新增表，不修改已有表结构；
- 旧 `records`、`record_types`、`type_fields`、`tags` 数据保持原样；
- 删除记录时 `record_chain_links` 自动级联清理；删除记录链只解除关联，不删除记录；
- 删除记录链类型时若仍有记录链，返回 409 拒绝，避免误删；
- 标签清理会同时参考 `record_tags` 与 `record_chain_tags`，不会误删仅被记录链使用的标签。

## 3. 后端 API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET / POST | `/api/record-chains` | 列表（`q`、`type_id`、`tags`、`tag_q`、`record_id`）/ 新建 |
| GET / PUT / DELETE | `/api/record-chains/{id}` | 详情（含字段、标签、记录列表）/ 更新 / 删除 |
| POST | `/api/record-chains/{id}/records` | 关联已有记录，`{"record_ids":[1,2]}` |
| DELETE | `/api/record-chains/{id}/records/{record_id}` | 解除关联 |
| GET / POST | `/api/record-chain-types` | 记录链类型列表 / 新建（含字段定义） |
| GET / PUT / DELETE | `/api/record-chain-types/{id}` | 详情 / 更新字段结构 / 删除（有记录链时 409） |

扩展返回：
- `GET /api/records` 每条记录增加 `chain_count` 与 `chains: [{id,title,...}]`；
- `GET /api/records/{id}` 增加 `chains: [{id,title,type_name,updated_at}]`；
- `GET /api/stats` 增加 `chains`；
- 共享标签计数合并记录与记录链引用。

## 4. 前端交互

侧边栏「通用记录」分组新增：
- `记录链`（`/record-chains`）
- `记录链类型`（`/record-chain-types`）

### 4.1 记录链列表
- 列：标题、记录个数、标签、更新时间；支持标题搜索、类型筛选、标签精确/模糊筛选。
- 操作：查看 / 编辑 / 删除；标题点击打开查看抽屉。

### 4.2 记录链查看（抽屉）
- 顶部：标题、类型、创建/更新时间、共享标签。
- 按类型动态字段以 Markdown 渲染（带复制按钮）。
- 记录列表：分页标题列表，点击标题打开 `RecordViewDrawer` 查看记录详情。

### 4.3 记录链编辑（抽屉）
- 基本信息：标题、记录链类型（新建可选择，编辑时类型固定）、共享标签。
- 动态字段：按所选类型渲染 Markdown 编辑器。
- 记录管理：
  - 已关联记录列表，可解除关联（不删除记录）；
  - “添加已有记录”：选择记录类型并搜索/勾选已有记录；
  - “新建记录”：选择记录类型，打开既有 `RecordFormDrawer` 创建记录，保存后自动关联到本记录链。
- 支持创建包含不同记录类型的记录链。

### 4.4 记录列表 / 查看中的归属展示
- 记录列表标题下方：若 `chain_count > 0` 显示“记录链数量：n 个”按钮；点击弹出抽屉列出所属记录链，点击标题打开记录链查看抽屉。
- 记录查看抽屉：顶部标签下方展示“所属记录链”列表，点击标题打开记录链查看抽屉。

## 5. 类型管理
- 新增 `记录链类型` 管理页（`/record-chain-types`），交互与现有记录类型管理一致：新建/编辑名称与字段、排序、删除（有记录链时拒绝并提示）。
