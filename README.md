# fc-goctl

`fc-goctl` 是一个面向 [go-zero](https://go-zero.dev/) / `goctl` 的 VS Code 辅助扩展。

它把常用的 `goctl` 命令集成到 VS Code 资源管理器右键菜单中，减少手动输入命令的成本，适合在 go-zero 项目中快速创建 `.api`、`.proto` 文件，以及生成 API、RPC、Model 和 Swagger 相关代码。

## 右键菜单入口

| 入口位置 | 文件类型 | 命令 |
| --- | --- | --- |
| 目录 | 文件夹 | `Goctl: 创建 .api 文件` |
| 目录 | 文件夹 | `Goctl: 创建 .proto 文件` |
| 文件 | `.api` | `Goctl: 生成 API 代码` |
| 文件 | `.api` | `Goctl: 创建 swagger 文件` |
| 文件 | `.proto` | `Goctl: 生成 RPC 代码` |
| 文件 | `.yaml` / `.yml` | `Goctl: 生成 Model 代码` |

## 实际执行命令

### 创建 `.api` 文件

在所选目录执行：

```bash
goctl api -o <name>.api
```

### 创建 `.proto` 文件

在所选目录执行：

```bash
goctl rpc -o <name>.proto
```

### 生成 API 代码

在 `.api` 文件所在目录执行：

```bash
goctl api go --api <file>.api --dir .
```

### 生成 RPC 代码

在 `.proto` 文件所在目录执行。

不进行服务分组时：

```bash
goctl rpc protoc <file>.proto --go_out=. --go-grpc_out=. --zrpc_out=.
```

进行服务分组时：

```bash
goctl rpc protoc <file>.proto --go_out=. --go-grpc_out=. --zrpc_out=. -m
```

### 生成 Model 代码

在 `.yaml` / `.yml` 文件所在目录执行。

不使用缓存时：

```bash
goctl model mysql datasource -url='<DataSource>' --table <table> --dir ../internal/model
```

使用缓存时：

```bash
goctl model mysql datasource -url='<DataSource>' --table <table> --dir ../internal/model -c
```

如果选择归类到独立目录，`--dir` 会变为：

```text
../internal/model/<normalized-table-name>
```

例如 `sys_user` 会变为：

```bash
goctl model mysql datasource -url='<DataSource>' --table sys_user --dir ../internal/model/sysuser
```

### 生成 Swagger 文件

在 `.api` 文件所在目录执行，并把结果输出到当前工作区根目录的 `swagger` 目录：

```bash
goctl api swagger --api "<file>.api" --dir "<workspace>/swagger"
```

## 功能

### 创建 goctl 文件

在资源管理器中右键目录，可以执行：

- `Goctl: 创建 .api 文件`
- `Goctl: 创建 .proto 文件`

执行后会提示输入文件名，并在所选目录中打开终端执行对应的 `goctl` 创建命令。

### 生成 API 代码

在 `.api` 文件上右键执行：

- `Goctl: 生成 API 代码`

扩展会在当前 `.api` 文件所在目录执行：

```bash
goctl api go --api <file>.api --dir .
```

### 生成 RPC 代码

在 `.proto` 文件上右键执行：

- `Goctl: 生成 RPC 代码`

执行时会询问是否进行服务分组：

- 不进行服务分组：适合 `.proto` 中只有单个 `service` 的场景
- 进行服务分组：适合 `.proto` 中有多个 `service` 的场景，会追加 `-m` 参数

最终会在当前 `.proto` 文件所在目录执行 `goctl rpc protoc` 相关命令。

### 生成 Model 代码

在 `.yaml` 或 `.yml` 文件上右键执行：

- `Goctl: 生成 Model 代码`

扩展会从 YAML 配置中读取数据库连接配置，并引导完成以下选项：

1. 输入要生成的数据库表名
2. 选择是否把生成结果归类到独立目录
3. 选择是否生成带 Redis Cache 的 Model 代码

支持读取以下配置位置：

```yaml
DataSource: user:password@tcp(127.0.0.1:3306)/database
```

```yaml
datasource: user:password@tcp(127.0.0.1:3306)/database
```

```yaml
Mysql:
  DataSource: user:password@tcp(127.0.0.1:3306)/database
```

```yaml
mysql:
  datasource: user:password@tcp(127.0.0.1:3306)/database
```

生成命令默认输出到：

```text
../internal/model
```

如果选择归类到独立目录，会根据表名生成一个小写目录名，例如：

```text
sys_user -> ../internal/model/sysuser
```

如果选择使用缓存，会追加 `-c` 参数。

### 生成 Swagger 文件

在 `.api` 文件上右键执行：

- `Goctl: 创建 swagger 文件`

扩展会在当前工作区根目录下生成或使用 `swagger` 目录，并执行：

```bash
goctl api swagger --api "<file>.api" --dir "<workspace>/swagger"
```

## 使用方式

1. 在 VS Code 中打开 go-zero 项目
2. 确保本机已经安装并可以直接执行 `goctl`
3. 在资源管理器中右键目录或指定文件
4. 选择对应的 `Goctl` 命令
5. 根据弹窗提示输入或选择参数
6. 扩展会自动打开 VS Code 终端并执行命令

## 前置要求

需要提前安装：

- VS Code `^1.74.0`
- Go
- goctl
- goctl 生成 RPC 代码所需的 protobuf / grpc 相关工具链

`goctl` 需要能够在系统终端中直接访问，例如：

```bash
goctl --version
```

## 说明

扩展不会直接生成代码文件，而是根据右键入口和用户选择拼接 `goctl` 命令，并在 VS Code 终端中执行。实际生成结果以本机安装的 `goctl` 行为为准。

## 打包说明
因为项目使用 `pnpm` 的原因，要执行

```
pnpm approve-builds
```

批准依赖包安装脚本才行。