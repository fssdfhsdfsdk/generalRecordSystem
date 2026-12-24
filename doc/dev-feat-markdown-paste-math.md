# 开发特性：Markdown 富文本粘贴与数学公式兼容

> 版本：v1.5.x（缺陷修复与兼容增强，不升级主版本号）
> 相关文件：
> - `src/markdownClipboard.js`
> - `src/components/MarkdownEditor.jsx`
> - `src/components/Markdown.jsx`
> - `package.json` / `package-lock.json`
> - `src/styles.css`（沿用现有 Markdown 样式）
> - 验证样例：`code_read_system/test.md`
> - 缺陷记录：`bug-tracks.md`（BUG-042 / BUG-043 的修复背景）

---

## 1. 背景与目标

系统所有正文输入都复用 `MarkdownEditor`，所有展示都复用 `Markdown` 组件。实际使用中出现两类问题：

1. **富文本复制到编辑器后丢失格式**
   - 在页面的 Markdown 预览区选中标题、粗体、列表、代码块、表格、公式等复制，粘贴到 Typora / Obsidian 仍保持 Markdown；
   - 粘贴回本系统的 `MarkdownEditor` 文本框后，只剩浏览器对 HTML 序列化出的 `text/plain`，公式和 Markdown 语法全部丢失。

2. **公式双重转义导致无法渲染**
   - 手工书写或从部分编辑器粘贴的公式可能出现：
     - `\(...\)` / `\[...\]`（单反斜杠）
     - `\\(...\\)` / `\\[...\\]`（双反斜杠）
     - 正文内 `x\_{0}`、`\\frac`、`\\prime` 等 Turndown 转义痕迹
   - 旧渲染逻辑只接受单反斜杠定界符，并把双反斜杠当作转义序列，导致预览区直接显示原始 LaTeX 文本；
   - 同时需保留 3 个及以上反斜杠（如 `\\\\(`、`\\\\[`）的原文语义，不能误改写。

本特性的目标：

- 在 `MarkdownEditor` 中支持将富文本剪贴板 HTML 转换成 Markdown 后粘贴；
- 普通纯文本粘贴保持浏览器默认行为，不拦截、不额外转义；
- 渲染侧兼容 1～2 个反斜杠的 LaTeX 定界符，并还原一层 Turndown 转义；
- 3 个及以上反斜杠的序列保持原文；
- 保证 `code_read_system/test.md` 以及带双反斜杠转义的正文可以正确渲染为 KaTeX 公式，且代码块 / 行内代码中的 LaTeX 不被误处理。

---

## 2. 总体数据流

```text
用户复制页面渲染结果
        │
        ▼
剪贴板同时包含 text/html 与 text/plain
        │
        ▼
MarkdownEditor.onPaste
  ├─ 读取 clipboardData.getData('text/html')
  ├─ richClipboardToMarkdown(html, plainText)
  │     ├─ hasRichFormatting(html)？否 → 返回 null，走浏览器默认粘贴
  │     ├─ Turndown + GFM 将 HTML 转为 Markdown
  │     │     ├─ 自定义规则：忽略复制按钮
  │     │     ├─ 自定义规则：KaTeX annotation → $...$ / $$...$$
  │     │     ├─ 自定义规则：代码围栏安全长度 + 语言保留
  │     │     └─ 重写 escape：保护成对反斜杠 LaTeX 片段
  │     └─ 与 text/plain 对比，纯文本无格式时返回 null
  ├─ 拦截粘贴（preventDefault）
  ├─ 优先 document.execCommand('insertText')
  └─ 失败回退受控 onChange + 恢复选区光标
        │
        ▼
Markdown 渲染
  ├─ protectCode：暂存围栏代码块 / 行内代码
  ├─ normalizeMathDelimiters：1～2 个反斜杠定界符归一化
  │     └─ 双反斜杠正文 restoreEscapedMath 还原一层转义
  ├─ remark-gfm + remark-math
  └─ rehype-highlight + rehype-katex → 预览 HTML
```

---

## 3. 剪贴板 HTML → Markdown 转换（BUG-042）

### 3.1 依赖选择

新增依赖：

```json
{
  "turndown": "^7.2.5",
  "turndown-plugin-gfm": "^1.0.2"
}
```

选择原因：

- Turndown 是浏览器/Node 通用、可扩展规则的 HTML → Markdown 转换器；
- `turndown-plugin-gfm` 补齐表格、删除线、任务列表、代码高亮等 GFM 能力；
- 所有转换在前端本地完成，不依赖后端接口或外部服务。

### 3.2 导出接口

`src/markdownClipboard.js` 提供：

| 接口 | 作用 |
| --- | --- |
| `htmlToMarkdown(html)` | 直接执行 HTML → Markdown 转换，供测试或内部调用 |
| `richClipboardToMarkdown(html, plainText)` | 判断是否真正含富文本格式；是则返回 Markdown，否则返回 `null` |
| `findLatexSegmentEnd(text, start)` | 识别从 `start` 开始的成对反斜杠 LaTeX 片段，返回结束位置（不含）或 `-1` |
| 默认导出 `htmlToMarkdown` | 兼容默认导入方式 |

### 3.3 富文本判定

`<textarea>` 的默认粘贴只读取 `text/plain`。如果剪贴板 HTML 只是普通段落，直接拦截反而可能改变换行或转义文本中的 `*`、`_` 等字符，因此先判定是否存在真正的 Markdown 相关标签：

- 浏览器环境：用 `DOMParser` 解析 HTML，检查是否包含
  `a[href]`、`b`、`strong`、`i`、`em`、`u`、`s`、`del`、`strike`、`code`、`pre`、
  `h1`~`h6`、`ul`、`ol`、`blockquote`、`table`、`img`、`input`、`hr`、`sup`、`sub`、
  `kbd`、`mark`、`math`、`.katex`、`.katex-display` 等；
- Node / 无 `DOMParser` 环境：使用等效正则兜底；
- 即使命中富文本标签，也会再将转换结果与 `text/plain` 对比；两者相同（除首尾空白）则返回 `null`，继续走默认粘贴。

**Markdown 源码优先（Obsidian 兼容）**

Obsidian 等 Markdown 编辑器复制选区时会同时写入：
- `text/plain`：原始 Markdown 源码；
- `text/html`：渲染后的 HTML。

如果直接转换 `text/html`，源码中的 Obsidian 语法（如 `[[双链]]`、`==高亮==`、callout 等）会被改写。因此 `richClipboardToMarkdown` 会先调用 `looksLikeMarkdown(plainText)`，检测 `text/plain` 是否已经是 Markdown 源码；命中则返回 `null`，交给浏览器默认的纯文本粘贴：

- 标题行（`# ...`）、围栏代码（```` ``` ```` / `~~~`）、引用行（`> ...`）；
- 任务列表（`- [ ]` / `- [x]`）、表格分隔行；
- Markdown 链接 / 图片、`[[双链]]` / `![[嵌入]]`；
- 行内代码、`$...$` / `$$...$$`、`\(...\)` / `\[...\]`；
- 脚注定义、YAML frontmatter（`--- ... ---`）。

说明：

- 该检测不使用单独的强调标记 `**`，避免渲染结果中字面保留的 `**` 误触发；
- 也不使用普通 `1.` / `- ` 列表行作为判定信号：浏览器复制网页渲染后的列表时，`text/plain` 同样可能带有编号或短横线，误判会跳过 HTML → Markdown 转换，导致网页文章粘贴后丢失标题、粗体与行内代码格式。

示例：

- `<p>普通文本</p>` + `text/plain = 普通文本` → `null`（不拦截）
- `<p><strong>粗体</strong></p>` + `text/plain = 粗体` → `**粗体**`
- `<p>a * b [c] _d_</p>` + 对应纯文本 → `null`（不拦截，不额外转义）

### 3.4 Turndown 配置与自定义规则

基础配置：

```js
new TurndownService({
  headingStyle: 'atx',
  hr: '---',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
  fence: '```',
  emDelimiter: '*',
  strongDelimiter: '**',
  linkStyle: 'inlined',
})
```

随后注册 `gfm` 插件，并追加以下自定义规则（`addRule` 优先级高于默认规则与插件规则）：

#### 3.4.1 忽略 UI 元素

```js
service.addRule('ignoreMarkdownUi', {
  filter: (node) =>
    node.nodeType === 1 &&
    (node.nodeName === 'BUTTON' ||
      /(?:^|\s)md-code-copy(?:\s|$)/.test(className(node))),
  replacement: () => '',
})
```

避免代码块右上角的复制按钮等界面元素被转换进 Markdown。

#### 3.4.2 KaTeX 公式还原

渲染后的 KaTeX 结构通常为：

```html
<span class="katex" data-tex="E=mc^2">
  <span class="katex-mathml">
    <math><semantics>
      <annotation encoding="application/x-tex">E=mc^2</annotation>
    </semantics></math>
  </span>
  <span class="katex-html" aria-hidden="true">...</span>
</span>
```

**关键点**：真实浏览器复制渲染结果时，剪贴板 HTML 会丢弃 MathML 的 `<annotation>` 标签，因此仅从 `<annotation>` 读取源码不可靠。`Markdown.jsx` 在 `rehype-katex` 之后追加 `rehypeKatexSource` 插件，把原始 TeX 写入 KaTeX 外层节点的 `data-tex` 属性（`data-*` 属性会被剪贴板保留）。

规则：

- 匹配 `span.katex` / `span.katex-display`；
- 优先读取 `data-tex` 属性，其次读取子节点 `[data-tex]`，最后回退到 `annotation[encoding="application/x-tex"]`；
- 行内公式输出 `` $${tex}$ ``，块级公式输出：

```markdown
$$
{tex}
$$
```

- 若自身带 `katex-display` 类或位于 `.katex-display` 内，按块级输出；
- 无源码信息时降级使用原有 `content`。

#### 3.4.3 代码围栏语言与反引号安全长度

```js
service.addRule('fencedCodeWithSafeFence', {
  filter: (node) =>
    node.nodeName === 'PRE' &&
    node.firstChild &&
    node.firstChild.nodeName === 'CODE',
  replacement: (content, node) => {
    const codeNode = node.firstChild
    const raw = codeNode.textContent || ''
    const langMatch = className(codeNode).match(/(?:language|lang)-([^\s]+)/)
    const language = langMatch ? langMatch[1] : ''
    const longestFence = Math.max(
      0,
      ...(raw.match(/`+/g) || []).map((run) => run.length),
    )
    const fence = '`'.repeat(Math.max(3, longestFence + 1))
    return `\n\n${fence}${language}\n${raw.replace(/\n$/, '')}\n${fence}\n\n`
  },
})
```

效果：

- `<pre><code class="hljs language-python">...` → ```` ```python ````；
- 代码内容包含 ```` ``` ```` 时，外层围栏自动加长为 4 个反引号，避免提前截断。

### 3.5 重写 `service.escape` 保护 LaTeX 片段

Turndown 默认会对文本节点中的 Markdown 标点做转义，例如：

| 原字符 | Turndown 默认输出 |
| --- | --- |
| `\` | `\\` |
| `_` | `\_` |
| `*` | `\*` |
| `[` / `]` | `\[` / `\]` |

这会把 Mathtext / LaTeX 误伤为 `\\frac`、`x\_{0}`、`\[` 等。为此重写 `service.escape`：

1. 扫描文本，遇到反斜杠时调用 `findLatexSegmentEnd(text, start)`；
2. `findLatexSegmentEnd` 识别**任意反斜杠层数**的成对定界符：
   - 起始：一段连续 `\` + `(` 或 `[`；
   - 结束：对应的 `)` 或 `]`，且其前面至少 1 个 `\`；
   - 支持单反斜杠、双反斜杠及 3 个以上反斜杠的转义序列；
3. 找到完整片段则**原样保留**，其余普通文本仍交给 Turndown 默认 `escape` 处理；
4. 普通文本中 Turndown 为字面方括号添加的 `\[` / `\]` 会还原为 `[` / `]`，避免它们在渲染阶段被误判为块级公式定界符；
5. 剪贴板中由浏览器序列化产生的 `&nbsp;`（`\u00a0`）统一还原为普通空格，避免粘贴后正文出现多余的不换行空格。

支持示例：

```text
\(x^2 + y^2\)            → 原样保留
\\(x\_{0} + \\frac{1}{2}\\) → 原样保留（正文中的转义不会再次翻倍）
\\\\(x+y\\\\)            → 原样保留
```

注意：此处“原样保留”是指剪贴板文本不会在粘贴时被 Turndown 继续转义；渲染阶段的还原与归一化见第 4 节。

---

## 4. 编辑器粘贴处理（`MarkdownEditor.jsx`）

### 4.1 事件流程

```js
const handlePaste = (event) => {
  const clipboard = event.clipboardData
  if (!clipboard) return
  const html = clipboard.getData('text/html')
  if (!html) return
  const markdown = richClipboardToMarkdown(html, clipboard.getData('text/plain'))
  if (markdown == null) return

  event.preventDefault()
  const element = event.target
  const start = typeof element?.selectionStart === 'number'
    ? element.selectionStart
    : text.length
  const end = typeof element?.selectionEnd === 'number'
    ? element.selectionEnd
    : start

  let inserted = false
  try {
    element?.focus?.()
    inserted = document.execCommand('insertText', false, markdown)
  } catch {
    inserted = false
  }
  if (inserted) return

  const nextValue = `${text.slice(0, start)}${markdown}${text.slice(end)}`
  onChange?.(nextValue)
  pendingCursorRef.current = { element, position: start + markdown.length }
}
```

设计要点：

- **优先 `execCommand('insertText')`**：保留浏览器原生的输入事件与撤销栈；
- **失败回退受控更新**：基于当前 `value` 与选区拼接新值，调用 `onChange(nextValue)`；
- **光标恢复**：通过 `pendingCursorRef` 记录目标位置，在 `text` 更新后的 `useEffect` 中调用 `setSelectionRange(position, position)`；
- **普通粘贴零干预**：`richClipboardToMarkdown` 返回 `null` 时直接返回，不调用 `preventDefault`。

### 4.2 选区替换行为

在文本中间选中内容并粘贴时：

```text
A[B]  →  粘贴 **X**  →  A**X**
```

- 替换选中的 `[B]`；
- 光标落在插入内容之后（`start + markdown.length`）。

---

## 5. 数学公式规范化（BUG-043）

### 5.1 为什么仅修粘贴不够

- 已有正文可能已经保存了双反斜杠版本（`\\(...\\)`、`x\_{0}`、`\\frac`）；
- Turndown 对公式文本的转义也会产生一层 `\` / `_` / `*` / `[` / `]`；
- 因此渲染侧必须兼容双反斜杠定界符，并在进入 KaTeX 前还原一层 Turndown 转义。

### 5.2 归一化规则

`normalizeMathDelimiters(value)` 处理约定：

| 原始写法 | 处理结果 |
| --- | --- |
| `\( ... \)` | 行内 `$ ... $` |
| `\[ ... \]` | 块级 `$$ ... $$`（前后补空行） |
| `\\( ... \\)` | 行内 `$ ... $`，正文还原一层转义 |
| `\\[ ... \\]` | 块级 `$$ ... $$`，正文还原一层转义 |
| `\\\( ... \\\)`（3 个反斜杠） | 保持原文，不归一化 |
| `\\\\( ... \\\\)`（4 个反斜杠） | 保持原文，不归一化 |
| 代码块 / 行内代码中的上述写法 | 保持原样，不参与公式解析 |
| `$...$` / `$$...$$` | 保持原样，交给 remark-math |

### 5.3 代码保护

先调用 `protectCode(value)`：

1. 按行识别围栏代码块（`` ``` `` / `~~~`，支持 3 个及以上围栏长度与匹配关闭）；
2. 识别行内代码 span；
3. 将代码块和行内代码替换为占位 token（`\uE000{index}\uE001`）；
4. 公式归一化完成后再还原占位 token。

因此代码块中的 `\\(x\\)` 或 `\[...\]` 不会被改写。

### 5.4 单遍扫描算法

不能先用全局正则分别替换块级和行内公式，否则双反斜杠公式正文中经 Turndown 转义的 `\[...\]` 可能被误判为块级公式。实现改为**从左到右单遍扫描**：

1. 用 `openRe` 查找最早出现的合法开定界符：
   ```js
   const openRe = /(?<!\\)(\\{1,2})(?![\\])([\(\[])/g
   ```
   - `(?<!\\)` 保证反斜杠段从完整起点开始；
   - `(\\{1,2})` 只接受 1～2 个反斜杠；
   - `(?![\\])` 阻止匹配 3 个及以上反斜杠的后半段；
   - `([\(\[]])` 捕获 `(` 或 `[`。

2. 根据开定界符类型寻找对应的闭定界符：
   - 行内：`(?<!\\)(\\{1,2})(?![\\])\)`
   - 块级：`(?<!\\)(\\{1,2})(?![\\])\]`
   - 要求闭定界符的反斜杠数量与开定界符一致，避免把正文中被转义的字面方括号（单反斜杠 `\]`）误当成块级闭合；
   - 找不到闭定界符时跳过该开定界符，继续向后扫描。

3. 计算正文与是否还原转义：
   ```js
   const shouldRestore = openSlashes.length === 2
   const body = shouldRestore ? restoreEscapedMath(rawBody) : rawBody
   ```

4. 输出替换：
   - 块级：`\n\n$$\n${body.trim()}\n$$\n\n`
   - 行内：`$${body.replace(/\s*\n\s*/g, ' ').trim()}$`

5. 未匹配的文本原样保留，最后还原代码占位 token。

### 5.5 转义还原 `restoreEscapedMath`

```js
export function restoreEscapedMath(value) {
  return String(value ?? '')
    .replace(/\\\\/g, '\\')
    .replace(/(?<!\\)\\_/g, '_')
    .replace(/(?<!\\)\\\*/g, '*')
    .replace(/(?<!\\)\\\[/g, '[')
    .replace(/(?<!\\)\\\]/g, ']')
    .replace(/(?<!\\)\\`/g, '`')
}
```

顺序说明：

1. 先把连续两个反斜杠还原为一个（`\\frac` → `\frac`）；
2. 再还原 Turndown 对 `_`、`*`、`[`、`]`、反引号的单层转义；
3. 负向后顾 `(?<!\\)` 避免把 `\\[` 这类 LaTeX 换行/间距序列中的第二个反斜杠误删。

示例：

| 双反斜杠原始内容 | 归一化后进入 KaTeX 的正文 |
| --- | --- |
| `\\(x\_{0} + \\frac{1}{2}\\)` | `$x_{0} + \frac{1}{2}$` |
| `\\[ \[0,1\] + \\frac{a}{b} \\]` | `$$ [0,1] + \frac{a}{b} $$` |
| `\\\\(c+d\\\\)` | 保持原文 `\\\\(c+d\\\\)` |

---

## 6. 验证记录

### 6.1 Node / Markdown 转换验证

`markdownClipboard.js` 转换断言通过：

- 标题 → `# 标题`
- 粗体 / 斜体 → `**粗体**` / `*斜体*`
- 行内代码 → `` `inline` ``（含反引号时自动加长）
- 链接 → `[示例](https://example.com)`
- 嵌套列表、引用、表格、任务列表转换正确
- 带语言代码块：包含 ```` ``` ```` 时围栏自动变为 4 个反引号
- KaTeX 行内 / 块级公式 → `$x^2 + y^2$` / `$$\n\frac{a}{b}\n$$`
- 纯文本 HTML（`<p>普通文本</p>`）返回 `null`
- 单 / 双 / 四反斜杠 LaTeX 片段在 `service.escape` 中不被二次转义

### 6.2 公式归一化验证

- 单反斜杠行内 / 块级：`$a^2+b^2$`、`$$\na^2+b^2\n$$`
- 双反斜杠行内 / 块级：同上，且 `x\_{0}`、`\\frac` 还原为 `x_{0}`、`\frac`
- 3 个反斜杠：`\\\\(` / `\\\[` 原样保留
- 4 个反斜杠：`\\\\(` / `\\\\[` 原样保留
- 代码块、行内代码中的公式写法原样保留
- `$...$` 原样交给 remark-math

### 6.3 浏览器端验证

在无头 Chrome 中向 `#/docs/new` 的 `MarkdownEditor` 派发带 `text/html` + `text/plain` 的 `paste` 事件：

- 富文本粘贴：标题、粗体/斜体、行内代码、列表、带语言代码块、公式均转为 Markdown；
- 中间选区粘贴：`A[B]` 粘贴 `**X**` 得到 `A**X**`，光标位于 `6`；
- 普通纯文本 HTML：`defaultPrevented === false`，不拦截默认粘贴；
- 网页渲染文章局部复制（标题 / 粗体 / 行内代码 / 有序列表 / 无序列表，`text/plain` 带 `1.` 与 `- ` 列表标记）粘贴到编辑器，仍正确转换为带 `### **...**`、反引号与列表的 Markdown，不误走纯文本粘贴；
- 双反斜杠粘贴内容预览：3 个 KaTeX 节点、0 个 `.katex-error`、四反斜杠内容保持原文；
- `code_read_system/test.md` 预览：**31 个 `.katex` 节点、0 个 `.katex-error`、1 个表格**；
- 页面 console error 为 0；
- `npm run build` 生产构建成功。

**真实数据库与真实剪贴板闭环验证（2026-12-24 补测）**

1. 将 `test.md` 正文直接写入 `docs.db` 的 `documents.reading_notes`（通过 `POST /api/docs`），接口回读与文件完全一致，页面渲染 **31 个 `.katex`、0 个错误、1 个表格**；
2. 写入 `records.db` 的 `records` 字段并通过记录详情抽屉查看，同样 **31 / 0 / 1**；
3. 在真实 Chrome 中选中数据库文档渲染区域并 `Ctrl+C`：
   - 剪贴板 HTML 中 `<annotation>` 已被浏览器剥离（`annotation = 0`）；
   - 但 `data-tex` 属性保留 33 处（含外层 `katex-display` 与内层 `katex`），公式源码可完整恢复；
4. 将该剪贴板 HTML 粘贴回编辑器：
   - 生成 Markdown 5114 字符、66 个 `$`、0 个不换行空格；
   - 预览 **31 个 `.katex`、0 个错误、1 个表格**；
5. 将粘贴生成的 Markdown 再写入 `docs.db` 新文档并打开：
   - 仍为 **31 个 `.katex`、0 个错误、1 个表格**；
   - 页面 console error 为 0；
6. 模拟 Obsidian 剪贴板（`text/plain` 为 Markdown 源码、`text/html` 为渲染 HTML）并执行真实 `Ctrl+V`：
   - `looksLikeMarkdown(plainText)` 命中；
   - 文本框内容与原始 Markdown 源码逐字符一致（标题、粗体、`[[双链]]`、任务列表、`==高亮==`、代码块、公式均未被改写）；
   - 系统渲染页复制（`text/plain` 不含结构性 Markdown 信号）仍会进入 HTML → Markdown 转换，`test.md` 预览保持 **31 个 KaTeX、0 个错误、1 个表格**。

Vite SSR 渲染验证同样确认：

- `normalizeMathDelimiters` 对单 / 双反斜杠定界符、转义正文、三 / 四反斜杠的处理符合预期；
- `test.md` 渲染 31 个 KaTeX 节点、0 个错误、1 个表格，无未处理的原始 `\(...\)` 文本。

---

## 7. 已知边界与维护建议

- 仅支持 1～2 个反斜杠的 `\(` / `\[` 定界符；3 个及以上按原文保留，避免破坏转义语义。
- 富文本检测依赖常见语义化 HTML 标签与 KaTeX class；若外部编辑器只输出带内联样式的 `<span>`（如 `style="font-weight:bold"`），Turndown 默认不会将其识别为粗体，也不会拦截该纯文本粘贴。
- 剪贴板 HTML 中不存在 KaTeX `<annotation>` 时，公式规则降级为普通内容，无法还原源码。
- 修改 Markdown 渲染或粘贴逻辑后需重新执行 `npm run build`；验证公式回归建议同时检查：
  1. `code_read_system/test.md` 的 KaTeX 节点数量与错误数；
  2. 单 / 双 / 四反斜杠样例；
  3. 代码块 / 行内代码不被误改；
  4. 纯文本 HTML 粘贴不拦截。
