# Registration scaffold for a FUTURE signed installed DiamondSite executable.
# This script does NOT change UserChoice/defaults. It must never be run for npm/electron.exe.
[CmdletBinding(SupportsShouldProcess=$true)]
param([Parameter(Mandatory=$true)][string]$InstalledExecutable)
$exe = (Resolve-Path -LiteralPath $InstalledExecutable -ErrorAction Stop).Path
if ((Split-Path -Leaf $exe) -ne 'DiamondSite.exe') { throw 'Expected signed installed DiamondSite.exe, not Electron or a source pilot.' }
if ((Get-AuthenticodeSignature -FilePath $exe).Status -ne 'Valid') { throw 'Registration requires a valid signed native package.' }
$base = 'HKCU:\Software\Clients\StartMenuInternet\DiamondSite'
$prog = 'HKCU:\Software\Classes\DiamondSite.Url'
if ($PSCmdlet.ShouldProcess($exe,'Register DiamondSite as an optional HTTP/HTTPS handler for this user')) {
    New-Item -Path "$base\Capabilities\URLAssociations" -Force | Out-Null
    Set-ItemProperty -Path "$base\Capabilities" -Name ApplicationName -Value 'DiamondSite'
    Set-ItemProperty -Path "$base\Capabilities" -Name ApplicationDescription -Value 'DiamondSite native web browser'
    Set-ItemProperty -Path "$base\Capabilities\URLAssociations" -Name http -Value 'DiamondSite.Url'
    Set-ItemProperty -Path "$base\Capabilities\URLAssociations" -Name https -Value 'DiamondSite.Url'
    New-Item -Path "$base\shell\open\command" -Force | Out-Null
    Set-Item -Path "$base" -Value 'DiamondSite'
    Set-Item -Path "$base\shell\open\command" -Value ('"' + $exe + '"')
    New-Item -Path "$prog\shell\open\command" -Force | Out-Null
    Set-Item -Path $prog -Value 'DiamondSite web link'
    New-ItemProperty -Path $prog -Name 'URL Protocol' -PropertyType String -Value '' -Force | Out-Null
    Set-Item -Path "$prog\shell\open\command" -Value ('"' + $exe + '" "%1"')
    New-Item -Path HKCU:\Software\RegisteredApplications -Force | Out-Null
    Set-ItemProperty -Path HKCU:\Software\RegisteredApplications -Name DiamondSite -Value 'Software\Clients\StartMenuInternet\DiamondSite\Capabilities'
    Write-Output 'Registered as a candidate only. The user must choose DiamondSite in Windows Settings > Apps > Default apps.'
}
