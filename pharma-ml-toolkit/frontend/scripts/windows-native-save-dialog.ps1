param(
    [Parameter(Mandatory = $true)][string]$TargetPath,
    [ValidateRange(5, 120)][int]$TimeoutSeconds = 60
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

$target = [System.IO.Path]::GetFullPath($TargetPath)
$directory = [System.IO.Path]::GetDirectoryName($target)
New-Item -ItemType Directory -Force -Path $directory | Out-Null
if (Test-Path -LiteralPath $target) {
    Remove-Item -LiteralPath $target -Force
}

$root = [System.Windows.Automation.AutomationElement]::RootElement
$windowCondition = New-Object System.Windows.Automation.PropertyCondition(
    [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
    [System.Windows.Automation.ControlType]::Window
)
$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
$lastWindowNames = @()

while ((Get-Date) -lt $deadline) {
    $windows = $root.FindAll(
        [System.Windows.Automation.TreeScope]::Children,
        $windowCondition
    )
    for ($i = 0; $i -lt $windows.Count; $i++) {
        $window = $windows.Item($i)
        $name = $window.Current.Name
        if ($name) { $lastWindowNames += $name }
        if ($name -notmatch '^(Save As|Save|Export|Select a file)$') {
            continue
        }

        $editCondition = New-Object System.Windows.Automation.PropertyCondition(
            [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
            [System.Windows.Automation.ControlType]::Edit
        )
        $edit = $window.FindFirst(
            [System.Windows.Automation.TreeScope]::Descendants,
            $editCondition
        )
        if ($null -eq $edit) {
            throw "Native save dialog '$name' has no accessible filename edit control."
        }

        $valuePattern = $edit.GetCurrentPattern(
            [System.Windows.Automation.ValuePattern]::Pattern
        )
        $valuePattern.SetValue($target)

        $buttonCondition = New-Object System.Windows.Automation.PropertyCondition(
            [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
            [System.Windows.Automation.ControlType]::Button
        )
        $buttons = $window.FindAll(
            [System.Windows.Automation.TreeScope]::Descendants,
            $buttonCondition
        )
        $saveButton = $null
        for ($j = 0; $j -lt $buttons.Count; $j++) {
            $candidate = $buttons.Item($j)
            if ($candidate.Current.Name -match '^Save$') {
                $saveButton = $candidate
                break
            }
        }
        if ($null -eq $saveButton) {
            throw "Native save dialog '$name' has no accessible Save button."
        }
        $saveButton.GetCurrentPattern(
            [System.Windows.Automation.InvokePattern]::Pattern
        ).Invoke()

        $writeDeadline = (Get-Date).AddSeconds(20)
        while ((Get-Date) -lt $writeDeadline) {
            if (Test-Path -LiteralPath $target) {
                $file = Get-Item -LiteralPath $target
                if ($file.Length -gt 0) {
                    $hash = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
                    [pscustomobject]@{
                        saved = $true
                        path = $target
                        size_bytes = [int64]$file.Length
                        sha256 = $hash
                        dialog_title = $name
                    } | ConvertTo-Json -Compress
                    exit 0
                }
            }
            Start-Sleep -Milliseconds 250
        }
        throw "The save dialog closed but the output file was not written: $target"
    }
    Start-Sleep -Milliseconds 250
}

$distinctNames = @($lastWindowNames | Where-Object { $_ } | Select-Object -Unique)
throw "Timed out waiting for the native Save As dialog. Observed windows: $($distinctNames -join ' | ')"
