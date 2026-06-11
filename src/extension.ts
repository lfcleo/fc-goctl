import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import * as yaml from 'js-yaml';

/**
 * 弹窗提示用户输入内容，并进行非空及非法字符校验
 */
async function promptForInput(prompt: string, placeHolder: string): Promise<string | undefined> {
    return await vscode.window.showInputBox({
        prompt,
        placeHolder,
        validateInput: (value) => {
            if (!value || !value.trim()) {
                return '输入内容不能为空';
            }
            if (/[<>:"/\\|?*]/.test(value)) {
                return '包含非法字符';
            }
            return null;
        },
    });
}

/**
 * 在指定目录下打开终端并执行命令
 */
function runInTerminal(cwd: string, command: string, terminalName: string) {
    const terminal = vscode.window.createTerminal({
        name: `goctl - ${terminalName}`,
        cwd: cwd,
    });
    terminal.show();
    terminal.sendText(command);
}

/**
 * 【目录右键】创建 .api 文件
 */
async function createApiFile(uri: vscode.Uri | undefined) {
    if (!uri) { return; }
    const fileName = await promptForInput('请输入 .api 文件名称（不含扩展名）', '例如: user');
    if (!fileName) { return; }
    runInTerminal(uri.fsPath, `goctl api -o ${fileName.trim()}.api`, fileName.trim());
}

/**
 * 【目录右键】创建 .proto 文件
 */
async function createProtoFile(uri: vscode.Uri | undefined) {
    if (!uri) { return; }
    const fileName = await promptForInput('请输入 .proto 文件名称（不含扩展名）', '例如: user');
    if (!fileName) { return; }
    runInTerminal(uri.fsPath, `goctl rpc -o ${fileName.trim()}.proto`, fileName.trim());
}

/**
 * 【文件右键】针对 .api 文件生成 API 代码框架
 */
async function generateApiCode(uri: vscode.Uri | undefined) {
    if (!uri) { return; }
    const filePath = uri.fsPath;
    const fileName = path.basename(filePath);
    if (!fileName.endsWith('.api')) {
        vscode.window.showErrorMessage('请选择 .api 文件执行此命令');
        return;
    }
    runInTerminal(path.dirname(filePath), `goctl api go --api ${fileName} --dir .`, fileName);
}

/**
 * 【文件右键】针对 .proto 文件生成 RPC 代码框架
 */
async function generateRpcCode(uri: vscode.Uri | undefined) {
    if (!uri) { return; }
    
    const filePath = uri.fsPath;
    const fileName = path.basename(filePath);
    
    if (!fileName.endsWith('.proto')) {
        vscode.window.showErrorMessage('请选择 .proto 文件执行此命令');
        return;
    }

    // 1. 弹窗让用户选择是否进行服务分组
    const groupChoice = await vscode.window.showQuickPick(
        [
            { 
                label: '不进行服务分组', 
                description: '适合 .proto 中只有单个 service 的情况 (不加 -m)', 
                value: false 
            },
            { 
                label: '进行服务分组', 
                description: '适合 .proto 中有多个 service 的情况 (加 -m)', 
                value: true 
            }
        ],
        { placeHolder: '请选择是否进行 RPC 服务分组？' }
    );

    // 如果用户按 ESC 取消了选择，则终止流程
    if (groupChoice === undefined) { return; }

    // 2. 根据选择决定是否添加 -m 参数 (multiple flag)
    const multipleFlag = groupChoice.value ? ' -m' : '';

    // 3. 拼接并执行最终命令
    const command = `goctl rpc protoc ${fileName} --go_out=. --go-grpc_out=. --zrpc_out=.${multipleFlag}`;
    
    runInTerminal(path.dirname(filePath), command, fileName);
}

/**
 * 【文件右键】针对 .yaml 文件生成 Model 代码
 * 流程：读取YAML -> 校验DataSource -> 输入表名 -> 选择是否归类文件夹 -> 选择是否使用缓存 -> 拼接命令执行
 */
async function generateModelCode(uri: vscode.Uri | undefined) {
    if (!uri) { return; }

    const filePath = uri.fsPath;
    const dirPath = path.dirname(filePath);
    const fileName = path.basename(filePath);

    // 1. 读取并解析 YAML 文件
    let config: any;
    try {
        const fileContent = fs.readFileSync(filePath, 'utf-8');
        config = yaml.load(fileContent);
    } catch (err) {
        vscode.window.showErrorMessage(`YAML 文件解析失败: ${(err as Error).message}`);
        return;
    }

    // 2. 提取 DataSource 字段（兼容多种命名风格）
    const rawDataSource = config?.DataSource
        || config?.datasource
        || config?.Mysql?.DataSource
        || config?.mysql?.datasource;

    if (!rawDataSource) {
        vscode.window.showWarningMessage('缺少 DataSource 配置，无法创建 model！');
        return;
    }

    // 3. 弹窗让用户输入数据库表名
    const tableName = await promptForInput('请输入要生成的数据库表名', '例如: sys_user');
    if (!tableName) { return; }

    // 4. 弹窗让用户选择是否归类到独立文件夹
    const folderChoice = await vscode.window.showQuickPick(
        [
            { label: '否', description: '直接生成在 ../internal/model 目录下', value: false },
            { label: '是', description: '归类到独立文件夹 (如 ../internal/model/sysuser)', value: true }
        ],
        { placeHolder: '是否将生成的 Model 代码归类到独立文件夹中？' }
    );

    // 如果用户按 ESC 取消了选择，则终止流程
    if (folderChoice === undefined) { return; }

    // 5. 根据选择计算最终的 --dir 路径
    let modelDir = '../internal/model';
    if (folderChoice.value) {
        // 处理表名：去除所有非字母和数字的字符（如下划线），并转换为全小写
        // 例如: sys_user -> sysuser, sysUser -> sysuser, user -> user
        const folderName = tableName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        modelDir = `../internal/model/${folderName}`;
    }

    // 6. 弹窗让用户选择是否使用缓存
    const cacheChoice = await vscode.window.showQuickPick(
        [
            { label: '否', description: '不使用缓存（不带 -c 参数）', value: false },
            { label: '是', description: '使用 Redis 缓存（带 -c 参数）', value: true }
        ],
        { placeHolder: '是否使用缓存（生成带 Cache 的 Model 代码）？' }
    );

    // 如果用户按 ESC 取消了选择，则终止流程
    if (cacheChoice === undefined) { return; }

    const cacheFlag = cacheChoice.value ? ' -c' : '';

    // 7. 清理 DSN：
    //    - 截取 ? 前面的部分（去掉查询参数，避免 goctl 解析报错）
    //    - 清除所有换行符、回车符、空格
    //    - 处理单引号转义
    const cleanDataSource = String(rawDataSource)
        .split('?')[0]                          // 截取 ? 前的部分（没有 ? 则保留完整字符串）
        .replace(/[\r\n\s]+/g, '')              // 清除换行、回车、空格
        .replace(/'/g, "'\\''");                // 转义单引号

    // 8. 拼接并执行最终命令
    const command = `goctl model mysql datasource -url='${cleanDataSource}' --table ${tableName.trim()} --dir ${modelDir}${cacheFlag}`;

    runInTerminal(dirPath, command, `${fileName}-model`);
}

/**
 * 【文件右键】针对 .api 文件生成 swagger 文档
 */
async function generateSwaggerCode(uri: vscode.Uri | undefined) {
    if (!uri) { return; }

    const filePath = uri.fsPath;
    const dirPath = path.dirname(filePath);
    const fileName = path.basename(filePath); 

    // 1. 获取当前文件所属的工作区（项目根目录）
    const workspaceFolder = vscode.workspace.getWorkspaceFolder(uri);
    if (!workspaceFolder) {
        vscode.window.showErrorMessage('无法获取项目根目录，请确保该文件在 VS Code 打开的工作区内！');
        return;
    }
    
    // 2. 拼接项目根目录下的 swagger 文件夹绝对路径
    const rootPath = workspaceFolder.uri.fsPath;
    const swaggerDir = path.join(rootPath, 'swagger');

    // 3. 拼接并执行命令
    // 注意：路径使用双引号包裹，防止路径中存在空格导致命令报错
    const command = `goctl api swagger --api "${fileName}" --dir "${swaggerDir}"`;
    
    runInTerminal(dirPath, command, `${fileName}-swagger`);
}

export function activate(context: vscode.ExtensionContext) {
    context.subscriptions.push(
        // 目录级命令
        vscode.commands.registerCommand('fc-goctl.createApiFile', (uri: vscode.Uri) => createApiFile(uri)),
        vscode.commands.registerCommand('fc-goctl.createProtoFile', (uri: vscode.Uri) => createProtoFile(uri)),
        // 文件级命令
        vscode.commands.registerCommand('fc-goctl.generateApiCode', (uri: vscode.Uri) => generateApiCode(uri)),
        vscode.commands.registerCommand('fc-goctl.generateRpcCode', (uri: vscode.Uri) => generateRpcCode(uri)),
        vscode.commands.registerCommand('fc-goctl.generateModelCode', (uri: vscode.Uri) => generateModelCode(uri)),
        vscode.commands.registerCommand('fc-goctl.generateSwagger', (uri: vscode.Uri) => generateSwaggerCode(uri))
    );
}

export function deactivate() {}