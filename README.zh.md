# SuperLink

[English](README.md) · [한국어](README.ko.md) · **中文**

**把 Supernote 上的阅读与 Obsidian 仓库连起来：Highlight、Digest 和手写批注汇集一处。**

SuperLink 把你在 Supernote 上读书时做的 Highlight 和 Digest 导入 Obsidian 笔记，并能在 Obsidian 中直接打开 Supernote 笔记本（`.note`）。Mac、Windows 以及 iPad、手机都能使用。

界面语言：English · 한국어 · 中文（简体）（设置 → 语言；默认跟随 Obsidian 的语言）

开发者：Paul Hong

---

## 安装
SuperLink 已收录在 Obsidian 官方 **第三方插件** 市场中。

1. 设置 → **第三方插件** → 如果开启了安全模式，请先关闭
2. **浏览** → 搜索 **SuperLink** → **安装** → **启用**

也可以打开 [obsidian://show-plugin?id=superlink](obsidian://show-plugin?id=superlink) 直接进入插件页面。更新可通过 设置 → 第三方插件 → **检查更新** 获取。

在 iPad 和手机上同样安装。需要 Obsidian 1.7.2 或更高版本。

<details>
<summary>其他安装方式（测试版、手动安装）</summary>

- **BRAT**（想在正式收录前试用新版本时）：BRAT 插件 → "Add Beta plugin" → `b2winus/superlink`
- **手动：** 从 [Releases](https://github.com/b2winus/superlink/releases) 下载 `main.js`、`manifest.json`、`styles.css`，放进 `<仓库>/.obsidian/plugins/superlink/`，然后在 设置 → 第三方插件 中启用 **SuperLink**。

</details>

---

## 开始：设置 Supernote 文件夹

SuperLink 以一个 **Supernote 文件夹** 为基础工作——也就是设备上的 `Note`、`Document`、`EXPORT` 文件夹同步到的地方。笔记列表从这个文件夹生成，Highlight 备份（`.snbak`）也在这里查找。

在 设置 → SuperLink → **Supernote 文件夹** 中选择位置。

| 位置 | 可用设备 | 适用情况 |
|---|---|---|
| **仓库内** | 所有设备 | 把 Supernote 文件放在仓库内的文件夹（例如 `Supernote/`） |
| **仓库外** | 桌面端 | Dropbox、Supernote Partner 等同步到电脑上的其他位置 |

根据你使用的设备，按以下其中一种方式设置。

### A. 只在 Mac（或 Windows）上使用
1. 位置：**仓库外**
2. 仓库外的文件夹：Supernote 同步到的文件夹。输入路径时会自动列出文件夹。
   - Dropbox 同步：例如 `~/Dropbox/Supernote`（在设备设置中开启 Dropbox 同步）
   - Supernote Partner 应用：在 Partner 中设置的同步文件夹
   - 通过 USB 或 Browse & Access 直接复制的文件夹也可以。

### B. Mac 和 iPad 一起使用（推荐）
仓库需要通过 Obsidian Sync 或 iCloud 在两台设备间同步。

**在 Mac 上**
1. 位置：**仓库外**，仓库外的文件夹按 A 设置
2. 仓库中的文件夹：例如 `Supernote`
3. 开启 **复制到仓库文件夹（供 iPad 和手机使用）**
   - Mac 上的 SuperLink 每 5 分钟把新增或修改的 `.note`、`.snbak` 文件复制到仓库文件夹。单向复制，从不删除任何内容。
   - 也可以用"立即复制"按钮或命令 **"把 Supernote 文件夹复制到仓库"** 马上复制。
4. 使用 Obsidian Sync 时，请开启 设置 → 同步 → **"同步所有其他类型的文件"**，`.note`、`.snbak` 文件才会同步到 iPad。（iCloud 仓库无需额外设置。）

**在 iPad 上**
- 如果插件设置与 Mac 同步（iCloud 仓库，或在 Obsidian Sync 中开启了插件设置同步），无需任何操作。iPad 无法读取仓库外的文件夹，会自动使用 **仓库中的文件夹**（`Supernote`）。
- 如果设置不同步，请在 iPad 上把位置设为 **仓库内**，文件夹设为 `Supernote`。

### C. 只在 iPad（或手机）上使用
1. 位置：**仓库内**，文件夹：例如 `Supernote`
2. 把 Supernote 文件放进这个文件夹——例如用"文件"应用把 Supernote Cloud 或 Dropbox 中的文件复制到仓库的 `Supernote` 文件夹。
3. Highlight 备份可以放在这个文件夹，也可以在导入时从"文件"应用中直接选择。

---

## 导入 Highlight 和 Digest

### 1. 在设备上创建备份
1. Supernote：设置 → **System → Backup and Restore** → 右上角菜单 → **Backup**
2. 勾选 **Digest** → **Back Up Now**
3. **EXPORT** 文件夹中会出现 `Supernote_<日期>.snbak`。开启同步后会自动到达 Supernote 文件夹。

### 2. 在 Obsidian 中导入
- 右键点击 SuperLink 功能区图标 → **导入 Highlight**，或运行命令 **"从 Supernote 备份（.snbak）导入 Highlight"**
  - **找到的备份** 列出 Supernote 文件夹和仓库中的备份，最新的在前。点击"导入"。
  - 列表中没有？用 **"选择 .snbak 文件…"** 从任意位置选择文件（在 iPad 上会打开"文件"应用）。
- 命令 **"导入最新的备份"** 直接打开最新的备份。
- 书籍列表显示每本书的 Highlight 数量和 **新增数量**；选择要导入的书后导入。

### Highlight 写入位置：Bookdrop 书籍笔记
如果有用 [Bookdrop](https://github.com/b2winus/bookdrop) 建立的书籍笔记，Highlight 会写入 **该笔记的 `## Highlights` › `### Supernote`** 之下。[ExCalibre](https://github.com/b2winus/excalibre) 也写在同一个 `## Highlights` 章节的 `### Calibre` 下，所以书籍信息、阅读记录、摘录以及所有设备上的 Highlight 都汇集在一篇笔记中。

```markdown
## Highlights
### Supernote
> [!quote] p. 17 · 2025-03-18 #supernote
> 在设备上划线的句子
### Calibre
#### 第一章 …
> [!quote] 2025-04-02 #calibre
> 在 Calibre 中划线的句子
## Notes
```

按以下顺序查找书籍笔记：
1. 已关联的笔记（`superlink_book` 属性）
2. **Calibre ID**——从 Calibre 发送到 Supernote 的 EPUB 带有 Calibre 的书籍 ID，可以精确匹配
3. **ISBN**——EPUB 内的 ISBN，或文件名中的 ISBN
4. **书名相同**——忽略空格和标点后书名相同、且只有一篇这样的书籍笔记时

- Calibre ID 和 ISBN 从 Supernote 文件夹（或仓库）中 **实际的 EPUB 文件** 读取，因此需要把 `Document` 文件夹同步到 Supernote 文件夹中。
- 书名只是相似的笔记不会被自动使用，SuperLink 会询问"是书籍笔记'…'吗？[使用]"。
- 导入窗口会显示每本书的写入位置（→ 书籍笔记名称及查找方式）。用 **更改…** 可以选择其他书籍笔记、单独的 SuperLink 笔记，或跳过这本书。
- SuperLink 只在 `### Supernote` 小标题内写入，不动笔记的其他部分（摘录、笔记、Bookdrop 属性）。只写入 `superlink_book`、`highlights_supernote`（Highlight 数量）属性，笔记没有 `calibre_uuid` 时会补上。
- 新的 `## Highlights` 章节建在 Bookdrop 的 `## 메모`/`## Notes` 正上方，因此书籍笔记的顺序是 摘录 → Highlight → 笔记。
- 旧版本建立的 `## Supernote Highlights` 章节会在下次导入时自动移到 `## Highlights` › `### Supernote`。
- **没有书籍笔记的书：** 启用 Bookdrop 0.7 或更高版本时，导入窗口会出现 **用 Bookdrop 建立书籍笔记**（**更改…** 列表中也有）。有 ISBN 时直接建立；没有时会打开填好书名的 Bookdrop 搜索窗口。新的书籍笔记也会保存 Calibre ID。
- **标记为在读：** 书籍笔记中有新的 Highlight 时会通知 Bookdrop，"未读"的书会变成"在读"（可在 Bookdrop 中关闭）。
- 没有 Bookdrop 时，没有书籍笔记的书会在 Highlight 文件夹中建立单独的 **SuperLink 笔记**（同时保存从 EPUB 读取的作者、ISBN 和 Calibre ID）。
- 在 设置 → **Highlight 写入位置** 中可以改为"总是写入单独的 SuperLink 笔记"，也可以修改章节标题、小标题和来源标签（默认 `#supernote`，留空则不加）。
- 以前导入到 SuperLink 笔记的书与 Bookdrop 笔记关联后，所有 Highlight 会重新写入书籍笔记。旧的 SuperLink 笔记不会被删除，请确认后自行删除。

### 导入后的效果
- **重新导入** 会跳过已有的 Highlight，只添加新的。笔记改名或移动后也能通过 `superlink_book` 属性找到。
- **合并重复：** 设备把同一句保存了两次（带页码的 Highlight + Digest 分类中的副本）时，会合并为一条，同时保留页码和分类。
- **Digest 分类** 会成为 `#supernote/<分类>` 标签。
- **手写批注** 可以保存为图片、文字（OCR）或两者都要。
  - 图片只裁剪书写部分，每张约 10 KB。
  - 文字识别：**Apple 文字识别**（macOS 13+，免费、离线，仅限 Mac）或 **Claude API**（需要 Anthropic API 密钥，所有设备可用，手写识别最准确）。
  - 无法识别的批注保留为图片。可先用设置中的 **测试识别** 检查引擎。
- 每条 Highlight 第一行末尾的 `%%sl:…%%` 是在阅读模式和实时预览中不显示的短标记，用来防止重新导入时重复。请保留它，否则这条 Highlight 会再次被导入。旧版本的 `%% superlink:… %%` 标记也能识别。

### Highlight 格式（在设置中选择）
| 格式 | 样式 |
|---|---|
| 标注框（Callout） | `> [!quote] p. 17 · 2025-03-18` + 正文（可选标注框类型和折叠） |
| 引用块 | `> 正文` + `> — p. 17 · 日期` |
| 纯文本 | 正文 + *p. 17 · 日期* |
| 自定义模板 | `{{text}} {{page}} {{date}} {{tag}} {{category}} {{comment}} {{handwriting}} {{image}} {{id}}` |

还可以选择是否显示页码、日期、分类以及日期格式，并在设置中实时预览。

---

## 查看 Supernote 笔记

### 笔记列表
- **点击** SuperLink 功能区图标，或运行命令 **"打开 Supernote 笔记列表"** → 列表在左侧边栏打开。
- 按文件夹结构显示 **Supernote 文件夹** 中的笔记和仓库中的其他 `.note` 文件，可搜索和排序（最近修改 / 名称）。
- 点击笔记会在已打开的查看器中打开，没有则在右侧分屏打开。Cmd/Ctrl+点击在新分屏中打开。
- 也可以用命令 **"在分屏中打开 Supernote 笔记"** 搜索并打开。

> **功能区只有一个图标。** 点击打开笔记列表；右键点击打开菜单：笔记列表 · 打开笔记 · 导入 Highlight · 导入最新的备份 · 复制文件夹 · 设置。点击时的操作可在 **设置 → 点击功能区图标** 中修改（在没有右键的 iPad 和手机上，选择"显示菜单"即可一次点按打开菜单）。

### 查看器
| 功能 | 用法 |
|---|---|
| 翻页 | ◀ ▶ 按钮，←/→ 键 |
| 页面与目录面板 | 左侧面板按钮：缩略图，以及由你在 Supernote 上标记的 **标题**（保留手写原样）和 **星标关键词** 生成的目录 |
| 缩放 | − / + 按钮，Cmd/Ctrl+滚轮，Cmd/Ctrl +/−/0。点击缩放比例可适合宽度 |
| 笔记内的链接 | 点击在 Supernote 上建立的链接，可跳到同一笔记的页面、其他笔记（的页面）、网页或仓库中的文档。用 **返回** 按钮或 Alt+← 返回 |
| 识别出的文字 | 用 T 按钮查看，用复制按钮复制（需在设备上为该笔记开启手写识别） |
| 插入到笔记 | 在你最后编辑的 Markdown 笔记的光标处插入识别文字、页面图片或两者，并加上"— 笔记名, p.3"出处 |
| 深色模式 | 深色主题下反转页面颜色（跟随主题 / 始终 / 从不） |
| 自动刷新 | 同步改变笔记后，停留在同一页重新绘制 |

也可以右键点击仓库中的 `.note` 文件 →"在 SuperLink 查看器中打开"。在设置中开启后，单击 `.note` 文件即可打开（可能与其他 Supernote 插件冲突，默认关闭）。

---

## 各设备支持情况

| 功能 | Mac · Windows | iPad · 手机 |
|---|---|---|
| 仓库内的 Supernote 文件夹 | ✓ | ✓ |
| 仓库外的 Supernote 文件夹 | ✓ | —（改用仓库中的文件夹） |
| 复制到仓库（镜像） | ✓ | — |
| 导入备份（找到的备份 / 选择文件） | ✓ | ✓ |
| 手写识别：Apple | 仅 Mac | — |
| 手写识别：Claude API | ✓ | ✓ |
| 笔记查看器 · 列表 · 链接 · 插入到笔记 | ✓ | ✓ |

---

## SuperLink 访问的内容
SuperLink 只在你开启的功能中、并且只在桌面端访问仓库以外的内容：
- **仓库外的文件**（Node.js `fs`）：从设为"仓库外"的 Supernote 文件夹读取 `.note`、`.snbak` 和 EPUB 文件，开启镜像时复制到仓库。从不删除或修改那里的文件。
- **执行系统命令**（`child_process`）：仅用于手写批注的 **Apple 文字识别**，运行 macOS 自带的 `/usr/bin/osascript` 和一个调用 Vision 框架的小脚本。只保存图片或选择 Claude API 时不会使用。
- **网络**：只有在手写识别中选择 Claude API 并填写自己的 API 密钥时，才会连接 `api.anthropic.com`。
- **剪贴板**：只在查看器中点击复制按钮时使用。

在 iPad 和手机上没有前两项，只处理仓库中的文件。

## 已知限制
- 支持用键盘输入的 Digest 评论，但尚未用真实设备数据验证。
- 查看器中的识别文字只在设备上为该笔记开启手写识别时才会出现。
- 复制到仓库的 `.note` 文件会占用 Obsidian Sync 空间（每篇笔记通常几百 KB 到几 MB）。

## 开发
```bash
npm install
npm run build   # 生成 main.js
npm run dev     # 监视变更
npm test        # 单元测试
npm run lint    # 使用与 Obsidian 社区审核相同的规则检查
```
提高 `manifest.json` 中的版本号并推送到 main，GitHub Actions 会构建、测试，并自动创建同名标签和发布。

## 致谢
`.note`/`.mark` 文件的解析与渲染使用了 Brandon Philips 的 [supernote-typescript](https://github.com/philips/supernote-typescript)（Apache-2.0）。
