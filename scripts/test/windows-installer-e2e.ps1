param(
  [string]$InstallerPath = "",
  [string]$PortableZipPath = "",
  [switch]$SkipInstaller,
  [switch]$KeepTemp
)

$ErrorActionPreference = "Stop"
$ProjectDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$NsisDir = Join-Path $ProjectDir "src-tauri\target\x86_64-pc-windows-msvc\release\bundle\nsis"

function Fail([string]$msg) {
  Write-Host "FAIL: $msg" -ForegroundColor Red
  exit 1
}

function Pass([string]$msg) {
  Write-Host "PASS: $msg" -ForegroundColor Green
}

if (-not $PortableZipPath) {
  $PortableZipPath = Get-ChildItem -Path $NsisDir -Filter "ZhiShi_*_x86_64-portable.zip" -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $InstallerPath) {
  $InstallerPath = Get-ChildItem -Path $NsisDir -Filter "ZhiShi_*_x64-setup.exe" -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $PortableZipPath -or -not (Test-Path -LiteralPath $PortableZipPath)) {
  Fail "未找到便携 ZIP（请先运行 scripts/build/build_windows.ps1）"
}
if (-not $InstallerPath -or -not (Test-Path -LiteralPath $InstallerPath)) {
  Fail "未找到 NSIS 安装包（请先运行 scripts/build/build_windows.ps1）"
}

$Root = Join-Path $env:TEMP ("zhishi-installer-e2e-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Path $Root -Force | Out-Null

function Assert-RequiredFiles([string]$Dir, [string]$Label) {
  $exe = Join-Path $Dir "zhishi.exe"
  if (-not (Test-Path -LiteralPath $exe)) { Fail "$Label 缺少 zhishi.exe" }
  $server = Get-ChildItem -Path $Dir -Recurse -Filter "server-dist.js" -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $server) { Fail "$Label 缺少 server-dist.js" }
  $cliJs = Get-ChildItem -Path $Dir -Recurse -Filter "zhishi.js" -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -match '[\\/]cli[\\/]' } | Select-Object -First 1
  if (-not $cliJs) { Fail "$Label 缺少 cli/zhishi.js" }
  $node = Get-ChildItem -Path $Dir -Recurse -Filter "node.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $node) { Fail "$Label 缺少 bundled node.exe" }
  $ptyPkg = Get-ChildItem -Path $Dir -Recurse -Filter "package.json" -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -match 'pty-runtime.*@lydell.*node-pty[\\/]package\.json$' } | Select-Object -First 1
  if (-not $ptyPkg) { Fail "$Label 缺少 pty-runtime/@lydell/node-pty" }
  $ptyNative = Get-ChildItem -Path $Dir -Recurse -Filter "*.node" -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -match 'node-pty-win32-x64' } | Select-Object -First 1
  if (-not $ptyNative) { Fail "$Label 缺少 node-pty-win32-x64 原生模块" }
  return @{ Exe = $exe; Server = $server.FullName; CliJs = $cliJs.FullName; Node = $node.FullName; PtyDir = Split-Path $ptyPkg.FullName -Parent }
}

function Test-BundledRuntime([hashtable]$Files, [string]$Label) {
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  & $Files.Node --check $Files.Server *> $null
  if ($LASTEXITCODE -ne 0) { Fail "$Label bundled node --check server-dist.js 失败" }
  $helpOut = & $Files.Node $Files.CliJs --help 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0 -or $helpOut -notmatch 'Usage: zhishi') {
    Fail "$Label bundled CLI --help 异常（exit=$LASTEXITCODE）"
  }
  $ptyOut = & $Files.Node -e "const p=require(process.argv[1]); if(typeof p.spawn!=='function') process.exit(2); console.log('pty-ok')" $Files.PtyDir 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0 -or $ptyOut -notmatch 'pty-ok') {
    Fail "$Label pty-runtime 加载失败（exit=$LASTEXITCODE）: $ptyOut"
  }
  $ErrorActionPreference = $prevEap
  Pass "$Label 资源齐全 + bundled server/CLI/pty-runtime 可运行"
}

try {
  # 1. Portable ZIP
  $portableDir = Join-Path $Root "portable"
  Expand-Archive -LiteralPath $PortableZipPath -DestinationPath $portableDir -Force
  $pFiles = Assert-RequiredFiles $portableDir "便携 ZIP"
  Test-BundledRuntime $pFiles "便携 ZIP"

  # 2. NSIS installer: 校验文件头 + 静默安装/卸载
  $installerSize = (Get-Item -LiteralPath $InstallerPath).Length
  if ($installerSize -lt 20MB) { Fail "NSIS 安装包异常小：$installerSize 字节" }
  Pass "NSIS 安装包存在（$([math]::Round($installerSize / 1MB, 1)) MB）"

  if (-not $SkipInstaller) {
    $installDir = Join-Path $Root "installed"
    New-Item -ItemType Directory -Path $installDir -Force | Out-Null
    $proc = Start-Process -FilePath $InstallerPath -ArgumentList "/S", "/D=$installDir" -Wait -PassThru
    if ($proc.ExitCode -ne 0) { Fail "NSIS 静默安装失败 exit=$($proc.ExitCode)" }
    $resolvedInstall = if (Test-Path -LiteralPath (Join-Path $installDir "zhishi.exe")) { $installDir } else { $null }
    if (-not $resolvedInstall) { Fail "NSIS 安装后未在 $installDir 找到 zhishi.exe" }
    $iFiles = Assert-RequiredFiles $resolvedInstall "NSIS 安装目录"
    Test-BundledRuntime $iFiles "NSIS 安装目录"
    Pass "NSIS 静默安装成功（$resolvedInstall）"

    $uninstaller = Join-Path $resolvedInstall "uninstall.exe"
    if (-not (Test-Path -LiteralPath $uninstaller)) { Fail "缺少 uninstall.exe" }
    $uproc = Start-Process -FilePath $uninstaller -ArgumentList "/S" -Wait -PassThru
    if ($uproc.ExitCode -ne 0) { Fail "NSIS 静默卸载失败 exit=$($uproc.ExitCode)" }
    $stillThere = $false
    for ($i = 0; $i -lt 15; $i++) {
      Start-Sleep -Milliseconds 500
      if (-not (Test-Path -LiteralPath (Join-Path $resolvedInstall "zhishi.exe"))) { $stillThere = $false; break }
      $stillThere = $true
    }
    if ($stillThere) { Fail "卸载后 zhishi.exe 仍存在：$resolvedInstall" }
    Pass "NSIS 静默卸载成功（zhishi.exe 已移除）"
  } else {
    Write-Host "SKIP: -SkipInstaller 指定，跳过静默安装/卸载"
  }

  Write-Host "INSTALLER_E2E_PASS" -ForegroundColor Green
} finally {
  if (-not $KeepTemp) {
    Start-Sleep -Milliseconds 500
    Remove-Item -Recurse -Force $Root -ErrorAction SilentlyContinue
  } else {
    Write-Host "临时目录保留：$Root"
  }
}
