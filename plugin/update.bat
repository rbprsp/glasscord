<# :
@echo off
title Glasscord update
set "GLASSCORD_UPDATER=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-Expression ([IO.File]::ReadAllText($env:GLASSCORD_UPDATER))"
echo.
pause
exit /b
#>

# Updates the GlassifyTweaks plugin in a Vencord folder built from source, and the theme
# if it is installed as a file. Your config.ts stays as it is.

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$archive = "https://github.com/rbprsp/glasscord/archive/refs/heads/main.zip"
$data = Join-Path $env:LOCALAPPDATA "Glasscord"
$savedFolder = Join-Path $data "vencord-folder.txt"
$backup = Join-Path $data "previous-plugin"
$clients = "Discord", "DiscordPTB", "DiscordCanary"

$heart = [string][char]0x2665
$animate = -not [Console]::IsOutputRedirected
$stageWidth = 44
$stageHeight = 6
$stageTop = -1

# The cat is drawn on a small canvas at a fixed place in the window.
function New-Canvas {
    , @(1..$stageHeight | ForEach-Object { , (New-Object char[] $stageWidth) })
}

function Add-Text($canvas, [int]$x, [int]$y, [string]$text) {
    for ($i = 0; $i -lt $text.Length; $i++) {
        $column = $x + $i
        if ($y -ge 0 -and $y -lt $stageHeight -and $column -ge 0 -and $column -lt $stageWidth) { $canvas[$y][$column] = $text[$i] }
    }
}

function Add-Cat($canvas, [int]$x, [int]$y, [string]$face, [string]$paws) {
    Add-Text $canvas $x $y " /\_/\ "
    Add-Text $canvas $x ($y + 1) "( $face )"
    Add-Text $canvas $x ($y + 2) $paws
}

function Show-Canvas($canvas, [string]$text) {
    if ($script:stageTop -lt 0) {
        Write-Host ("`n" * $stageHeight)
        $script:stageTop = [Math]::Max(0, [Console]::CursorTop - $stageHeight - 1)
    }
    [Console]::SetCursorPosition(0, $script:stageTop)
    foreach ($row in $canvas) {
        $line = (-join $row).Replace([char]0, [char]32)
        foreach ($part in [regex]::Split($line, "($heart+|[*]+)")) {
            if (-not $part) { continue }
            $color = if ($part[0] -eq $heart) { "Magenta" } elseif ($part[0] -eq "*") { "Yellow" } else { "White" }
            Write-Host $part -NoNewline -ForegroundColor $color
        }
        Write-Host ""
    }
    Write-Host ("  " + $text).PadRight($stageWidth) -ForegroundColor Gray
}

# Walks across the window and leaves paw prints.
function Show-Walk([int]$frame, [string]$text) {
    $canvas = New-Canvas
    $x = $frame % ($stageWidth + 8) - 8
    for ($print = $x - 2; $print -gt $x - 20; $print -= 3) {
        if ($print -ge 0) { Add-Text $canvas $print $(if ($print % 2) { 4 } else { 5 }) "." }
    }
    $face = if ($frame % 17 -lt 2) { "-.-" } else { "o.o" }
    $step = [Math]::Floor($frame / 2) % 2
    Add-Cat $canvas $x (2 - $step) $face $(if ($step) { " (/ /)~" } else { " (\ \)_" })
    Show-Canvas $canvas $text
}

# Types on a keyboard, with sparks flying off.
function Show-Typing([int]$frame, [string]$text) {
    $canvas = New-Canvas
    $left = [Math]::Floor($frame / 2) % 2
    $face = if ($frame % 19 -lt 2) { "-.-" } else { "o.o" }
    Add-Cat $canvas 17 1 $face $(if ($left) { "/U   u\" } else { "/u   U\" })
    Add-Text $canvas 15 4 "[_|_|_|_|_]"
    foreach ($spark in 0..3) {
        $age = ($frame + $spark * 3) % 12
        if ($age -gt 7) { continue }
        $side = if ($spark % 2) { 27 + $age } else { 13 - $age }
        Add-Text $canvas $side (4 - [Math]::Floor($age / 2)) $(if ($spark -eq 3) { $heart } else { "*" })
    }
    Show-Canvas $canvas $text
}

function Show-Happy([string]$text) {
    if (-not $animate) { return }
    foreach ($frame in 0..27) {
        $canvas = New-Canvas
        foreach ($i in 0..8) {
            $y = 5 - ($frame + $i * 5) % 9
            $x = 5 + $i * 4 + ($frame + $i) % 2
            if ($i -ne 4 -and $i -ne 3) { Add-Text $canvas $x $y $heart }
        }
        $jump = if ($frame % 6 -lt 3 -and $frame -lt 27) { 1 } else { 2 }
        Add-Cat $canvas 17 $jump "^.^" $(if ($jump -eq 1) { "\(   )/" } else { " (u u) " })
        Show-Canvas $canvas $text
        Start-Sleep -Milliseconds 110
    }
}

function Show-Sad {
    if (-not $animate -or $script:stageTop -lt 0) { return }
    $canvas = New-Canvas
    Add-Cat $canvas 17 2 ";.;" " (u u) "
    Show-Canvas $canvas ""
    $script:stageTop = -1
}

# Runs slow work in the background so the cat keeps moving.
function Invoke-WithCat([string]$scene, [string]$text, [scriptblock]$work, [object[]]$with) {
    if (-not $animate) { Write-Host $text }
    $shell = [PowerShell]::Create()
    try {
        [void]$shell.AddScript($work.ToString())
        foreach ($value in $with) { [void]$shell.AddArgument($value) }
        $running = $shell.BeginInvoke()
        $frame = 0
        while (-not $running.IsCompleted -or ($animate -and $frame -lt 16)) {
            if ($animate) { & $scene $frame ($text + "." * ([Math]::Floor($frame / 4) % 4)) }
            $frame++
            Start-Sleep -Milliseconds 100
        }
        try { $shell.EndInvoke($running) } catch { throw $_.Exception.GetBaseException().Message }
    } finally {
        $shell.Dispose()
    }
}

function Test-Vencord($folder) {
    $folder -and (Test-Path -LiteralPath (Join-Path $folder "package.json")) -and (Test-Path -LiteralPath (Join-Path $folder "src/userplugins"))
}

# Vencord's installer leaves a small app.asar in Discord that points at the dist folder.
function Find-Vencord {
    if (Test-Path -LiteralPath $savedFolder) { ([IO.File]::ReadAllText($savedFolder)).Trim() }
    foreach ($client in $clients) {
        $folder = Join-Path $env:LOCALAPPDATA $client
        if (-not (Test-Path -LiteralPath $folder)) { continue }
        foreach ($version in Get-ChildItem -LiteralPath $folder -Directory -Filter "app-*" | Sort-Object LastWriteTime -Descending) {
            $asar = Join-Path $version.FullName "resources/app.asar"
            if (-not (Test-Path -LiteralPath $asar -PathType Leaf) -or (Get-Item -LiteralPath $asar).Length -gt 1MB) { continue }
            if ([IO.File]::ReadAllText($asar) -match 'require\("(.+?)[\\/]+patcher\.js"\)') {
                Split-Path ($Matches[1] -replace '\\\\', '\')
            }
        }
    }
    $vesktop = Join-Path $env:APPDATA "vesktop/state.json"
    if (Test-Path -LiteralPath $vesktop) {
        $dist = ([IO.File]::ReadAllText($vesktop) | ConvertFrom-Json).vencordDir
        if ($dist) { Split-Path $dist }
    }
}

function Select-Vencord {
    Write-Host "Can't find the Vencord folder. Choose it in the window."
    Add-Type -AssemblyName System.Windows.Forms
    $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
    $dialog.Description = "Choose the Vencord folder (it has package.json inside)"
    if ($dialog.ShowDialog() -eq "OK") { $dialog.SelectedPath }
}

function Invoke-Pnpm([string]$text, [string[]]$arguments) {
    if (Get-Command pnpm -ErrorAction SilentlyContinue) { $command = "pnpm" }
    elseif (Get-Command corepack -ErrorAction SilentlyContinue) { $command = "corepack"; $arguments = @("pnpm") + $arguments }
    else { throw "pnpm is not installed. Install Node.js, then run: npm install -g pnpm" }

    $result = Invoke-WithCat Show-Typing $text {
        param($folder, $command, $arguments)
        Set-Location -LiteralPath $folder
        $output = & $command @arguments 2>&1 | ForEach-Object { "$_" }
        @{ Code = $LASTEXITCODE; Output = $output }
    } @($vencord, $command, $arguments)

    if ($result.Code -ne 0) {
        Show-Sad
        $result.Output | Select-Object -Last 25 | Out-Host
        throw "pnpm $arguments failed"
    }
}

function Restart-Discord {
    $running = @(Get-Process -Name ($clients + "vesktop") -ErrorAction SilentlyContinue | Where-Object Path | Sort-Object Name -Unique)
    if (-not $running) {
        Write-Host "Start Discord to use the new version."
        return
    }
    if ((Read-Host "Restart Discord now? It ends a current call. [Y/n]") -match '^\s*[nN]') {
        Write-Host "Restart Discord later to use the new version."
        return
    }
    foreach ($app in $running) {
        $name = $app.Name
        $path = $app.Path
        Stop-Process -Name $name -Force
        Start-Sleep -Seconds 2
        $starter = Join-Path $env:LOCALAPPDATA "$name/Update.exe"
        if ($clients -contains $name -and (Test-Path -LiteralPath $starter)) { Start-Process $starter -ArgumentList "--processStart", "$name.exe" }
        else { Start-Process $path }
    }
}

$temp = Join-Path ([IO.Path]::GetTempPath()) ("glasscord-" + [Guid]::NewGuid())
if ($animate) { [Console]::CursorVisible = $false }
try {
    $vencord = Find-Vencord | Where-Object { Test-Vencord $_ } | Select-Object -First 1
    if (-not $vencord) { $vencord = Select-Vencord }
    if (-not (Test-Vencord $vencord)) { throw "This is not a Vencord source folder." }
    Write-Host "Vencord: $vencord"

    New-Item -ItemType Directory -Force -Path $data, $temp | Out-Null
    [IO.File]::WriteAllText($savedFolder, $vencord)

    Invoke-WithCat Show-Walk "Downloading" {
        param($archive, $temp)
        $ErrorActionPreference = "Stop"
        $ProgressPreference = "SilentlyContinue"
        $zip = Join-Path $temp "glasscord.zip"
        Invoke-WebRequest -UseBasicParsing -Uri $archive -OutFile $zip
        Expand-Archive -LiteralPath $zip -DestinationPath $temp
    } @($archive, $temp)
    $source = (Get-ChildItem -LiteralPath $temp -Directory | Select-Object -First 1).FullName
    $new = Join-Path $source "plugin/glassifyTweaks"
    if (-not (Test-Path -LiteralPath (Join-Path $new "index.tsx"))) { throw "The download is incomplete." }

    $plugin = Join-Path $vencord "src/userplugins/glassifyTweaks"
    $config = Join-Path $plugin "config.ts"
    $hadPlugin = Test-Path -LiteralPath $plugin
    if ($hadPlugin) {
        if (Test-Path -LiteralPath $config) { Copy-Item -LiteralPath $config -Destination $new -Force }
        if (Test-Path -LiteralPath $backup) { Remove-Item -LiteralPath $backup -Recurse -Force }
        Copy-Item -LiteralPath $plugin -Destination $backup -Recurse
    }

    try {
        if ($hadPlugin) { Remove-Item -LiteralPath $plugin -Recurse -Force }
        Copy-Item -LiteralPath $new -Destination $plugin -Recurse
        if (-not (Test-Path -LiteralPath (Join-Path $vencord "node_modules"))) { Invoke-Pnpm "Installing packages" @("install", "--frozen-lockfile") }
        Invoke-Pnpm "Building" @("build")
    } catch {
        if (Test-Path -LiteralPath $plugin) { Remove-Item -LiteralPath $plugin -Recurse -Force }
        if ($hadPlugin) { Copy-Item -LiteralPath $backup -Destination $plugin -Recurse }
        Write-Host "Put the old plugin files back."
        throw
    }

    foreach ($app in "Vencord", "vesktop") {
        $theme = Join-Path $env:APPDATA "$app/themes/glasscord.theme.css"
        if (Test-Path -LiteralPath $theme) { Copy-Item -LiteralPath (Join-Path $source "glasscord.theme.css") -Destination $theme -Force }
    }

    Show-Happy "Meow! All done"
    Write-Host "Glasscord is up to date." -ForegroundColor Green
    if ($animate) { [Console]::CursorVisible = $true }
    Restart-Discord
} catch {
    Show-Sad
    Write-Host "Update failed: $($_.Exception.Message)" -ForegroundColor Red
} finally {
    if ($animate) { [Console]::CursorVisible = $true }
    if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force }
}
