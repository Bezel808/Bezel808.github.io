# LinusLab

一个黑白海岛主页：海浪、小船、灯塔、鱼群，以及通向文章和旅行记录的小屋。

- 网站地址：https://bezel808.github.io/
- 博客直达：https://bezel808.github.io/blog/
- 单击左四（较高的房子）打开整页博客，从下向上滑入。海岛标题下只保留 GitHub 链接。
- 单击右侧水上小屋打开 **Travelog**，保留游记、照片和地图。

## 最方便的方式：双击打开写作后台

双击仓库里的 **打开博客写作.command**（这台 Mac 的桌面也有同名入口），会在浏览器中打开私人写作页。

1. 点 **新建文章**，填写标题并写正文。日期和文章地址会自动填写，分类可以修改。
2. 文字会自动保存，直接在文章里显示排版，不需要左右对照。输入 `#` 后按空格会变成一级标题；`##` 加空格为二级标题，`-` 加空格开始列表。输入 `/` 可插入图片、表格、待办清单、引用、代码和分割线，选中文字会出现浮动工具栏。
3. 照片可以拖入正文、粘贴或点击 **插入图片** 选择。顶部 **添加封面** 可上传文章封面，支持调整位置、更换和移除；封面会出现在公开文章和文章列表中。正文图片支持说明文字和调整大小。支持 JPG、PNG、GIF、WebP，每张最多 15 MB；HEIC 请先导出成 JPG。
4. 写好后点 **发布文章**。后台只上传当前文章及它引用的配图，各文件自动使用中文提交说明。后台会等 GitHub 构建成功，再检查公开页面确实是这次文章内容；显示 **已发布** 后即可点击查看文章。失败时会自动重新尝试一次；如果仍未完成，左栏会显示“更新未上线”，可以直接点“重试发布”，无需修改文章文字。
5. 修改旧文章：在左栏打开文章，修改后点 **发布更新**。仅保存草稿不会改变公开版本。

后台只监听本机 `127.0.0.1`，使用本机会话验证和来源检查，不会部署到 GitHub Pages。其他人访问你的网站没有编辑入口。本机草稿、尚未发布的照片、会话文件和发布记录全部保存在被 Git 忽略的 `.writer/` 中；不要把这个目录手动上传或删除，需要备份时可私下备份整个目录。能使用你的电脑账户的人，也可能使用这个后台。

发布使用这台电脑已经登录的 GitHub 账号。如果换电脑，需要先安装 Node.js 22 或更新版本、Git 和 GitHub CLI，并运行 `gh auth login` 登录自己的账号。当前 Mac 已配置。网站构建过程通常需要等待一会儿，后台会显示进度；失败后草稿仍在。不要把“已上传、仍在更新”当成已经上线。即使网页关闭，已开始的发布仍会在本机后台继续；电脑休眠、关机或断网可能中断。

后台在单独的临时副本中发布，不会将其他未提交的网站修改一起上传，也不会覆盖本机正在修改的文件。源码仍保留下面的手动更新方式。

写作核心使用开源 [Milkdown / Crepe](https://github.com/Milkdown/milkdown)（MIT），并非自行编写富文本引擎。文件依旧保存为 Markdown，可以迁移到其他工具。第三方说明见 `tools/writer/THIRD_PARTY.md`。

## 手动更新：编辑 Markdown 文件

推荐用 **VS Code 编辑文件，GitHub Desktop 上传修改**。第一次把仓库下载到电脑后，日常不必输入发布命令。

1. 复制 `content/drafts/first-post.md` 到 `content/posts/`，给文件起一个英文名称，例如 `my-first-journey.md`。
2. 修改开头的标题、日期、分类、摘要和 `slug`（文章网址中的英文名称）。把 `draft: true` 改成 `draft: false`。
3. 在第二个 `---` 后写正文。文章可以用中文，页面导航保持英文。
4. 图片放到 `dist/assets/blog/`，正文用 `![照片说明](/assets/blog/文件名.jpg)` 插入。
5. 在 GitHub Desktop 的 Summary 写清楚这次改了什么，例如“发布东京旅行记录，加入三张街景照片”。点击 **Commit to main**，再点 **Push origin**。
6. GitHub 的 **Actions** 页面中，`Publish LinusLab` 出现绿色勾后，刷新网站。文章列表、分类、归档和独立文章页会自动更新。

一篇文章的开头长这样：

```yaml
---
title: "我的第一篇文章"
date: "2026-11-30"
slug: "my-first-post"
category: "Notes"
summary: "这段话会显示在博客文章列表上。"
draft: false
---
```

正文支持段落、标题、列表、引用、链接、图片、表格和代码块。不需要修改网页布局文件。

`slug` 用小写英文、数字和短横线，同一篇文章发布后尽量保持不变，这样别人收藏的网址不会失效。日期只是排序信息，不是定时发布设置。

## 不装编辑器，也可以在 GitHub 网页更新

- 新文章：进入 `content/posts/`，点 **Add file → Create new file**，填写 `xxx.md`，复制模板后编辑并提交。
- 修改文章：打开对应 Markdown 文件，点铅笔图标，修改后点 **Commit changes**。
- 上传图片：进入 `dist/assets/blog/`，点 **Add file → Upload files**，上传后再到文章里插入图片路径。
- 上传 PDF：进入 `dist/files/papers/` 上传，再在文章里写 `[阅读论文](/files/papers/文件名.pdf)`。
- 文件名建议用英文、数字和短横线，避免复制路径出错。图片先缩小到适合网页浏览的大小。

上传图片或 PDF 只会让文件可访问，不会自动替你写一篇文章；把链接插入文章后，访客才会在文章中看到它。

## 本地预览与后期开发

安装 Node.js 22 或更新的长期支持版本后，在项目文件夹中运行：

```sh
npm ci
npm run preview
```

打开终端给出的 `http://127.0.0.1:4173`。这是自己电脑上的预览，不是公开网站。

- 改文章后运行 `npm run build`，再刷新浏览器；也可以停止预览后重新运行 `npm run preview`。
- 改样式或海岛代码后直接刷新浏览器。
- `npm test` 检查博客生成、内容格式、鱼群和岛屿的一些重要行为。
- 不要直接编辑 `dist/blog/`：它是自动生成的，下一次生成会覆盖。

常改的位置：

| 想改什么 | 修改哪个文件 |
| --- | --- |
| 新文章 / 修改正文 | `content/posts/*.md` |
| 文章图片 | `dist/assets/blog/` |
| PDF 文件 | `dist/files/papers/` |
| 博客浅灰底色、字体、间距 | `dist/blog.css` |
| 博客侧栏、文章列表结构 | `scripts/build-blog.mjs` |
| 整页向上滑入、返回海岛 | `dist/blog.js` |
| 哪栋房子打开博客 | `dist/scene.js` 中的 `attic-house` |
| 房屋悬停高亮和标签 | `dist/house-entrance.js` |
| 房屋位置、大小、朝向、岛屿地形 | `dist/harbour-village.js` |
| 灯塔、小船、海水、固定镜头 | `dist/scene.js` |
| 主页标题和链接 | `dist/index.html`、`dist/style.css` |
| Travelog 的游记、照片、地图轨迹 | `dist/content/travel.json` |

头像、个人简介、About 正文和友链在 `content/site.json` 中修改；`authorName` 是博客左栏显示的名字（目前为 Bezel），`name` 保留网站名称；`bio` 留空就不显示简介，`friends` 留空就不显示友链。文章开头可加 `pinned: true` 置顶，可加 `updated: "2026-11-30"` 显示更新日期。

更多文件的作用见 [文件说明.md](文件说明.md)。

## 更新 Travelog

在电脑上用浏览器打开 `tools/travel-editor.html`，载入 `dist/content/travel.json`，编辑游记、地图大头针和轨迹，然后导出新的 JSON，替换原文件。旅行照片放入 `dist/assets/travel/`，编辑器里填写对应路径。

这个编辑器只在本地导出文件；完成后仍需用 GitHub Desktop 提交并推送，网站才会更新。

## 公开范围与草稿

仓库是 Public：上传到仓库的源码、文件和修改历史都能被别人查看。`draft: true` 只是不生成文章网页，**不代表上传到公开仓库的草稿是私密的**。私人草稿和暂不公开的照片请留在仓库以外的电脑文件夹中。

`content/drafts/first-post.md` 是使用示例，没有真实个人内容。博客首次发布没有虚构文章。

## 自动发布怎么工作

你提交修改后，GitHub Actions 会安装固定版本的文章处理工具，读取 Markdown，生成博客页面，运行检查，然后把 `dist/` 发布到 GitHub Pages。

这借鉴了 Hexo“写 Markdown → 生成网页 → 自动发布”的方式，但保留了自定义海岛主页，并未改成 Hexo 模板。文章会生成独立网址，例如 `https://bezel808.github.io/blog/my-first-post/`，可以直接分享。

如需第一次手动配置：在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。然后到 **Actions → Publish LinusLab → Run workflow** 发布。

## 提交说明约定

第一次导入按文件提交，中文说明解释每个文件产生的效果。例如“让海水起伏、小船漂浮并固定镜头”。以后一个功能涉及多个文件，可以一起提交，并在说明中逐项写清楚效果。

第三方库与字体的许可说明随资源保留；没有把原作者的文章或图片搬入本站。
