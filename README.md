# Career Studio

个人职业生涯工作台，用于维护职业事实、生成定制简历与准备面试。从私人领域入口 [Career Studio](https://jonathanzhuxh.github.io/app_career_studio/) 登录访问。

## 模块结构

- **工作区（Workspace）**：Workplace（JD 分析与简历生成）、Interview（面试问答准备）。
- **维护区（Maintain）**：Basic Info、Professional Profile、Experience、Projects、Philosophy、Templates、**Archive Maintenance（档案维护）**。

## 架构与加密

- **前端与密文**：本仓库仅存放静态前端、公钥配置 `obsidian-key.json` 与密文 `obsidian-data.enc.json`，不含明文。
- **统一信封加密**：与 Private History、Newspaper 共用 `/private/envelope.js`。`backup_obsidian` 的 GitHub Actions 仅使用公钥加密，浏览器登录私人领域后自动解密。
- **源文件**：保存在私有仓库 `backup_obsidian/3-Project/3.2 Career Studio/`。求职申请、草稿与模板保存在浏览器本地。

## Obsidian 同步与反向写回

在 **维护区 → 档案维护（Archive Maintenance）** 中可完成：

1. **手动拉取同步** 或跳转查看 `backup_obsidian` 同步工作流。
2. **反向写回**：粘贴 GitHub Fine-Grained Token（对 `backup_obsidian` 具备 **Contents: Read and write**），保存维护区修改时自动提交到 Obsidian 备份仓库。
   - 如同时授予本仓库 `app_career_studio` 的 **Contents: Read and write**，加密后的令牌会保存为 `write-token.enc.json`，并在你的所有设备间自动共享。
3. **本地导入**：通过 **Import Markdown** 直接导入本地 Obsidian 文件夹（含 `profile.md` 及可选 `experience/`、`projects/`、`philosophy/`）。

## 首次配置

1. 在私人领域 `/private/settings/` 的「应用加密密钥」生成 `obsidian-key.json`，上传到本仓库根目录。
2. 在 `backup_obsidian` 设置 Actions secret `CAREER_STUDIO_TOKEN`（本仓库 Contents 读写权限）。
3. 运行 `Sync Career Studio encrypted archive` 工作流；此后文件夹内变动会自动同步。
