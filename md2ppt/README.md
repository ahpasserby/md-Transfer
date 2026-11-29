# 课堂笔记转 PowerPoint

在任意目录运行 `md2ppt`，直接传入 Markdown 原稿。命令会加载本项目的 Marp 配置，按 16:9 导出。默认在原稿旁生成同名的 `.pptx`，也可用 `-o` 指定输出路径。

```sh
md2ppt '原.md' -o '转.pptx'
md2ppt "笔记/第一课.md" -o "$HOME/Downloads/第一课.pptx"
```

默认使用 Night Owl 课堂主题，在纯色深海蓝（`#011627`）上叠加细星点和右上角的字符流星。代码使用薄荷色提示符和淡紫色 SQL 关键字。[配色来源](https://github.com/sdras/night-owl-vscode-theme)

需要蓝色课堂主题时可加上 `--theme study`，Dracula 深色版可用 `--theme dracula`。[Dracula 原主题](https://draculatheme.com/marp)

`md2ppt` 调用项目锁定版本的 Marp CLI。导出 PPTX 使用本机浏览器，可在项目根目录的 `config.local.json` 中指定 `browser` 和 `browserPath`。安装步骤见[项目首页](../README.md)。若可信的原稿引用了本机图片，可在转换参数中加上 `--allow-local-files`。网页图片需要在导出时可以访问。

课堂模式以单独一行的 `***` 强制换页，建议前后各留一个空行。`# 一级标题` 自动从新页开始，标题横跨两栏。`##` 及以下标题随正文排版。正文中单独成段的 `---` 显示为水平线，文件开头的 YAML 配置仍可照常使用。

从终端复制的 MySQL 或 MariaDB 会话会按提示符识别。即使代码块标成 `sh` 或省略语言，`mysql>` 后的语句和 `->` 续行也使用 SQL 高亮，查询结果按原样显示。普通 Shell 命令继续使用 Shell 高亮。

每页正文先填左栏，再填右栏。代码块在当前栏放不下时，整块移到下一栏。如果空栏能同时容纳代码和前面的简短说明，两者会一起移动。右栏放不下就从下一页左栏开始。遇到比一个空栏还高的代码块，会分段显示并标出原始行号，MySQL 终端记录优先在两条查询之间拆分。正文字号为 23px，代码为 16px。共用版式在 `study-layout.css`，分页逻辑在 `study-pages.mjs`。

默认使用 Marp 的实验性可编辑导出和 LibreOffice Impress。在 PowerPoint 中点入文字框即可修改标题、正文或代码。一段文字可能分成多个文本框，复杂排版可能略有偏移。旧版图片式 PPT 可从原 Markdown 重新导出。

需要固定每页外观或保留演讲者备注时，可使用 `md2ppt 原.md --no-pptx-editable -o 定稿.pptx` 导出整页图片版。运行 `npm test` 可验证分页与代码保留情况。
