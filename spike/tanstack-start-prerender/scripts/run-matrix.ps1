# Runs one build with the given env settings and prints a summary of what was emitted.
# usage: pwsh scripts/run-matrix.ps1 -Name crawl -Mode crawl -Spa 0 [-Mask /x] [-Auto 0]
param(
  [string]$Name,
  [string]$Mode = 'explicit',
  [string]$Spa = '1',
  [string]$Mask = '',
  [string]$Auto = '1'
)
$env:SPIKE_MODE = $Mode
$env:SPIKE_SPA = $Spa
$env:SPIKE_AUTO = $Auto
if ($Mask) { $env:SPIKE_MASK = $Mask } else { Remove-Item Env:SPIKE_MASK -ErrorAction SilentlyContinue }
$sw = [Diagnostics.Stopwatch]::StartNew()
npm run build *> "build-$Name.log"
"[$Name] mode=$Mode spa=$Spa mask=$Mask auto=$Auto exit=$LASTEXITCODE secs=$([math]::Round($sw.Elapsed.TotalSeconds,1))"
Select-String -Path "build-$Name.log" -Pattern '\[prerender\] Prerendered|Error|error|WARN|warn' | ForEach-Object { $_.Line }
$root = (Resolve-Path dist/client).Path
$html = Get-ChildItem dist/client -Recurse -File -Filter *.html | ForEach-Object { $_.FullName.Substring($root.Length).Replace('\', '/') }
"html files: $($html.Count)"
$html | Where-Object { $_ -notmatch '^/(concepts|fineart|music|production)/[^/]+/index.html$' }
"project pages: $(($html | Where-Object { $_ -match '^/(concepts|fineart|music|production)/[^/]+/index.html$' }).Count)"
