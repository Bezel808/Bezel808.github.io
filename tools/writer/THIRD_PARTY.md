# 写作编辑器使用的开源项目

编辑器的正文输入、快捷输入、选区工具栏、斜杠菜单、拖动块、表格和图片控件直接使用 **Milkdown / Crepe 7.23.1**，没有重新实现富文本引擎。Notion 和 Obsidian 只作为交互参考，不包含它们的私有代码。

- [Milkdown / Crepe](https://github.com/Milkdown/milkdown)：MIT，版权属于 Mirone 及项目贡献者。
- [Milkdown 官方使用文档](https://milkdown.dev/docs/guide/using-crepe)：封装接入和功能配置参考。
- [ProseMirror](https://github.com/ProseMirror)：Milkdown 使用的编辑基础，MIT。
- [markdown-it-task-lists](https://github.com/revin/markdown-it-task-lists)：ISC，用于将待办清单渲染到公开博客。
- [esbuild](https://github.com/evanw/esbuild)：MIT，仅用于本机编辑器打包。

依赖版本锁在 `package-lock.json`。各依赖的原始许可随 npm 安装保留在 `node_modules` 内，打包器保留的许可证注释在 `.writer/ui/writer.js.LEGAL.txt`。

自定义部分仅负责本机草稿、封面字段、图片存储、灰色外观和 GitHub 发布。编辑器和草稿均不部署到公网；不接入云端文档同步或 AI 服务。
