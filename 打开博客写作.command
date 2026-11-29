#!/bin/zsh
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "这台电脑还没有 Node.js，请先安装 Node.js 22 或更新版本。"
  read '?按回车关闭…'
  exit 1
fi
if [[ ! -d node_modules/@milkdown/crepe || ! -d node_modules/esbuild ]]; then
  npm ci || { read '?安装失败，按回车关闭…'; exit 1; }
fi
node scripts/open-writer.mjs || { read '?打开失败，按回车关闭…'; exit 1; }
