# Finalize the encrypted test artifact on the machine holding the recipient key.
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string]$EncryptedPackage,
    [Parameter(Mandatory)] [string]$PrivateKey,
    [Parameter(Mandatory)] [string]$Destination,
    [string]$OpenSsl = 'C:\Program Files\Git\usr\bin\openssl.exe'
)
$ErrorActionPreference = 'Stop'
if (-not $env:OVPNPLUS_DIRECTORY_KEY) { throw 'Local directory configuration is missing' }
$config = $env:OVPNPLUS_DIRECTORY_KEY
Remove-Item Env:\OVPNPLUS_DIRECTORY_KEY
$file = Get-Item -LiteralPath $EncryptedPackage
if ($file.Name -notmatch '^OVPNPlus-[0-9.]+-macOS-(arm64|x86_64)\.pkg\.enc$') { throw 'Unexpected artifact name' }
$base = [IO.Path]::Combine($file.DirectoryName,$file.BaseName)
$dest = [IO.Path]::Combine([IO.Path]::GetFullPath($Destination),$file.BaseName)
$passfile = "$base.$([guid]::NewGuid()).tmp"
$temp = "$passfile.pkg"
try {
    & $OpenSsl pkeyutl -decrypt -inkey $PrivateKey -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in "$base.wrapped" -out $passfile
    if ($LASTEXITCODE) { throw 'Cannot unwrap artifact' }
    & $OpenSsl enc -d -aes-256-cbc -salt -pbkdf2 -iter 200000 -md sha256 -pass "file:$passfile" -in $file.FullName -out $temp
    if ($LASTEXITCODE) { throw 'Artifact decryption failed' }
    $expected = (Get-Content -LiteralPath "$base.sha256" -Raw).Split(' ')[0]
    if ((Get-FileHash -LiteralPath $temp -Algorithm SHA256).Hash -ne $expected) { throw 'Artifact digest mismatch' }
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest)) | Out-Null
    if (Test-Path -LiteralPath $dest) { throw 'Choose a fresh directory to preserve the existing build' }
    $config | python "$PSScriptRoot\configure.py" $temp $dest
    if ($LASTEXITCODE) { throw 'Configuration failed' }
    $config | python "$PSScriptRoot\verify.py" $dest
    if ($LASTEXITCODE) { throw 'Local package validation failed' }
} finally {
    $config = $null
    Remove-Item -LiteralPath $passfile,$temp -Force -ErrorAction SilentlyContinue
}
