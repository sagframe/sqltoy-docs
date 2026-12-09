$ErrorActionPreference = 'Stop'
Set-Location 'D:\personal\github\sqltoy-docs'

function ConvertTo-Sidebar([string]$path) {
    $items = New-Object System.Collections.ArrayList
    $group = $null
    foreach ($line in (Get-Content -LiteralPath $path -Encoding UTF8)) {
        if ($line -match '^\s+\*\s+\[(.+?)\]\((.+?)\)') {
            $t = $Matches[1]
            $l = ($Matches[2] -replace '#.*$', '') -replace '\.md$', ''
            $l = '/' + ($l -replace '^/', '')
            if ($null -ne $group) {
                [void]$group.items.Add([ordered]@{ text = $t; link = $l })
            }
        }
        elseif ($line -match '^\*\s+\[(.+?)\]\((.+?)\)') {
            $t = $Matches[1]
            $l = ($Matches[2] -replace '#.*$', '') -replace '\.md$', ''
            if ($l -match '^http') { continue }
            $l = '/' + ($l -replace '^/', '')
            [void]$items.Add([ordered]@{ text = $t; link = $l })
            $group = $null
        }
        elseif ($line -match '^\*\s+(.+)$') {
            $g = [ordered]@{ text = $Matches[1]; items = (New-Object System.Collections.ArrayList) }
            [void]$items.Add($g)
            $group = $g
        }
    }
    return $items
}

$enc = New-Object System.Text.UTF8Encoding($false)
$zh = ConvertTo-Sidebar '_sidebar.md'
$en = ConvertTo-Sidebar 'en\_sidebar.md'

New-Item -ItemType Directory -Path '.vitepress' -Force | Out-Null
[System.IO.File]::WriteAllText((Join-Path (Get-Location) '.vitepress\sidebar.zh.json'), (ConvertTo-Json -InputObject $zh -Depth 10), $enc)
[System.IO.File]::WriteAllText((Join-Path (Get-Location) '.vitepress\sidebar.en.json'), (ConvertTo-Json -InputObject $en -Depth 10), $enc)

"zh groups: $($zh.Count) ; en groups: $($en.Count)"
"zh sample: " + $zh[0].text + " / " + $zh[0].items[0].link
"en sample: " + $en[0].text + " / " + $en[0].items[0].link
