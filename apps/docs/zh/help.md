# 解决问题

## 无法启动

- 请确认 `node --version` 显示 24 或更高版本。
- 如果端口被其他程序占用，请换一个：

```bash
PORT=4848 npx chatdraw                # macOS and Linux
$env:PORT=4848; npx chatdraw          # Windows PowerShell
```

## AI 无法连接

如果使用 Claude Code 或 Codex，请先在终端登录对应的应用，然后在 AI 面板中重新检查。

```bash
claude
codex login
```

在 Windows 上，AI 面板目前可能无法启动这些应用。你可以[在常用的工具中提出请求](./connect#在你常用的工具中提出请求)，或使用 API 密钥。

## 服务商拒绝了我的账号

免费套餐或组织的套餐可能无法使用。请换用其他账号或 API 密钥。

## 列表中没有我的图表

列表只显示一个文件夹中的图表。如果之前启动时写了文件夹名称，请用同样的名称启动。

## 其他问题

[请在 GitHub 上告诉我们](https://github.com/kyu-rong/chatdraw/issues/new/choose)。请勿填写 API 密钥。
