# pstack {{release}} 中文快速入门

本社区版本适配 Codex 和 DeepSeek Harness，基于 Lauren Tan 的 [pstack {{upstream}}](https://github.com/cursor/plugins/tree/main/pstack)。[English](README.md)

## 安装与首次使用

需要 Node.js 22 或更高版本。Codex 的本地 TOML 检查需要 Python 3.11+。

**Codex** 在终端中执行以下命令。从本地仓库安装时，第一条命令的仓库名换成点号即可。

    codex plugin marketplace add MT3166/cursor-plugins
    codex plugin add pstack@cursor-plugins
    codex plugin list

**DSH** 在已初始化的 profile 中安装。Web 用户将 headless 换成 web，桌面用户使用桌面版的插件管理器。

    dsh plugin --profile headless add @maybemt/dsh-pstack@latest

要在发布前试用本地 DSH 版本，在仓库根目录执行以下两条命令。

    npm pack ./harness/pstack/dsh
    dsh plugin --profile headless add "file:$PWD/maybemt-dsh-pstack-{{release}}.tgz"

重开会话后运行以下命令。status 显示安装版本和本地配置。doctor 会指出缺失文件、模型不可用或无法核实的检查项。首次使用可以继承父模型。

    {{prefix}}help
    {{prefix}}status
    {{prefix}}doctor
    {{prefix}}poteto-mode 找出登录测试失败的原因，先给出复现步骤。

## 按任务选择技能

    {{prefix}}architect 设计缓存接口，明确失效策略和并发边界。
    {{prefix}}swarm 分别检查前端和服务端对登录失败的处理，汇总差异。
    {{prefix}}arena 用同一组测试比较两种缓存实现，选出基础方案。
    {{prefix}}interrogate 审查当前改动，只报告能复现的缺陷。

要配置子代理，可运行 {{prefix}}setup-pstack medium。large、medium、small 分别以 xhigh、high、medium 为目标。配置后开启新会话。若出现单模型提示，检查每个席位是否能选择不同模型。DSH 缺少模型发现能力时会继承父模型，详见[宿主说明](docs/harness/{{id}}.md)。

## 兼容性

| 功能 | Codex CLI | DSH Headless |
| --- | --- | --- |
| 调用 | $pstack:help | /pstack-help |
| 模型配置 | agents 下的角色 TOML | 当前 profile 的 pstack-route.json |
| 多代理 | 需要 spawn_agent 和相应角色支持 | 需要 subagent，指定模型还需模型发现与选择权限 |
| 交互选择 | request_user_input | ask_user_question |
| 无选择控件 | 复制带预算的完整命令 | 复制带预算的完整命令 |

status 统计包内技能。宿主权限和同名技能覆盖可能影响实际可见性。UNKNOWN 表示证据不足。诊断只读，不发送测试请求。

## 升级与卸载

Codex 的 Git 市场先运行 codex plugin marketplace upgrade cursor-plugins，本地市场先更新仓库。再次运行安装插件命令并重开会话。DSH 重跑安装命令并重启对应 profile。卸载时按宿主选择一条命令。

    codex plugin remove pstack@cursor-plugins
    dsh plugin --profile headless remove @maybemt/dsh-pstack

卸载后检查 Codex 的 pstack-*.toml 角色和 pstack-*.config.toml 预设，或 DSH 的 pstack-route.json。保留其他工作流仍在使用的自定义配置。
