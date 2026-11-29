# md-Transfer

用同一份 Markdown 生成两种 Night Owl 文档。**PPT** 是 16:9 双栏课件，**PDF** 是适合连续阅读的 A4 单栏笔记。两者都使用深海蓝底色、细星点和字符流星，英文正文和标题使用 Times New Roman，代码使用 JetBrains Mono 并保留语法高亮。

## 安装

在 macOS（已安装 Homebrew）或 Debian 12/13（amd64、arm64）上，用 Git 克隆项目并运行安装脚本。

```sh
git clone --depth 1 --branch v1.2.0 https://github.com/ahpasserby/md-Transfer.git
cd md-Transfer
./install.sh
export PATH="$HOME/.local/bin:$PATH"
```

系统缺少 Times New Roman 时，优先使用 TeX Gyre Termes。安装 Times New Roman 后，重新导出即可使用该字体。安装器会补齐 JetBrains Mono。

安装器会检查 Node.js、Python 3、浏览器、LibreOffice Impress、Pandoc 和 XeLaTeX，安装缺少的依赖，并将两个命令链接到 `~/.local/bin`。首次安装 TeX 会下载较大的字体与排版包，系统包管理器可能要求管理员权限。保留克隆目录，以便命令持续读取其中的主题和预设。如果新开的终端找不到命令，把上面的 `export PATH` 加入 shell 启动文件。

## 使用

```sh
md2ppt '课堂笔记.md' -o '课堂演示.pptx'
md2pdf '课堂笔记.md' -o '课堂讲义.pdf'
```

两个命令都可在任意目录运行。省略 `-o`，会在原稿旁生成同名文件。原稿路径含空格时，用引号包住整个路径。

| 输出 | 排版规则 |
| --- | --- |
| PPT | 单独一行的 `***` 或一级标题 `#` 开新页。正文先左后右，当前栏放不下的代码块尽量整块移到下一栏。标题、正文和代码默认导出为可在 PowerPoint 中修改的文本框。 |
| PDF | 正文按 A4 单栏自然分页。`***` 显示分隔线，一级标题接着正文排。正文和代码可选中。长代码块从当前页开始，在页底按行拆开，下一页继续编号。 |

已有安装可重新运行 `./install.sh` 补齐 LibreOffice，再从原 Markdown 导出可编辑的 PPT。Marp 的可编辑模式可能将同一段文字拆成多个文本框。有演讲者备注或需要固定版式时，加 `--no-pptx-editable` 可导出整页图片版。

PPT 也支持 `--theme dracula` 和 `--theme study`。更多参数见 [PPT 使用指南](md2ppt/README.md)。

## 本机配置

[config.json](config.json) 是所有安装共用的默认值。需要指定字体、可执行文件或安装位置时，在同一目录创建 `config.local.json`，只写要覆盖的字段。这个文件由 Git 忽略。示例将 PDF 正文字体改为系统已安装的字体：

```json
{
  "pdfMainFont": "Noto Sans",
  "pptBodyFonts": ["Noto Sans", "Noto Sans CJK SC", "sans-serif"]
}
```

| 字段 | 用途 |
| --- | --- |
| `binDir` | 安装命令的目录。改动后重跑安装器，也可以在安装时指定 `MD_TRANSFER_BIN_DIR`。 |
| `pandoc`、`xelatex` | PDF 工具的命令名或可执行文件路径。 |
| `browser`、`browserPath` | PPT 浏览器类型（`auto`、`chrome`、`edge`、`firefox`）和可选的可执行文件路径。 |
| `pdfMainFont`、`pdfMonoFont`、`pdfCjkFont` | PDF 正文、代码和中文字体。默认分别使用 Times New Roman、JetBrains Mono 和 Fandol 黑体。 |
| `pptBodyFonts`、`pptCodeFonts` | PPT 正文和代码的字体回退顺序。 |

也可用 `MD_TRANSFER_CONFIG` 指定其他覆盖文件。可执行文件路径支持 `~`。相对路径按配置文件所在目录解析。

## 开发与许可

[md2ppt/](md2ppt/) 包含 Marp CLI 配置、主题与分页逻辑。[md2pdf/](md2pdf/) 包含 Pandoc 预设、Lua 过滤器与 XeLaTeX 样式。运行 `npm --prefix md2ppt test` 检查分页；已安装两个命令和 Poppler 时，运行 `./test/installed.sh` 验证实际导出。

项目使用 [MIT 许可证](LICENSE)。Night Owl 配色源自 [Sarah Drasner 的 Night Owl](https://github.com/sdras/night-owl-vscode-theme)，Dracula 主题源自 [Dracula for Marp](https://github.com/dracula/marp)。对应许可证随主题分发。

## 效果展示

同一份 MySQL 课堂笔记，分别导出为双栏幻灯片和 A4 单栏讲义。

### PowerPoint

![MySQL 启动与登录命令的双栏幻灯片](docs/screenshots/ppt-mysql-login.png)

![MySQL 服务、进程与端口的代码示例](docs/screenshots/ppt-mysql-service.png)

![主流数据库介绍的双栏列表](docs/screenshots/ppt-databases.png)

### PDF

| 目录与正文首页 | 查询结果与数据库笔记 |
| --- | --- |
| [![讲义目录、标题与命令示例](docs/screenshots/pdf-contents.png)](docs/screenshots/pdf-contents.png) | [![带行号的 SQL 查询结果和笔记正文](docs/screenshots/pdf-queries.png)](docs/screenshots/pdf-queries.png) |
