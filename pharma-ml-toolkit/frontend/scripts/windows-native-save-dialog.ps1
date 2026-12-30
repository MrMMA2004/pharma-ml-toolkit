param(
    [Parameter(Mandatory = $true)][string]$TargetPath,
    [ValidateRange(5, 120)][int]$TimeoutSeconds = 60,
    [switch]$ValidateOnly
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class NativeSaveDialogWindow {
    private const uint WM_SETTEXT = 0x000C;
    private const uint WM_GETTEXT = 0x000D;
    private const uint BM_CLICK = 0x00F5;
    private const uint SMTO_ABORTIFHUNG = 0x0002;

    [DllImport("user32.dll")]
    public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool SetCursorPos(int x, int y);

    [DllImport("user32.dll")]
    public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extraInfo);

    [DllImport("user32.dll")]
    public static extern IntPtr GetDlgItem(IntPtr hDlg, int nIDDlgItem);

    [DllImport("user32.dll")]
    public static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsWindowEnabled(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern int GetDlgCtrlID(IntPtr hWnd);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "GetClassNameW")]
    private static extern int GetClassNameNative(IntPtr hWnd, StringBuilder className, int maxCount);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageTimeoutW", SetLastError = true)]
    private static extern IntPtr SendMessageTimeoutText(
        IntPtr hWnd, uint msg, IntPtr wParam, string lParam,
        uint flags, uint timeout, out IntPtr result);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageTimeoutW", SetLastError = true)]
    private static extern IntPtr SendMessageTimeoutBuffer(
        IntPtr hWnd, uint msg, IntPtr wParam, StringBuilder lParam,
        uint flags, uint timeout, out IntPtr result);

    [DllImport("user32.dll", EntryPoint = "SendMessageTimeoutW", SetLastError = true)]
    private static extern IntPtr SendMessageTimeoutAction(
        IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam,
        uint flags, uint timeout, out IntPtr result);

    public static bool SetFilenameText(IntPtr editHandle, string value) {
        IntPtr result;
        IntPtr sent = SendMessageTimeoutText(
            editHandle, WM_SETTEXT, IntPtr.Zero, value,
            SMTO_ABORTIFHUNG, 5000, out result);
        return sent != IntPtr.Zero && result != IntPtr.Zero;
    }

    public static string ReadFilenameText(IntPtr editHandle) {
        var buffer = new StringBuilder(32768);
        IntPtr result;
        IntPtr sent = SendMessageTimeoutBuffer(
            editHandle, WM_GETTEXT, new IntPtr(buffer.Capacity), buffer,
            SMTO_ABORTIFHUNG, 5000, out result);
        if (sent == IntPtr.Zero) {
            throw new InvalidOperationException(
                "WM_GETTEXT timed out or failed for the Save As filename control.");
        }
        return buffer.ToString();
    }

    public static bool ClickSaveButton(IntPtr buttonHandle) {
        IntPtr result;
        IntPtr sent = SendMessageTimeoutAction(
            buttonHandle, BM_CLICK, IntPtr.Zero, IntPtr.Zero,
            SMTO_ABORTIFHUNG, 5000, out result);
        return sent != IntPtr.Zero;
    }

    public static string GetControlClassName(IntPtr hWnd) {
        var buffer = new StringBuilder(256);
        int length = GetClassNameNative(hWnd, buffer, buffer.Capacity);
        return length > 0 ? buffer.ToString() : "";
    }

    public static void ClickAt(int x, int y) {
        SetCursorPos(x, y);
        mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero);
        mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero);
    }
}
"@

# ValidateOnly is used by Windows CI to compile the embedded C# P/Invoke
# declarations without opening a native dialog or writing a file.
if ($ValidateOnly) {
    [pscustomobject]@{
        compiled = $true
        interop = "NativeSaveDialogWindow"
    } | ConvertTo-Json -Compress
    return
}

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

<<<<<<< HEAD
        $editCondition = [System.Windows.Automation.PropertyCondition]::new(
            [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
            [System.Windows.Automation.ControlType]::Edit
        )
        $edits = $window.FindAll(
            [System.Windows.Automation.TreeScope]::Descendants,
            $editCondition
        )
        if ($edits.Count -eq 0) {
            throw "Native save dialog '$name' has no accessible filename edit control."
        }

        # Prefer the common-dialog File name field (AutomationId 1001).
        # Some Windows builds expose the label instead, so keep a readable
        # fallback and report candidates when neither is identifiable.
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
        if ($null -eq $edit) {
            if ($edits.Count -eq 1) {
                $edit = $edits.Item(0)
            } else {
                throw "Could not identify the native filename field in '$name'. Candidates: $($editCandidates -join ' | ')"
            }
        }

=======
>>>>>>> origin/fix/api-contract-test-expectations-2026-12-30
        $nativeHandle = [IntPtr]$window.Current.NativeWindowHandle
        if ($nativeHandle -eq [IntPtr]::Zero) {
            throw "Native save dialog '$name' has no window handle."
        }
        [NativeSaveDialogWindow]::ShowWindowAsync($nativeHandle, 9) | Out-Null
        if (-not [NativeSaveDialogWindow]::SetForegroundWindow($nativeHandle)) {
            throw "Could not bring native save dialog '$name' to the foreground."
        }

<<<<<<< HEAD
        $rectangle = $edit.Current.BoundingRectangle
        if ($rectangle.IsEmpty -or $rectangle.Width -le 0 -or $rectangle.Height -le 0) {
            throw "Native save dialog '$name' filename field has no usable screen rectangle."
        }
        $clickX = [int]($rectangle.X + ($rectangle.Width / 2))
        $clickY = [int]($rectangle.Y + ($rectangle.Height / 2))
        [NativeSaveDialogWindow]::SetCursorPos($clickX, $clickY) | Out-Null
        [NativeSaveDialogWindow]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
        [NativeSaveDialogWindow]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
        Start-Sleep -Milliseconds 250

        [System.Windows.Forms.SendKeys]::SendWait("^a")
        [System.Windows.Forms.SendKeys]::SendWait($target)
        Start-Sleep -Milliseconds 300

        # Do not dismiss the dialog until the focused control reports the
        # requested target. This catches focus failures while the dialog
        # remains open and includes the actual UIA fields in the failure.
        $valuePattern = $edit.GetCurrentPattern(
            [System.Windows.Automation.ValuePattern]::Pattern
        )
        $enteredValue = [string]$valuePattern.Current.Value
        if ($enteredValue.Trim('"') -ne $target -and
            $enteredValue.Trim('"') -ne [System.IO.Path]::GetFileName($target)) {
            throw "Native filename field did not accept the requested target. Entered='$enteredValue'; expected='$target'; controls=$($editCandidates -join ' | ')"
        }

        $buttonCondition = [System.Windows.Automation.PropertyCondition]::new(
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
=======
        # The Windows Common Item Dialog exposes the filename edit as
        # AutomationId 1001 inside FileNameControlHost. Do not select an
        # arbitrary Edit control (for example, the address/navigation field).
        $editTypeCondition = [System.Windows.Automation.PropertyCondition]::new(
            [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
            [System.Windows.Automation.ControlType]::Edit
        )
        $editIdCondition = [System.Windows.Automation.PropertyCondition]::new(
            [System.Windows.Automation.AutomationElement]::AutomationIdProperty,
            "1001"
        )
        $editCondition = [System.Windows.Automation.AndCondition]::new(
            $editTypeCondition,
            $editIdCondition
        )
        $edit = $window.FindFirst(
            [System.Windows.Automation.TreeScope]::Descendants,
            $editCondition
        )

        if ($null -eq $edit) {
            $hostCondition = [System.Windows.Automation.PropertyCondition]::new(
                [System.Windows.Automation.AutomationElement]::AutomationIdProperty,
                "FileNameControlHost"
            )
            $fileNameHost = $window.FindFirst(
                [System.Windows.Automation.TreeScope]::Descendants,
                $hostCondition
            )
            if ($null -ne $fileNameHost) {
                $edit = $fileNameHost.FindFirst(
                    [System.Windows.Automation.TreeScope]::Descendants,
                    $editCondition
                )
            }
        }

        if ($null -eq $edit) {
            $allEdits = $window.FindAll(
                [System.Windows.Automation.TreeScope]::Descendants,
                $editTypeCondition
            )
            $preferred = @()
            for ($j = 0; $j -lt $allEdits.Count; $j++) {
                $candidate = $allEdits.Item($j)
                if (
                    $candidate.Current.AutomationId -eq "1001" -or
                    $candidate.Current.Name -match '(?i)file\s*name'
                ) {
                    $preferred += $candidate
                }
            }
            if ($preferred.Count -eq 1) {
                $edit = $preferred[0]
            } elseif ($preferred.Count -gt 1) {
                $edit = $preferred | Where-Object {
                    $_.Current.AutomationId -eq "1001"
                } | Select-Object -First 1
            } elseif ($allEdits.Count -eq 1) {
                $edit = $allEdits.Item(0)
            } else {
                $candidateSummary = @()
                for ($j = 0; $j -lt $allEdits.Count; $j++) {
                    $candidate = $allEdits.Item($j)
                    $candidateSummary += (
                        "name='{0}', automationId='{1}', hwnd={2}" -f
                        $candidate.Current.Name,
                        $candidate.Current.AutomationId,
                        $candidate.Current.NativeWindowHandle
                    )
                }
                throw (
                    "Native save dialog '$name' did not expose a unique filename Edit control. " +
                    "Candidates: $($candidateSummary -join ' | ')"
                )
            }
        }

        if ($null -eq $edit) {
            throw "Native save dialog '$name' exposed no identifiable filename Edit control."
        }

        $editHandle = [IntPtr]$edit.Current.NativeWindowHandle
        if ($editHandle -eq [IntPtr]::Zero -or -not [NativeSaveDialogWindow]::IsWindow($editHandle)) {
            throw (
                "The filename Edit control was identified by UI Automation but has no valid HWND. " +
                "AutomationId='$($edit.Current.AutomationId)', name='$($edit.Current.Name)'."
            )
        }

        $editAutomationId = $edit.Current.AutomationId
        $editControlId = [NativeSaveDialogWindow]::GetDlgCtrlID($editHandle)
        $setText = [NativeSaveDialogWindow]::SetFilenameText($editHandle, $target)
        if (-not $setText) {
            throw "WM_SETTEXT could not set the filename control (AutomationId='$editAutomationId', controlId=$editControlId)."
        }
        $observedFilename = [NativeSaveDialogWindow]::ReadFilenameText($editHandle)
        if ($observedFilename -cne $target) {
            throw "The native filename control did not retain the requested path. Expected='$target'; observed='$observedFilename'."
        }

        # IFileDialog's Save button is IDOK (control id 1). Use the native
        # button handle where available; otherwise click the UIA Save button.
        $saveButtonHandle = [NativeSaveDialogWindow]::GetDlgItem($nativeHandle, 1)
        $saveButtonClass = ""
        $saveMethod = ""
        if (
            $saveButtonHandle -ne [IntPtr]::Zero -and
            [NativeSaveDialogWindow]::IsWindow($saveButtonHandle)
        ) {
            $saveButtonClass = [NativeSaveDialogWindow]::GetControlClassName($saveButtonHandle)
            if (
                $saveButtonClass -eq "Button" -and
                [NativeSaveDialogWindow]::IsWindowEnabled($saveButtonHandle)
            ) {
                if (-not [NativeSaveDialogWindow]::ClickSaveButton($saveButtonHandle)) {
                    throw "The native IDOK Save button did not accept BM_CLICK."
                }
                $saveMethod = "BM_CLICK(IDOK)"
            }
        }

        if ($saveMethod -eq "") {
            $buttonTypeCondition = [System.Windows.Automation.PropertyCondition]::new(
                [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
                [System.Windows.Automation.ControlType]::Button
            )
            $buttons = $window.FindAll(
                [System.Windows.Automation.TreeScope]::Descendants,
                $buttonTypeCondition
            )
            $saveButton = $null
            for ($j = 0; $j -lt $buttons.Count; $j++) {
                if ($buttons.Item($j).Current.Name -match '^\s*&?Save\s*$') {
                    $saveButton = $buttons.Item($j)
                    break
                }
            }
            if ($null -eq $saveButton) {
                throw "The native save dialog filename is set, but no Save/IDOK button was found."
            }
            $buttonRect = $saveButton.Current.BoundingRectangle
            if ($buttonRect.IsEmpty -or $buttonRect.Width -le 0 -or $buttonRect.Height -le 0) {
                throw "The native Save button has no usable screen rectangle."
            }
            $buttonX = [int]($buttonRect.X + ($buttonRect.Width / 2))
            $buttonY = [int]($buttonRect.Y + ($buttonRect.Height / 2))
            [NativeSaveDialogWindow]::ClickAt($buttonX, $buttonY)
            $saveMethod = "UIAutomation-identified Save button coordinate click"
        }
>>>>>>> origin/fix/api-contract-test-expectations-2026-12-30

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
                        filename_automation_id = $editAutomationId
                        filename_control_id = $editControlId
                        save_button_method = $saveMethod
                    } | ConvertTo-Json -Compress
                    exit 0
                }
            }
            Start-Sleep -Milliseconds 250
        }
        throw (
            "The native Save dialog accepted the filename but the output file was not written: $target. " +
            "Observed filename='$observedFilename'; filename AutomationId='$editAutomationId'; " +
            "filename control id=$editControlId; save button class='$saveButtonClass'; save method='$saveMethod'."
        )
    }
    Start-Sleep -Milliseconds 250
}

$distinctNames = @($lastWindowNames | Where-Object { $_ } | Select-Object -Unique)
throw "Timed out waiting for the native Save As dialog. Observed windows: $($distinctNames -join ' | ')"
