param(
    [Parameter(Mandatory = $true)][string]$TargetPath,
    [ValidateRange(5, 120)][int]$TimeoutSeconds = 60
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class NativeSaveDialogWindow {
    [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extraInfo);
}
"@

$target = [System.IO.Path]::GetFullPath($TargetPath)
$directory = [System.IO.Path]::GetDirectoryName($target)
New-Item -ItemType Directory -Force -Path $directory | Out-Null
if (Test-Path -LiteralPath $target) {
    Remove-Item -LiteralPath $target -Force
}

$root = [System.Windows.Automation.AutomationElement]::RootElement
$windowCondition = [System.Windows.Automation.PropertyCondition]::new(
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

        # Prefer an actual File name edit field when Windows exposes one.
        # The Windows 11 Common Item Dialog may expose only the Explorer
        # SearchEditBox to UI Automation; that is NOT the filename field.
        $editCondition = [System.Windows.Automation.PropertyCondition]::new(
            [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
            [System.Windows.Automation.ControlType]::Edit
        )
        $edits = $window.FindAll(
            [System.Windows.Automation.TreeScope]::Descendants,
            $editCondition
        )
        $edit = $null
        $editCandidates = @()
        for ($j = 0; $j -lt $edits.Count; $j++) {
            $candidate = $edits.Item($j)
            $automationId = $candidate.Current.AutomationId
            $fieldName = $candidate.Current.Name
            $editCandidates += ("id={0};name={1};class={2}" -f $automationId, $fieldName, $candidate.Current.ClassName)
            if ($automationId -eq "1001" -or $fieldName -match "^(File name|File name:)$") {
                $edit = $candidate
                break
            }
        }

        $nativeHandle = [IntPtr]$window.Current.NativeWindowHandle
        if ($nativeHandle -eq [IntPtr]::Zero) {
            throw "Native save dialog '$name' has no window handle."
        }
        [NativeSaveDialogWindow]::ShowWindowAsync($nativeHandle, 9) | Out-Null
        if (-not [NativeSaveDialogWindow]::SetForegroundWindow($nativeHandle)) {
            throw "Could not bring native save dialog '$name' to the foreground."
        }
        Start-Sleep -Milliseconds 200

        if ($null -ne $edit) {
            # Avoid ValuePattern.SetValue: the common-dialog provider can
            # block COM calls. Focus the measured filename control and use
            # the Windows input queue instead.
            $rectangle = $edit.Current.BoundingRectangle
            if ($rectangle.IsEmpty -or $rectangle.Width -le 0 -or $rectangle.Height -le 0) {
                throw "Native save dialog '$name' filename field has no usable screen rectangle."
            }
            $clickX = [int]($rectangle.X + ($rectangle.Width / 2))
            $clickY = [int]($rectangle.Y + ($rectangle.Height / 2))
            [NativeSaveDialogWindow]::SetCursorPos($clickX, $clickY) | Out-Null
            [NativeSaveDialogWindow]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
            [NativeSaveDialogWindow]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
            Start-Sleep -Milliseconds 200
        } else {
            # Recent Windows 11 Save As dialogs can omit the File name
            # edit from UIA entirely. Use the dialog's File name access key
            # rather than typing into the similarly exposed SearchEditBox.
            [System.Windows.Forms.SendKeys]::SendWait("%n")
            Start-Sleep -Milliseconds 200
            $focused = [System.Windows.Automation.AutomationElement]::FocusedElement
            if ($null -eq $focused) {
                throw "Native save dialog '$name' did not expose a focused File name control. UIA edits: $($editCandidates -join ' | ')"
            }
            $focusedId = $focused.Current.AutomationId
            if ($focusedId -eq "SearchEditBox" -or $focused.Current.Name -match "^Search") {
                throw "Native save dialog '$name' stayed on the Search box after the File name access key. UIA edits: $($editCandidates -join ' | ')"
            }
        }

        [System.Windows.Forms.SendKeys]::SendWait("^a")
        [System.Windows.Forms.SendKeys]::SendWait($target)
        Start-Sleep -Milliseconds 300

        # When UI Automation exposes the focused text value, verify that
        # the requested target reached that control before submitting it.
        $focused = [System.Windows.Automation.AutomationElement]::FocusedElement
        if ($null -ne $focused -and $focused.Current.AutomationId -eq "SearchEditBox") {
            throw "Native save dialog '$name' typed the target into Search instead of File name."
        }
        if ($null -ne $focused) {
            try {
                $valuePattern = $focused.GetCurrentPattern(
                    [System.Windows.Automation.ValuePattern]::Pattern
                )
                $enteredValue = [string]$valuePattern.Current.Value
                if ($enteredValue -and
                    $enteredValue.Trim('"') -ne $target -and
                    $enteredValue.Trim('"') -ne [System.IO.Path]::GetFileName($target)) {
                    throw "Native filename control contains '$enteredValue' instead of '$target'."
                }
            } catch {
                if ($_.Exception.Message -like "Native filename control contains*") { throw }
                # Some Common Item Dialog controls do not expose ValuePattern;
                # the final non-empty file and SHA-256 checks remain mandatory.
            }
        }
        [System.Windows.Forms.SendKeys]::SendWait("{ENTER}")

        $writeDeadline = (Get-Date).AddSeconds(20)
        while ((Get-Date) -lt $writeDeadline) {
            if (Test-Path -LiteralPath $target) {
                $file = Get-Item -LiteralPath $target
                if ($file.Length -gt 0) {
                    # Use .NET Framework-compatible hashing because the installed
                    # acceptance runner launches powershell.exe (Windows
                    # PowerShell 5.1), not pwsh. Convert.ToHexString exists
                    # only on .NET 5+; BitConverter is available on both hosts.
                    $stream = [System.IO.File]::OpenRead($target)
                    try {
                        $sha256 = [System.Security.Cryptography.SHA256]::Create()
                        try {
                            $hashBytes = $sha256.ComputeHash($stream)
                            $hash = [System.BitConverter]::ToString($hashBytes).Replace("-", "").ToLowerInvariant()
                        } finally {
                            $sha256.Dispose()
                        }
                    } finally {
                        $stream.Dispose()
                    }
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
