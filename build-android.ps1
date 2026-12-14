[CmdletBinding()]
param(
    [ValidateSet('Create', 'PubGet', 'Analyze', 'Test', 'Format', 'BuildRelease', 'Flutter', 'Dart')]
    [string]$Mode = 'Analyze',
    [string[]]$FlutterArgs = @()
)

$ErrorActionPreference = 'Stop'
$tools = Join-Path $env:LOCALAPPDATA 'AndroidAppTools'
# Parallele Arbeitskopien (git worktree) brauchen getrennte Caches: LLMWATCHER_VARIANT=<kurzname> setzen.
$suffix = if ($env:LLMWATCHER_VARIANT) { '-' + $env:LLMWATCHER_VARIANT } else { '' }
$source = Join-Path $PSScriptRoot 'app-src'
$flutter = Join-Path $tools 'flutter\bin\flutter.bat'
$profile = Join-Path $tools ('llmwatcher-tool-home' + $suffix)
$build = Join-Path $tools ('builds\llmwatcher' + $suffix)
$environment = @{
    JAVA_HOME = (Join-Path $tools 'jdk\jdk-21.0.12.1+1')
    ANDROID_HOME = (Join-Path $tools 'android-sdk')
    ANDROID_SDK_ROOT = (Join-Path $tools 'android-sdk')
    ANDROID_USER_HOME = (Join-Path $tools 'android-user')
    GRADLE_USER_HOME = (Join-Path $tools 'gradle')
    PUB_CACHE = (Join-Path $tools 'pub-cache')
    USERPROFILE = $profile
    HOME = $profile
    APPDATA = (Join-Path $profile 'AppData\Roaming')
    LOCALAPPDATA = (Join-Path $profile 'AppData\Local')
    TEMP = (Join-Path $tools 'cache')
    TMP = (Join-Path $tools 'cache')
    FLUTTER_SUPPRESS_ANALYTICS = 'true'
    DART_SUPPRESS_ANALYTICS = 'true'
    CI = 'true'
    GRADLE_OPTS = '-Dorg.gradle.daemon=false -Dorg.gradle.vfs.watch=false'
    LLMWATCHER_BUILD_DIR = $build
    LLMWATCHER_DEBUG_KEYSTORE = (Join-Path $tools 'android-user\debug.keystore')
    PATH = "$tools\jdk\jdk-21.0.12.1+1\bin;$tools\flutter\bin;$tools\android-sdk\platform-tools;C:\Program Files\Git\cmd;$env:PATH"
}
$previous = @{}

function Invoke-Checked {
    param([string]$Command, [string[]]$Arguments)
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Command failed (exit $LASTEXITCODE)." }
}

function Ensure-CacheLink {
    param([string]$Link, [string]$Target)
    New-Item -ItemType Directory -Force -Path $Target | Out-Null
    if (Test-Path -LiteralPath $Link) {
        $item = Get-Item -LiteralPath $Link -Force
        if ($item.LinkType -ne 'Junction' -or $item.Target -notcontains $Target) {
            throw "Unexpected existing cache path: $Link"
        }
    } else {
        New-Item -ItemType Junction -Path $Link -Target $Target | Out-Null
    }
}

try {
    if (!(Test-Path -LiteralPath $flutter)) { throw "Flutter missing: $flutter" }
    foreach ($name in $environment.Keys) {
        $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
        [Environment]::SetEnvironmentVariable($name, $environment[$name], 'Process')
    }
    foreach ($folder in @($source, $profile, $env:APPDATA, $env:LOCALAPPDATA, $env:TEMP)) {
        New-Item -ItemType Directory -Force -Path $folder | Out-Null
    }
    Ensure-CacheLink (Join-Path $source 'build') $build
    Ensure-CacheLink (Join-Path $source '.dart_tool') (Join-Path $tools ('project-cache\llmwatcher' + $suffix + '\dart-tool'))
    Push-Location -LiteralPath $source
    try {
        Invoke-Checked $flutter @('config', '--no-analytics', "--android-sdk=$env:ANDROID_HOME", "--jdk-dir=$env:JAVA_HOME", '--build-dir=build')
        if ($Mode -eq 'Create') {
            Invoke-Checked $flutter @('create', '--platforms=android', '--org=at.alex', '--project-name=llmwatcher', '--empty', '--no-pub', '.')
        } else {
            Ensure-CacheLink (Join-Path $source 'android\.gradle') (Join-Path $tools ('project-cache\llmwatcher' + $suffix + '\gradle'))
            Ensure-CacheLink (Join-Path $source 'android\.kotlin') (Join-Path $tools ('project-cache\llmwatcher' + $suffix + '\kotlin'))
            $generatedCache = Join-Path $build 'unit_test_assets'
            if ($Mode -eq 'BuildRelease') { $generatedCache = $build }
            if ($Mode -in @('Test', 'BuildRelease') -and (Test-Path -LiteralPath $generatedCache)) {
                $cacheItems = @((Get-Item -LiteralPath $generatedCache)) + @(Get-ChildItem -LiteralPath $generatedCache -Recurse -Force)
                if (@($cacheItems | Where-Object { $_.LinkType -in @('Junction', 'SymbolicLink') }).Count -gt 0) {
                    throw 'Unexpected link inside generated local cache; refusing attribute changes.'
                }
                $readOnly = @($cacheItems | Where-Object { $_.Attributes -band [System.IO.FileAttributes]::ReadOnly })
                foreach ($item in $readOnly) {
                    $item.Attributes = $item.Attributes -band (-bnot [System.IO.FileAttributes]::ReadOnly)
                }
            }
            switch ($Mode) {
                'PubGet' { Invoke-Checked $flutter (@('pub', 'get') + $FlutterArgs) }
                'Flutter' { Invoke-Checked $flutter $FlutterArgs }
                'Dart' { Invoke-Checked "$tools\flutter\bin\dart.bat" $FlutterArgs }
                'Analyze' { Invoke-Checked $flutter (@('analyze', '--no-pub') + $FlutterArgs) }
                'Test' { Invoke-Checked $flutter (@('test', '--no-pub') + $FlutterArgs) }
                'Format' { Invoke-Checked "$tools\flutter\bin\dart.bat" @('format', 'lib', 'test') }
                'BuildRelease' {
                    if (!(Test-Path -LiteralPath $env:LLMWATCHER_DEBUG_KEYSTORE)) {
                        throw 'Existing private test signing key is missing.'
                    }
                    Write-Warning 'Private test APK only; not a Play Store release.'
                    Invoke-Checked $flutter (@('build', 'apk', '--release', '--no-pub') + $FlutterArgs)
                }
            }
        }
    } finally { Pop-Location }
} finally {
    foreach ($name in $previous.Keys) {
        [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process')
    }
}
