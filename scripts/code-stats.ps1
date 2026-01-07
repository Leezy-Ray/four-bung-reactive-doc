# 项目代码量统计脚本

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "     项目代码量统计报告" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# 排除的目录和文件
$excludeDirs = @('node_modules', '.next', '.git', 'dist', 'build')
$excludeFiles = @('bun.lock', 'next-env.d.ts', 'snapshot.json', '_journal.json')

# 统计 TypeScript/React 文件
Write-Host "[TypeScript/React 源代码]" -ForegroundColor Yellow

$tsxFiles = Get-ChildItem -Path . -Include *.tsx -Recurse | 
    Where-Object { 
        $exclude = $false
        foreach ($dir in $excludeDirs) {
            if ($_.FullName -match [regex]::Escape($dir)) { $exclude = $true; break }
        }
        if (-not $exclude) {
            foreach ($file in $excludeFiles) {
                if ($_.Name -eq $file) { $exclude = $true; break }
            }
        }
        -not $exclude
    }

$tsxLines = 0
$tsxFiles | ForEach-Object {
    try {
        $lines = (Get-Content $_.FullName -ErrorAction SilentlyContinue | Measure-Object -Line).Lines
        $tsxLines += $lines
    } catch {}
}

$tsFiles = Get-ChildItem -Path . -Include *.ts -Recurse | 
    Where-Object { 
        $exclude = $false
        foreach ($dir in $excludeDirs) {
            if ($_.FullName -match [regex]::Escape($dir)) { $exclude = $true; break }
        }
        if (-not $exclude) {
            foreach ($file in $excludeFiles) {
                if ($_.Name -eq $file) { $exclude = $true; break }
            }
        }
        -not $exclude
    }

$tsLines = 0
$tsFiles | ForEach-Object {
    try {
        $lines = (Get-Content $_.FullName -ErrorAction SilentlyContinue | Measure-Object -Line).Lines
        $tsLines += $lines
    } catch {}
}

Write-Host "  .tsx 文件: $($tsxFiles.Count) 个文件, $tsxLines 行"
Write-Host "  .ts  文件: $($tsFiles.Count) 个文件, $tsLines 行"
Write-Host "  小计: $($tsxFiles.Count + $tsFiles.Count) 个文件, $($tsxLines + $tsLines) 行" -ForegroundColor Green

# 统计其他文件
Write-Host "`n[其他代码文件]" -ForegroundColor Yellow

$cssFiles = Get-ChildItem -Path . -Include *.css -Recurse | 
    Where-Object { 
        $exclude = $false
        foreach ($dir in $excludeDirs) {
            if ($_.FullName -match [regex]::Escape($dir)) { $exclude = $true; break }
        }
        -not $exclude
    }

$cssLines = 0
$cssFiles | ForEach-Object {
    try {
        $lines = (Get-Content $_.FullName -ErrorAction SilentlyContinue | Measure-Object -Line).Lines
        $cssLines += $lines
    } catch {}
}

$sqlFiles = Get-ChildItem -Path . -Include *.sql -Recurse | 
    Where-Object { 
        $exclude = $false
        foreach ($dir in $excludeDirs) {
            if ($_.FullName -match [regex]::Escape($dir)) { $exclude = $true; break }
        }
        -not $exclude
    }

$sqlLines = 0
$sqlFiles | ForEach-Object {
    try {
        $lines = (Get-Content $_.FullName -ErrorAction SilentlyContinue | Measure-Object -Line).Lines
        $sqlLines += $lines
    } catch {}
}

$mjsFiles = Get-ChildItem -Path . -Include *.mjs -Recurse | 
    Where-Object { 
        $exclude = $false
        foreach ($dir in $excludeDirs) {
            if ($_.FullName -match [regex]::Escape($dir)) { $exclude = $true; break }
        }
        -not $exclude
    }

$mjsLines = 0
$mjsFiles | ForEach-Object {
    try {
        $lines = (Get-Content $_.FullName -ErrorAction SilentlyContinue | Measure-Object -Line).Lines
        $mjsLines += $lines
    } catch {}
}

Write-Host "  .css 文件: $($cssFiles.Count) 个文件, $cssLines 行"
Write-Host "  .sql 文件: $($sqlFiles.Count) 个文件, $sqlLines 行"
Write-Host "  .mjs 文件: $($mjsFiles.Count) 个文件, $mjsLines 行"

# 总计
Write-Host "`n[总计]" -ForegroundColor Cyan
$totalFiles = $tsxFiles.Count + $tsFiles.Count + $cssFiles.Count + $sqlFiles.Count + $mjsFiles.Count
$totalLines = $tsxLines + $tsLines + $cssLines + $sqlLines + $mjsLines
Write-Host "  总文件数: $totalFiles 个" -ForegroundColor Green
Write-Host "  总代码行数: $totalLines 行" -ForegroundColor Green

Write-Host "`n(已排除 node_modules、.next、lock 文件等)" -ForegroundColor Gray
Write-Host "========================================`n" -ForegroundColor Cyan




