---
title: "在这里写文章标题"
date: "2026-11-29"
slug: "first-post"
category: "Notes"
summary: "在这里写显示在博客列表上的摘要。"
draft: true
---

## 小标题

这里写正文。支持 **粗体**、*斜体*、列表、引用和代码。

图片先放到 `dist/assets/blog/`，再像下面这样插入：

```markdown
![照片的文字说明](/assets/blog/my-photo.jpg)
```

PDF 先放到 `dist/files/papers/`，插入方式：

```markdown
[阅读论文](/files/papers/my-paper.pdf)
```

发布时，把这份文件复制到 `content/posts/`，修改上面的信息，并把 `draft: true` 改为 `draft: false`。
