# One-time setup: creates the Celengan APK signing key on THIS computer and stores it as GitHub
# repository secrets, so GitHub Actions can sign every release with the same key (updates install over
# the old app without losing data). Your passwords are typed only here and never written to the repo.
#
# Run from the celengan folder:   powershell -ExecutionPolicy Bypass -File scripts\setup-signing.ps1
$ErrorActionPreference = 'Stop'
$repo = 'thurzen/celengan'
$keyDir = Join-Path $env:USERPROFILE '.celengan-signing'
$ks = Join-Path $keyDir 'celengan-release.jks'
$alias = 'celengan'

if (-not (Get-Command keytool -ErrorAction SilentlyContinue)) {
  $jdk = Get-ChildItem 'C:\Program Files\*\jdk*\bin\keytool.exe', 'C:\Program Files\Eclipse Adoptium\*\bin\keytool.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $jdk) { throw 'keytool not found: install JDK 17 first.' }
  Set-Alias keytool $jdk.FullName
}
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw 'GitHub CLI (gh) not found: install it and run "gh auth login" first.' }

New-Item -ItemType Directory -Force $keyDir | Out-Null
if (Test-Path $ks) {
  Write-Host "Key already exists at $ks - reusing it (do NOT delete this file: it is needed for every future update)." -ForegroundColor Yellow
} else {
  Write-Host 'Choose a password for the signing key (at least 6 characters). Keep it somewhere safe.' -ForegroundColor Cyan
}
$sec = Read-Host -AsSecureString 'Key password'
$pw = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
if ($pw.Length -lt 6) { throw 'Password must be at least 6 characters.' }

if (-not (Test-Path $ks)) {
  & keytool -genkeypair -v -keystore $ks -alias $alias -keyalg RSA -keysize 2048 -validity 10000 `
    -storepass $pw -keypass $pw -dname 'CN=Celengan, O=Personal, C=ID' | Out-Null
  Write-Host "Created $ks" -ForegroundColor Green
}

$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($ks))
$b64 | gh secret set CELENGAN_KEYSTORE_BASE64 -R $repo
$pw | gh secret set CELENGAN_KEYSTORE_PASSWORD -R $repo
$pw | gh secret set CELENGAN_KEY_PASSWORD -R $repo
$alias | gh secret set CELENGAN_KEY_ALIAS -R $repo
$pw = $null
Write-Host 'Secrets saved to GitHub.' -ForegroundColor Green

$ver = Read-Host 'Build a release now? Enter a version (e.g. 4.0) or leave empty to skip'
if ($ver) {
  gh workflow run apk.yml -R $repo -f version=$ver
  Write-Host "Building Celengan $ver... it appears in a minute or two at https://github.com/$repo/releases" -ForegroundColor Green
}
Write-Host "Back up $keyDir (for example to Google Drive). Without it, future versions cannot update the installed app." -ForegroundColor Yellow
